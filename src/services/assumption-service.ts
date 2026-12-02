// ============================================================
// BESStimate Assumption Management Service
// Manages system-wide assumption versions, active configurations,
// and authoritative recalculation propagation across surveys.
// ============================================================

import { query, withTransaction } from "@/lib/mysql";
import { DEFAULT_ASSUMPTIONS, type Assumptions, ASSUMPTION_LABELS } from "@/lib/assumptions";
import {
  calculateAuthoritativeResults,
  validateAssumptions,
  CalculationValidationError,
} from "@/services/calculation-service";
import crypto from "node:crypto";
import type { SurveyRecord } from "@/lib/survey-context";

export interface ActiveAssumptionOutput {
  id: number;
  versionCode: string;
  isActive: boolean;
  assumptions: Assumptions;
  createdBy: number;
  createdByName?: string;
  createdAt: string;
}

export interface AssumptionVersionHistoryItem {
  id: number;
  versionCode: string;
  isActive: boolean;
  assumptions: Assumptions;
  createdBy: number;
  createdByName: string;
  createdAt: string;
}

/**
 * Retrieves the currently active assumption version from the database.
 * If no row exists or database is temporarily unreachable, falls back to DEFAULT_ASSUMPTIONS.
 */
export async function getActiveAssumptions(): Promise<ActiveAssumptionOutput> {
  try {
    const rows = await query<any[]>(
      `SELECT av.id, av.version_code, av.is_active, av.assumptions_json, av.created_by, av.created_at,
              u.full_name AS created_by_name
       FROM assumption_versions av
       LEFT JOIN users u ON av.created_by = u.id
       WHERE av.is_active = 1
       LIMIT 1`
    );

    if (rows && rows.length > 0) {
      const row = rows[0];
      let parsed = row.assumptions_json;
      if (typeof parsed === "string") {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          parsed = DEFAULT_ASSUMPTIONS;
        }
      }

      // Merge with DEFAULT_ASSUMPTIONS to ensure backwards-compatibility with new fields
      const merged: Assumptions = {
        ...DEFAULT_ASSUMPTIONS,
        ...(parsed || {}),
      };

      return {
        id: row.id,
        versionCode: row.version_code,
        isActive: true,
        assumptions: merged,
        createdBy: row.created_by,
        createdByName: row.created_by_name || "System Admin",
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
      };
    }
  } catch (err) {
    console.error("Error retrieving active assumption version from MySQL:", err);
  }

  // Fallback to active market benchmark
  return {
    id: 1,
    versionCode: "COMMERCIAL-2026-OCT-TEMPLATE",
    isActive: true,
    assumptions: {
      ...DEFAULT_ASSUMPTIONS,
      installedCostPerKwh: 8851,  // Updated to template pricing
    },
    createdBy: 1,
    createdByName: "System Baseline (Active Benchmark)",
    createdAt: new Date().toISOString(),
  };
}

/**
 * Lists all assumption versions in reverse chronological order for the Admin audit drawer.
 */
export async function getAssumptionVersionsHistory(): Promise<AssumptionVersionHistoryItem[]> {
  try {
    const rows = await query<any[]>(
      `SELECT av.id, av.version_code, av.is_active, av.assumptions_json, av.created_by, av.created_at,
              COALESCE(u.full_name, 'System Administrator') AS created_by_name
       FROM assumption_versions av
       LEFT JOIN users u ON av.created_by = u.id
       ORDER BY av.created_at DESC`
    );

    return (rows || []).map((row) => {
      let parsed = row.assumptions_json;
      if (typeof parsed === "string") {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          parsed = DEFAULT_ASSUMPTIONS;
        }
      }

      const merged: Assumptions = {
        ...DEFAULT_ASSUMPTIONS,
        ...(parsed || {}),
      };

      return {
        id: row.id,
        versionCode: row.version_code,
        isActive: Boolean(row.is_active),
        assumptions: merged,
        createdBy: row.created_by,
        createdByName: row.created_by_name,
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
      };
    });
  } catch (err) {
    console.error("Error fetching assumption versions history:", err);
    return [];
  }
}

/**
 * Creates and activates a new assumption version in MySQL.
 * Optionally triggers authoritative recalculation of all submitted surveys so
 * that live reports, sizing, and financial viability reflect the new assumptions.
 */
