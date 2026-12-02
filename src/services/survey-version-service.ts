// ============================================================
// BESStimate Survey Versioning Service
// Manages dual-version scenarios (v1 Field Baseline vs v2 Admin Optimized),
// input overrides, authoritative recalculation, and version switching.
// ============================================================

import { query, withTransaction } from "@/lib/mysql";
import { AuthenticatedUser } from "@/domain/auth/roles";
import { assertAuthenticated } from "@/domain/auth/permissions";
import { getActiveAssumptions } from "@/services/assumption-service";
import {
  calculateAuthoritativeResults,
  CalculationValidationError,
} from "@/services/calculation-service";
import { DEFAULT_DIESEL_COST_PER_LITRE } from "@/lib/assumptions";
import type { SurveyRecord } from "@/lib/survey-context";
import type {
  SurveyVersionSnapshot,
  SurveyVersionsMetadata,
  ConnectionType,
  TodSlab,
  DgSet,
} from "@/lib/types";
import crypto from "node:crypto";

export interface SurveyV2InputOverrides {
  // Electrical Infrastructure
  connectionType?: ConnectionType;
  sanctionedLoadKw?: number;
  contractDemandKva?: number;
  powerFactor?: number;
  transformerKva?: number;
  transformerCount?: number;

  // Critical Loads & Backup Target
  requiredBackupHours?: number;
  totalCriticalKw?: number;

  // Tariffs & Billing
  energyChargePerKwh?: number;
  demandChargePerKvaMonth?: number;
  todEnabled?: boolean;
  todSlabs?: TodSlab[];

  // Solar
  solarKwpInstalled?: number;
  solarNetMetering?: boolean;

  // DG Sets
  dgSets?: DgSet[];
  dgKvaRating?: number;
  dgDieselCostPerLitre?: number;
  dgAvgRunHoursDay?: number;

  // Feasibility Area
  areaLengthM?: number;
  areaWidthM?: number;

  // Metadata
  scenarioLabel?: string;
  notes?: string;
}

/**
 * Creates or updates the v2 Admin Scenario for a survey, executing
 * authoritative recalculation and saving the version snapshot.
 */
