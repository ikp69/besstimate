import crypto from "crypto";
import { withTransaction, query } from "@/lib/mysql";
import { AuthenticatedUser } from "@/domain/auth/roles";
import { assertAuthenticated } from "@/domain/auth/permissions";
import { validateSurveyCompleteness } from "@/lib/survey-validation";
import { canSubmitSurvey } from "@/domain/survey/survey-permissions";
import type { SurveyRecord } from "@/lib/survey-context";
import { calculateAuthoritativeResults, CalculationValidationError } from "@/services/calculation-service";
import { getActiveAssumptions } from "@/services/assumption-service";

export interface SubmissionResponse {
  success: boolean;
  surveyId?: string;
  error?: string;
  code?: string;
  incompleteSteps?: any[];
}

export async function submitSurveyService(
  user: AuthenticatedUser | null | undefined,
  surveyRecord: SurveyRecord
): Promise<SubmissionResponse> {
  assertAuthenticated(user);

  if (!surveyRecord || !surveyRecord.survey || !surveyRecord.survey.id) {
    return {
      success: false,
      code: "INVALID_PAYLOAD",
      error: "Invalid survey payload: Survey record is missing or incomplete.",
    };
  }

  // Authoritative server-side completeness verification
  const validation = validateSurveyCompleteness(surveyRecord);
  if (!validation.isComplete) {
    return {
      success: false,
      code: "SURVEY_INCOMPLETE",
      error: "Survey cannot be submitted without completing all required data sections.",
      incompleteSteps: validation.incompleteSteps,
    };
  }

  const surveyId = surveyRecord.survey.id;
  const institutionName = (surveyRecord.collegeProfile?.institutionName || surveyRecord.survey.institutionName || "Institution").trim();
  const campusName = surveyRecord.survey.campusName?.trim() || null;
  const location = surveyRecord.survey.address?.trim() || null;
  const surveyorName = surveyRecord.survey.surveyorName?.trim() || user.full_name || user.username;
  const surveyorPhone = surveyRecord.survey.surveyorPhone?.trim() || user.phone || "";

  // Check if survey already exists in DB
  const existingRows = await query<any[]>("SELECT id, status, created_by, surveyor_phone, archived_at FROM surveys WHERE id = ?", [surveyId]);
  if (existingRows && existingRows.length > 0) {
    const existing = existingRows[0];
    if (existing.archived_at) {
      return {
        success: false,
        code: "ARCHIVED",
        error: "Cannot submit survey: Survey has been deleted/archived.",
      };
    }
    if (existing.status === "APPROVED") {
      return {
        success: false,
        code: "ALREADY_APPROVED",
        error: "This survey has already been approved by an engineer and cannot be resubmitted.",
      };
    }

    const assignmentRows = await query<any[]>("SELECT survey_id, engineer_id FROM survey_assignments WHERE survey_id = ?", [surveyId]);
    const assignment = assignmentRows && assignmentRows.length > 0 ? assignmentRows[0] : null;

    if (!canSubmitSurvey(user, { id: existing.id, created_by: existing.created_by, status: existing.status, surveyor_phone: existing.surveyor_phone }, assignment)) {
      return {
        success: false,
        code: "UNAUTHORIZED",
        error: "Forbidden: You are not authorized to submit this survey.",
      };
    }
  }

  // Update record metadata
  surveyRecord.survey.status = "submitted";
  surveyRecord.survey.submittedAt = new Date().toISOString();
  surveyRecord.survey.completionPct = 100;
  surveyRecord.survey.syncStatus = "uploaded";

  // Fetch active system assumptions from database
  const activeAssump = await getActiveAssumptions();

  // Authoritative server-side calculation (overwriting any client-supplied sizing/viability)
  let authoritativeCalc;
  try {
    authoritativeCalc = await calculateAuthoritativeResults(
      surveyRecord,
      surveyRecord.assumptions,
      activeAssump.assumptions
    );
  } catch (err: any) {
    if (err instanceof CalculationValidationError) {
      return {
        success: false,
        code: "CALCULATION_VALIDATION_ERROR",
        error: `Authoritative calculation failed: ${err.message}`,
        incompleteSteps: err.errors,
      };
    }
    throw err;
  }

  // Bind authoritative results to surveyRecord
  surveyRecord.viability = authoritativeCalc.viability;
  surveyRecord.sizing = authoritativeCalc.sizing;
  (surveyRecord as any).boms = authoritativeCalc.boms;
  (surveyRecord as any).authoritativeMetadata = {
    engineVersion: authoritativeCalc.engineVersion,
    inputHash: authoritativeCalc.inputHash,
    calculatedAt: authoritativeCalc.calculatedAt,
  };

  // Execute atomic submission transaction
  await withTransaction(async (conn) => {
    const createdById = user.id > 0 ? user.id : null;
    const assignedById = user.id > 0 ? user.id : 1;

    // 1. Upsert survey row as SUBMITTED (with existing or null run pointer initially)
    await conn.execute(
      `INSERT INTO surveys 
       (id, institution_name, campus_name, location, created_by, surveyor_name, surveyor_phone, status, priority, data_quality_score, feasibility_status, survey_data, submitted_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', 'NORMAL', ?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE
       institution_name = VALUES(institution_name),
       campus_name = VALUES(campus_name),
       location = VALUES(location),
       surveyor_name = VALUES(surveyor_name),
       surveyor_phone = VALUES(surveyor_phone),
       status = 'SUBMITTED',
       data_quality_score = VALUES(data_quality_score),
       feasibility_status = VALUES(feasibility_status),
       survey_data = VALUES(survey_data),
       submitted_at = NOW(),
       updated_at = NOW()`,
      [
        surveyId,
        institutionName,
        campusName,
        location,
        createdById,
        surveyorName,
        surveyorPhone,
        validation.completionScore,
        authoritativeCalc.viability.verdict.toUpperCase(),
        JSON.stringify(surveyRecord),
      ]
    );

    // 2. Use active assumption version ID
    const assumptionVersionId = activeAssump.id;

    // 3. Insert immutable calculation run
    const runId = `RUN-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    await conn.execute(
      `INSERT INTO calculation_runs (
        id, survey_id, survey_input_hash, engine_version,
        assumption_version_id, assumptions_applied,
        viability_output, sizing_output, bom_output,
        provenance, triggered_by_action, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED_SERVER_RUN', 'SURVEY_SUBMIT', ?)`,
      [
        runId,
        surveyId,
        authoritativeCalc.inputHash,
        authoritativeCalc.engineVersion,
        assumptionVersionId,
        JSON.stringify(authoritativeCalc.appliedAssumptions),
        JSON.stringify(authoritativeCalc.viability),
        JSON.stringify(authoritativeCalc.sizing),
        JSON.stringify(authoritativeCalc.boms),
        createdById,
      ]
    );

    // 4. Update survey current_calculation_run_id to establish verified link
    await conn.execute(
      "UPDATE surveys SET current_calculation_run_id = ? WHERE id = ?",
      [runId, surveyId]
    );

    // 2. Ensure assigned to an active engineer
    const [assignmentRows]: any = await conn.execute(
      "SELECT id FROM survey_assignments WHERE survey_id = ?",
      [surveyId]
    );

    if (!assignmentRows || assignmentRows.length === 0) {
      const [engineerRows]: any = await conn.execute(
        "SELECT id FROM users WHERE role = 'ENGINEER' AND is_active = 1 ORDER BY id ASC LIMIT 1"
      );
      if (engineerRows && engineerRows.length > 0) {
        await conn.execute(
          `INSERT INTO survey_assignments (survey_id, engineer_id, assigned_by, status)
           VALUES (?, ?, ?, 'PENDING')
           ON DUPLICATE KEY UPDATE engineer_id = VALUES(engineer_id), assigned_by = VALUES(assigned_by), updated_at = NOW()`,
          [surveyId, engineerRows[0].id, assignedById]
        );
      }
    }

    // 3. Insert audit log
    await conn.execute(
      "INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details) VALUES (?, ?, ?, ?, ?)",
      [
        createdById,
        "SUBMIT_SURVEY",
        "SURVEY",
        surveyId,
        JSON.stringify({ institution: institutionName, score: validation.completionScore, surveyor: surveyorName, surveyorPhone }),
      ]
    );
  });

  return {
    success: true,
    surveyId,
  };
}