export async function createAndActivateAssumptionVersion(params: {
  versionCode: string;
  assumptions: Partial<Assumptions>;
  userId: number;
  recalculateSurveys?: boolean;
}): Promise<{
  success: boolean;
  version: ActiveAssumptionOutput;
  recalculatedCount: number;
}> {
  const { versionCode, assumptions, userId, recalculateSurveys } = params;

  if (!versionCode || !versionCode.trim()) {
    throw new Error("Version code is required (e.g. COMMERCIAL-2026-OCT-18K).");
  }

  const cleanVersionCode = versionCode.trim().toUpperCase();

  // Validate existing code uniqueness
  const existingCode = await query<any[]>(
    "SELECT id FROM assumption_versions WHERE version_code = ? LIMIT 1",
    [cleanVersionCode]
  );
  if (existingCode && existingCode.length > 0) {
    throw new Error(`An assumption version with code '${cleanVersionCode}' already exists. Please choose a unique code.`);
  }

  // Merge with baseline defaults and validate physical constraints
  const mergedAssumptions: Assumptions = {
    ...DEFAULT_ASSUMPTIONS,
    ...assumptions,
  };

  const validationErrors = validateAssumptions(mergedAssumptions);
  if (validationErrors.length > 0) {
    throw new CalculationValidationError(
      `Assumptions rejected: ${validationErrors.join("; ")}`,
      validationErrors
    );
  }

  let newVersionId = 0;
  let recalculatedCount = 0;

  await withTransaction(async (conn) => {
    // 1. Deactivate current active slot
    await conn.execute("UPDATE assumption_versions SET is_active = 0 WHERE is_active = 1");

    // 2. Insert new active version
    const [insertResult]: any = await conn.execute(
      `INSERT INTO assumption_versions (version_code, is_active, assumptions_json, created_by, created_at)
       VALUES (?, 1, ?, ?, NOW())`,
      [cleanVersionCode, JSON.stringify(mergedAssumptions), userId]
    );

    newVersionId = insertResult.insertId;

    // 3. Log to audit_logs
    await conn.execute(
      `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
       VALUES (?, 'CREATE_ASSUMPTION_VERSION', 'ASSUMPTIONS', ?, ?)`,
      [
        userId,
        String(newVersionId),
        JSON.stringify({
          versionCode: cleanVersionCode,
          installedCostPerKwh: mergedAssumptions.installedCostPerKwh,
          installedCostPerKw: mergedAssumptions.installedCostPerKw,
          recalculateSurveys: Boolean(recalculateSurveys),
        }),
      ]
    );

    // 4. If requested, recalculate all submitted and approved surveys
    if (recalculateSurveys) {
      const [surveys]: any = await conn.execute(
        `SELECT id, survey_data, status
         FROM surveys
         WHERE status IN ('SUBMITTED', 'UNDER_ENGINEERING_REVIEW', 'APPROVED')
           AND survey_data IS NOT NULL
           AND archived_at IS NULL`
      );

      for (const s of surveys || []) {
        try {
          let record: SurveyRecord | null = null;
          if (typeof s.survey_data === "string") {
            record = JSON.parse(s.survey_data);
          } else if (typeof s.survey_data === "object") {
            record = s.survey_data;
          }

          if (record && record.survey && record.electrical) {
            const authoritativeCalc = await calculateAuthoritativeResults(
              record,
              undefined,
              mergedAssumptions
            );

            // Update record in memory
            record.viability = authoritativeCalc.viability;
            record.sizing = authoritativeCalc.sizing;
            (record as any).boms = authoritativeCalc.boms;
            record.assumptions = authoritativeCalc.appliedAssumptions;
            (record as any).authoritativeMetadata = {
              engineVersion: authoritativeCalc.engineVersion,
              inputHash: authoritativeCalc.inputHash,
              calculatedAt: authoritativeCalc.calculatedAt,
            };

            const runId = `RUN-AUTO-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
            await conn.execute(
              `INSERT INTO calculation_runs (
                id, survey_id, survey_input_hash, engine_version,
                assumption_version_id, assumptions_applied,
                viability_output, sizing_output, bom_output,
                provenance, triggered_by_action, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED_SERVER_RUN', 'ADMIN_GLOBAL_ASSUMPTION_UPDATE', ?)`,
              [
                runId,
                s.id,
                authoritativeCalc.inputHash,
                authoritativeCalc.engineVersion,
                newVersionId,
                JSON.stringify(authoritativeCalc.appliedAssumptions),
                JSON.stringify(authoritativeCalc.viability),
                JSON.stringify(authoritativeCalc.sizing),
                JSON.stringify(authoritativeCalc.boms),
                userId,
              ]
            );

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
                JSON.stringify(record),
                s.id,
              ]
            );

            recalculatedCount++;
          }
        } catch (calcErr) {
          console.error(`Failed to recalculate survey ${s.id} on assumption change:`, calcErr);
        }
      }
    }
  });

  return {
    success: true,
    version: {
      id: newVersionId,
      versionCode: cleanVersionCode,
      isActive: true,
      assumptions: mergedAssumptions,
      createdBy: userId,
      createdAt: new Date().toISOString(),
    },
    recalculatedCount,
  };
}