export async function createOrUpdateSurveyV2Service(
  user: AuthenticatedUser,
  surveyId: string,
  overrides: SurveyV2InputOverrides
): Promise<{ success: boolean; activeVersion: "v1" | "v2"; surveyRecord: SurveyRecord }> {
  assertAuthenticated(user);

  if (!surveyId) {
    throw new Error("Survey ID is required.");
  }

  const rows = await query<any[]>("SELECT * FROM surveys WHERE id = ?", [surveyId]);
  if (!rows || rows.length === 0 || rows[0].archived_at) {
    throw new Error("Survey record not found or has been archived.");
  }

  const row = rows[0];
  let parsedRecord: SurveyRecord;
  try {
    parsedRecord = typeof row.survey_data === "string" ? JSON.parse(row.survey_data) : row.survey_data;
  } catch (err) {
    throw new Error("Failed to parse existing survey data.");
  }

  // 1. Establish v1 Baseline Snapshot if not already frozen
  let v1Snapshot: SurveyVersionSnapshot;
  if (parsedRecord.versions?.v1) {
    v1Snapshot = parsedRecord.versions.v1;
  } else {
    // Clone clean baseline from original submission
    const cleanV1Record: SurveyRecord = JSON.parse(JSON.stringify(parsedRecord));
    delete cleanV1Record.versions;

    v1Snapshot = {
      version: "v1",
      label: "Field Submission Baseline",
      surveyRecord: cleanV1Record,
      authorId: row.created_by,
      authorName: row.surveyor_name || "Field Surveyor",
      authorRole: "SURVEYOR",
      createdAt: row.submitted_at || row.created_at || new Date().toISOString(),
      calculationRunId: row.current_calculation_run_id || undefined,
    };
  }

  // 2. Clone v1 data to construct v2 and apply Admin overrides
  const v2Record: SurveyRecord = JSON.parse(JSON.stringify(v1Snapshot.surveyRecord));

  // Apply Electrical Overrides
  if (overrides.connectionType !== undefined && overrides.connectionType !== ("" as any)) {
    v2Record.electrical.connectionType = overrides.connectionType;
  }
  if (overrides.sanctionedLoadKw !== undefined && !isNaN(Number(overrides.sanctionedLoadKw))) {
    v2Record.electrical.sanctionedLoadKw = Number(overrides.sanctionedLoadKw);
  }
  if (overrides.contractDemandKva !== undefined && !isNaN(Number(overrides.contractDemandKva))) {
    v2Record.electrical.contractDemandKva = Number(overrides.contractDemandKva);
  }
  if (overrides.powerFactor !== undefined && !isNaN(Number(overrides.powerFactor))) {
    v2Record.electrical.powerFactor = Number(overrides.powerFactor);
  }
  if (overrides.transformerKva !== undefined && !isNaN(Number(overrides.transformerKva))) {
    v2Record.electrical.transformerKva = Number(overrides.transformerKva);
  }
  if (overrides.transformerCount !== undefined && !isNaN(Number(overrides.transformerCount))) {
    v2Record.electrical.transformerCount = Number(overrides.transformerCount);
  }

  // Apply Backup & Critical Load Overrides
  if (overrides.requiredBackupHours !== undefined && !isNaN(Number(overrides.requiredBackupHours))) {
    v2Record.backupReq.requiredBackupHours = Number(overrides.requiredBackupHours);
  }
  if (overrides.totalCriticalKw !== undefined && !isNaN(Number(overrides.totalCriticalKw))) {
    v2Record.backupReq.totalCriticalKw = Number(overrides.totalCriticalKw);
  }

  // Apply Tariff Overrides
  if (overrides.energyChargePerKwh !== undefined && !isNaN(Number(overrides.energyChargePerKwh))) {
    v2Record.tariff.energyChargePerKwh = Number(overrides.energyChargePerKwh);
  }
  if (overrides.demandChargePerKvaMonth !== undefined && !isNaN(Number(overrides.demandChargePerKvaMonth))) {
    v2Record.tariff.demandChargePerKvaMonth = Number(overrides.demandChargePerKvaMonth);
  }
  if (overrides.todEnabled !== undefined) {
    v2Record.tariff.todEnabled = Boolean(overrides.todEnabled);
  }
  if (Array.isArray(overrides.todSlabs)) {
    v2Record.tariff.todSlabs = overrides.todSlabs;
  }

  // Apply Solar Overrides
  if (overrides.solarKwpInstalled !== undefined && !isNaN(Number(overrides.solarKwpInstalled))) {
    v2Record.solar.kwpInstalled = Number(overrides.solarKwpInstalled);
  }
  if (overrides.solarNetMetering !== undefined) {
    v2Record.solar.netMetering = Boolean(overrides.solarNetMetering);
  }

  // Apply DG Overrides
  if (Array.isArray(overrides.dgSets) && overrides.dgSets.length > 0) {
    v2Record.dgSets = overrides.dgSets.map((dg, idx) => ({
      ...dg,
      id: dg.id || `dg-v2-${idx}-${Date.now()}`,
      surveyId,
      kvaRating: typeof dg.kvaRating === "number" ? dg.kvaRating : 100,
      powerFactor: typeof dg.powerFactor === "number" ? dg.powerFactor : 0.8,
      avgRunHoursDay: typeof dg.avgRunHoursDay === "number" ? dg.avgRunHoursDay : 2,
      dieselCostPerLitre: typeof dg.dieselCostPerLitre === "number" ? dg.dieselCostPerLitre : DEFAULT_DIESEL_COST_PER_LITRE,
      litresPerHour: typeof dg.litresPerHour === "number" ? dg.litresPerHour : undefined,
    }));
  } else if (v2Record.dgSets && v2Record.dgSets.length > 0) {
    if (overrides.dgKvaRating !== undefined && !isNaN(Number(overrides.dgKvaRating))) {
      v2Record.dgSets[0].kvaRating = Number(overrides.dgKvaRating);
    }
    if (overrides.dgDieselCostPerLitre !== undefined && !isNaN(Number(overrides.dgDieselCostPerLitre))) {
      // Global fuel price override applies across all DGs
      v2Record.dgSets.forEach((d) => {
        d.dieselCostPerLitre = Number(overrides.dgDieselCostPerLitre);
      });
    }
    if (overrides.dgAvgRunHoursDay !== undefined && !isNaN(Number(overrides.dgAvgRunHoursDay))) {
      v2Record.dgSets[0].avgRunHoursDay = Number(overrides.dgAvgRunHoursDay);
    }
  } else if (overrides.dgKvaRating && overrides.dgKvaRating > 0) {
    v2Record.dgSets = [
      {
        id: `dg-v2-${Date.now()}`,
        surveyId,
        kvaRating: Number(overrides.dgKvaRating),
        fuelType: "diesel",
        autoChangeover: true,
        avgRunHoursDay: Number(overrides.dgAvgRunHoursDay || 2),
        dieselCostPerLitre: Number(overrides.dgDieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE),
        powerFactor: 0.8,
      },
    ];
  }

  // Apply Feasibility Space Overrides
  if (overrides.areaLengthM !== undefined && !isNaN(Number(overrides.areaLengthM))) {
    v2Record.feasibility.areaLengthM = Number(overrides.areaLengthM);
  }
  if (overrides.areaWidthM !== undefined && !isNaN(Number(overrides.areaWidthM))) {
    v2Record.feasibility.areaWidthM = Number(overrides.areaWidthM);
  }

  // 3. Fetch active system assumptions from database
  const activeAssump = await getActiveAssumptions();

  // 4. Authoritatively compute results for v2 in Node.js
  let authoritativeCalc;
  try {
    authoritativeCalc = await calculateAuthoritativeResults(
      v2Record,
      undefined,
      activeAssump.assumptions
    );
  } catch (err: any) {
    if (err instanceof CalculationValidationError) {
      throw new Error(`v2 Calculation validation failed: ${err.message}`);
    }
    throw err;
  }

  // Bind calculated outputs to v2Record
  v2Record.viability = authoritativeCalc.viability;
  v2Record.sizing = authoritativeCalc.sizing;
  (v2Record as any).boms = authoritativeCalc.boms;
  v2Record.assumptions = authoritativeCalc.appliedAssumptions;
  (v2Record as any).authoritativeMetadata = {
    engineVersion: authoritativeCalc.engineVersion,
    inputHash: authoritativeCalc.inputHash,
    calculatedAt: authoritativeCalc.calculatedAt,
  };

  const runId = `RUN-V2-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  // 5. Construct v2 Snapshot
  const v2Snapshot: SurveyVersionSnapshot = {
    version: "v2",
    label: overrides.scenarioLabel || "Admin Optimized Scenario",
    surveyRecord: JSON.parse(JSON.stringify(v2Record)),
    authorId: user.id,
    authorName: user.full_name,
    authorRole: user.role,
    createdAt: new Date().toISOString(),
    notes: overrides.notes || "Admin-adjusted scenario inputs and recalculation",
    calculationRunId: runId,
  };

  // 6. Assemble version metadata
  const versionsMeta: SurveyVersionsMetadata = {
    activeVersion: "v2",
    v1: v1Snapshot,
    v2: v2Snapshot,
  };

  v2Record.versions = versionsMeta;

  // 7. Atomic database transaction
  await withTransaction(async (conn) => {
    // Insert calculation run for v2
    await conn.execute(
      `INSERT INTO calculation_runs (
        id, survey_id, survey_input_hash, engine_version,
        assumption_version_id, assumptions_applied,
        viability_output, sizing_output, bom_output,
        provenance, triggered_by_action, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED_SERVER_RUN', 'ADMIN_V2_CREATION', ?)`,
      [
        runId,
        surveyId,
        authoritativeCalc.inputHash,
        authoritativeCalc.engineVersion,
        activeAssump.id,
        JSON.stringify(authoritativeCalc.appliedAssumptions),
        JSON.stringify(authoritativeCalc.viability),
        JSON.stringify(authoritativeCalc.sizing),
        JSON.stringify(authoritativeCalc.boms),
        user.id,
      ]
    );

    // Update survey table with v2 as the active view
    await conn.execute(
      `UPDATE surveys
       SET current_calculation_run_id = ?,
           feasibility_status = ?,
           survey_data = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [
        runId,
        authoritativeCalc.viability.verdict.toUpperCase(),
        JSON.stringify(v2Record),
        surveyId,
      ]
    );

    // Log to audit trail
    await conn.execute(
      `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
       VALUES (?, 'CREATE_SURVEY_V2', 'SURVEY', ?, ?)`,
      [
        user.id,
        surveyId,
        JSON.stringify({
          runId,
          notes: overrides.notes,
          contractDemandKva: overrides.contractDemandKva,
          requiredBackupHours: overrides.requiredBackupHours,
          energyChargePerKwh: overrides.energyChargePerKwh,
        }),
      ]
    );
  });

  return {
    success: true,
    activeVersion: "v2",
    surveyRecord: v2Record,
  };
}

/**
 * Switches the active version of a survey between v1 and v2.
 */
export async function switchSurveyActiveVersionService(
  user: AuthenticatedUser,
  surveyId: string,
  targetVersion: "v1" | "v2"
): Promise<{ success: boolean; activeVersion: "v1" | "v2"; surveyRecord: SurveyRecord }> {
  assertAuthenticated(user);

  const rows = await query<any[]>("SELECT * FROM surveys WHERE id = ?", [surveyId]);
  if (!rows || rows.length === 0 || rows[0].archived_at) {
    throw new Error("Survey not found.");
  }

  const row = rows[0];
  let record: SurveyRecord;
  try {
    record = typeof row.survey_data === "string" ? JSON.parse(row.survey_data) : row.survey_data;
  } catch {
    throw new Error("Corrupt survey data.");
  }

  if (!record.versions || !record.versions[targetVersion]) {
    throw new Error(`Version '${targetVersion}' does not exist for this survey.`);
  }

  const targetSnapshot = record.versions[targetVersion]!;
  const newActiveRecord: SurveyRecord = JSON.parse(JSON.stringify(targetSnapshot.surveyRecord));

  // Maintain symmetrical version container
  newActiveRecord.versions = {
    ...record.versions,
    activeVersion: targetVersion,
  };

  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE surveys
       SET current_calculation_run_id = ?,
           feasibility_status = ?,
           survey_data = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [
        targetSnapshot.calculationRunId || row.current_calculation_run_id,
        newActiveRecord.viability?.verdict?.toUpperCase() || "AMBER",
        JSON.stringify(newActiveRecord),
        surveyId,
      ]
    );

    await conn.execute(
      `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
       VALUES (?, 'SWITCH_SURVEY_VERSION', 'SURVEY', ?, ?)`,
      [
        user.id,
        surveyId,
        JSON.stringify({ switchedTo: targetVersion, label: targetSnapshot.label }),
      ]
    );
  });

  return {
    success: true,
    activeVersion: targetVersion,
    surveyRecord: newActiveRecord,
  };
}

/**
 * Resets a survey back to pure v1, removing the v2 snapshot.
 */
export async function resetSurveyV2Service(
  user: AuthenticatedUser,
  surveyId: string
): Promise<{ success: boolean; surveyRecord: SurveyRecord }> {
  assertAuthenticated(user);

  const rows = await query<any[]>("SELECT * FROM surveys WHERE id = ?", [surveyId]);
  if (!rows || rows.length === 0 || rows[0].archived_at) {
    throw new Error("Survey not found.");
  }

  const row = rows[0];
  let record: SurveyRecord;
  try {
    record = typeof row.survey_data === "string" ? JSON.parse(row.survey_data) : row.survey_data;
  } catch {
    throw new Error("Corrupt survey data.");
  }

  if (!record.versions?.v1) {
    throw new Error("No v1 baseline snapshot found to revert to.");
  }

  const v1Record: SurveyRecord = JSON.parse(JSON.stringify(record.versions.v1.surveyRecord));
  // Clean versions metadata or keep v1 only
  v1Record.versions = {
    activeVersion: "v1",
    v1: record.versions.v1,
  };

  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE surveys
       SET current_calculation_run_id = ?,
           feasibility_status = ?,
           survey_data = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [
        record.versions?.v1.calculationRunId || null,
        v1Record.viability?.verdict?.toUpperCase() || "AMBER",
        JSON.stringify(v1Record),
        surveyId,
      ]
    );

    await conn.execute(
      `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
       VALUES (?, 'RESET_SURVEY_V2', 'SURVEY', ?, '{}')`,
      [user.id, surveyId]
    );
  });

  return {
    success: true,
    surveyRecord: v1Record,
  };
}