/**
 * Activates an existing historical assumption version by ID.
 */
export async function activateAssumptionVersion(
  versionId: number,
  userId: number,
  recalculateSurveys: boolean = false
): Promise<{ success: boolean; activeVersion: ActiveAssumptionOutput; recalculatedCount: number }> {
  const rows = await query<any[]>(
    "SELECT id, version_code, assumptions_json FROM assumption_versions WHERE id = ? LIMIT 1",
    [versionId]
  );
  if (!rows || rows.length === 0) {
    throw new Error(`Assumption version with ID ${versionId} does not exist.`);
  }

  const targetRow = rows[0];
  let parsed = targetRow.assumptions_json;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      parsed = DEFAULT_ASSUMPTIONS;
    }
  }
  const mergedAssumptions: Assumptions = { ...DEFAULT_ASSUMPTIONS, ...parsed };

  let recalculatedCount = 0;

  await withTransaction(async (conn) => {
    // 1. Deactivate currently active slot
    await conn.execute("UPDATE assumption_versions SET is_active = 0 WHERE is_active = 1");

    // 2. Activate target version
    await conn.execute("UPDATE assumption_versions SET is_active = 1 WHERE id = ?", [versionId]);

    // 3. Log audit entry
    await conn.execute(
      `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
       VALUES (?, 'ACTIVATE_ASSUMPTION_VERSION', 'ASSUMPTIONS', ?, ?)`,
      [
        userId,
        String(versionId),
        JSON.stringify({
          versionCode: targetRow.version_code,
          recalculateSurveys: Boolean(recalculateSurveys),
        }),
      ]
    );

    // 4. Optional recalculation of all submitted surveys
    if (recalculateSurveys) {
      const [surveys]: any = await conn.execute(
        `SELECT id, survey_data, status
         FROM surveys
         WHERE status IN ('SUBMITTED', 'UNDER_ENGINEERING_REVIEW', 'APPROVED')
           AND survey_data IS NOT NULL
           AND archived_at IS NULL`
      );

      for (const s of surveys || []) {
        try {
          const record: SurveyRecord = typeof s.survey_data === "string" ? JSON.parse(s.survey_data) : s.survey_data;
          if (record && record.survey && record.electrical) {
            const authoritativeCalc = await calculateAuthoritativeResults(
              record,
              undefined,
              mergedAssumptions
            );

            record.viability = authoritativeCalc.viability;
            record.sizing = authoritativeCalc.sizing;
            (record as any).boms = authoritativeCalc.boms;
            record.assumptions = authoritativeCalc.appliedAssumptions;

            const runId = `RUN-ROLLBACK-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
            await conn.execute(
              `INSERT INTO calculation_runs (
                id, survey_id, survey_input_hash, engine_version,
                assumption_version_id, assumptions_applied,
                viability_output, sizing_output, bom_output,
                provenance, triggered_by_action, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED_SERVER_RUN', 'ADMIN_ASSUMPTION_ACTIVATION', ?)`,
              [
                runId,
                s.id,
                authoritativeCalc.inputHash,
                authoritativeCalc.engineVersion,
                versionId,
                JSON.stringify(authoritativeCalc.appliedAssumptions),
                JSON.stringify(authoritativeCalc.viability),
                JSON.stringify(authoritativeCalc.sizing),
                JSON.stringify(authoritativeCalc.boms),
                userId,
              ]
            );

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
                JSON.stringify(record),
                s.id,
              ]
            );
            recalculatedCount++;
          }
        } catch (err) {
          console.error(`Failed to recalculate survey ${s.id} on activation:`, err);
        }
      }
    }
  });

  return {
    success: true,
    activeVersion: {
      id: versionId,
      versionCode: targetRow.version_code,
      isActive: true,
      assumptions: mergedAssumptions,
      createdBy: userId,
      createdAt: new Date().toISOString(),
    },
    recalculatedCount,
  };
}
