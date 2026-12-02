import crypto from "crypto";
import { withTransaction, query } from "@/lib/mysql";
import { AuthenticatedUser } from "@/domain/auth/roles";
import { assertEngineerOrAdmin } from "@/domain/auth/permissions";
import { canReviewSurvey } from "@/domain/survey/survey-permissions";
import { isReviewableSurveyState } from "@/domain/survey/survey-state";
import { calculateAuthoritativeResults, CalculationValidationError } from "@/services/calculation-service";
import { getActiveAssumptions } from "@/services/assumption-service";

export interface DecisionPayload {
  survey_id: string;
  decision: "APPROVE" | "RETURN_FOR_CLARIFICATION" | "REJECT";
  comments?: string;
  assumptions_override?: any;
  recalculated_results?: any;
}

export async function submitEngineeringReviewService(
  user: AuthenticatedUser | null | undefined,
  payload: DecisionPayload
): Promise<{ success: boolean; message?: string; newStatus?: string; error?: string; statusCode?: number }> {
  assertEngineerOrAdmin(user);

  const { survey_id, decision, comments, assumptions_override, recalculated_results } = payload;

  if (!survey_id || !decision) {
    return { success: false, error: "survey_id and decision are required.", statusCode: 400 };
  }

  if (decision !== "APPROVE" && decision !== "RETURN_FOR_CLARIFICATION" && decision !== "REJECT") {
    return { success: false, error: "Invalid engineering decision specified.", statusCode: 400 };
  }

  // Fetch survey from DB including survey_data for server-side recalculation
  const surveyRows = await query<any[]>("SELECT id, status, created_by, surveyor_phone, survey_data, archived_at FROM surveys WHERE id = ?", [survey_id]);
  if (!surveyRows || surveyRows.length === 0 || surveyRows[0].archived_at) {
    return { success: false, error: "Survey not found.", statusCode: 404 };
  }

  const survey = surveyRows[0];

  // Strictly enforce that unsubmitted drafts cannot be approved or reviewed!
  if (!isReviewableSurveyState(survey.status)) {
    return {
      success: false,
      error: `Cannot submit engineering decision on survey in '${survey.status}' status. Survey must be submitted first.`,
      statusCode: 400,
    };
  }

  // Fetch assignment to check permission
  const assignmentRows = await query<any[]>("SELECT survey_id, engineer_id FROM survey_assignments WHERE survey_id = ?", [survey_id]);
  const assignment = assignmentRows && assignmentRows.length > 0 ? assignmentRows[0] : null;

  if (!canReviewSurvey(user, { id: survey.id, created_by: survey.created_by, status: survey.status }, assignment)) {
    return { success: false, error: "Forbidden: You are not authorized to review this survey.", statusCode: 403 };
  }

  const isSuperOrAdmin = user.role === "ADMIN" || user.role === "SUPERADMIN";

  // Enforce self-approval restriction for non-admins
  if (!isSuperOrAdmin && decision === "APPROVE") {
    const isOwner = Number(survey.created_by) === Number(user.id);
    const isPhoneMatch = Boolean(survey.surveyor_phone && user.phone && survey.surveyor_phone.trim() === user.phone.trim());
    if (isOwner || isPhoneMatch) {
      return {
        success: false,
        error: "Self-approval restricted: An engineer cannot approve their own survey submission. Supervisory or independent engineering review is required.",
        statusCode: 403,
      };
    }
  }

  // Prevent engineers from demoting or modifying an already approved survey
  if (survey.status === "APPROVED" && !isSuperOrAdmin) {
    return {
      success: false,
      error: "This survey has already received final approval and is locked. Only an Administrator can amend or reopen this review.",
      statusCode: 403,
    };
  }

  // Determine transition status
  let newStatus = "UNDER_ENGINEERING_REVIEW";
  if (decision === "APPROVE") {
    newStatus = "APPROVED";
  } else if (decision === "RETURN_FOR_CLARIFICATION") {
    newStatus = "CLARIFICATION_REQUIRED";
  } else if (decision === "REJECT") {
    newStatus = "REJECTED";
  }

  // Authoritatively recompute results on the server if assumptions are overridden
  let authoritativeRecalculated: any = null;
  let activeAssumptionVersionId = 1;
  if (assumptions_override && survey.survey_data) {
    try {
      const activeAssump = await getActiveAssumptions();
      activeAssumptionVersionId = activeAssump.id;
      const parsedRecord = JSON.parse(survey.survey_data);
      const auth = await calculateAuthoritativeResults(
        parsedRecord,
        assumptions_override,
        activeAssump.assumptions
      );
      authoritativeRecalculated = {
        engineVersion: auth.engineVersion,
        inputHash: auth.inputHash,
        calculatedAt: auth.calculatedAt,
        assumptions: auth.appliedAssumptions,
        viability: auth.viability,
        sizing: auth.sizing,
        boms: auth.boms,
      };
    } catch (err: any) {
      if (err instanceof CalculationValidationError) {
        return {
          success: false,
          error: `Engineering override calculation validation failed: ${err.message}`,
          statusCode: 400,
        };
      }
      console.error("Recalculation error during engineering review:", err);
    }
  }

  const finalRecalculated = authoritativeRecalculated || recalculated_results || null;

  await withTransaction(async (conn) => {
    // 1. If overrides were applied and recalculation succeeded, persist authoritative calculation run
    let runId: string | null = null;
    if (authoritativeRecalculated) {
      const assumptionVersionId = activeAssumptionVersionId;
      runId = `RUN-REV-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

      await conn.execute(
        `INSERT INTO calculation_runs (
          id, survey_id, survey_input_hash, engine_version,
          assumption_version_id, assumptions_applied,
          viability_output, sizing_output, bom_output,
          provenance, triggered_by_action, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED_SERVER_RUN', 'ENGINEER_REVIEW', ?)`,
        [
          runId,
          survey_id,
          authoritativeRecalculated.inputHash,
          authoritativeRecalculated.engineVersion,
          assumptionVersionId,
          JSON.stringify(authoritativeRecalculated.assumptions),
          JSON.stringify(authoritativeRecalculated.viability),
          JSON.stringify(authoritativeRecalculated.sizing),
          JSON.stringify(authoritativeRecalculated.boms),
          user.id,
        ]
      );
    }

    // 2. Upsert review record
    await conn.execute(
      `INSERT INTO engineering_reviews (survey_id, engineer_id, decision, comments, assumptions_override, recalculated_results, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
       engineer_id = VALUES(engineer_id),
       decision = VALUES(decision),
       comments = VALUES(comments),
       assumptions_override = VALUES(assumptions_override),
       recalculated_results = VALUES(recalculated_results),
       updated_at = NOW()`,
      [
        survey_id,
        user.id,
        decision,
        comments || null,
        assumptions_override ? JSON.stringify(assumptions_override) : null,
        finalRecalculated ? JSON.stringify(finalRecalculated) : null,
      ]
    );

    // 3. Update survey status and synchronize authoritative calculation fields
    if (runId && authoritativeRecalculated) {
      const [currentSurveys]: any = await conn.execute(
        "SELECT survey_data FROM surveys WHERE id = ?",
        [survey_id]
      );
      let updatedSurveyDataJson: string | null = null;
      if (currentSurveys && currentSurveys.length > 0 && currentSurveys[0].survey_data) {
        try {
          const raw = currentSurveys[0].survey_data;
          const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
          parsed.viability = authoritativeRecalculated.viability;
          parsed.sizing = authoritativeRecalculated.sizing;
          parsed.assumptions = authoritativeRecalculated.assumptions;
          parsed.boms = authoritativeRecalculated.boms;
          updatedSurveyDataJson = JSON.stringify(parsed);
        } catch (err) {
          console.warn("Failed to patch survey_data with review recalculations:", err);
        }
      }

      if (updatedSurveyDataJson) {
        await conn.execute(
          "UPDATE surveys SET status = ?, current_calculation_run_id = ?, survey_data = ?, updated_at = NOW() WHERE id = ?",
          [newStatus, runId, updatedSurveyDataJson, survey_id]
        );
      } else {
        await conn.execute(
          "UPDATE surveys SET status = ?, current_calculation_run_id = ?, updated_at = NOW() WHERE id = ?",
          [newStatus, runId, survey_id]
        );
      }
    } else {
      await conn.execute(
        "UPDATE surveys SET status = ?, updated_at = NOW() WHERE id = ?",
        [newStatus, survey_id]
      );
    }

    // 3. Audit log
    await conn.execute(
      "INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details) VALUES (?, ?, ?, ?, ?)",
      [
        user.id,
        "SUBMIT_ENGINEERING_REVIEW",
        "SURVEY",
        survey_id,
        JSON.stringify({ decision, comments, newStatus }),
      ]
    );
  });

  return {
    success: true,
    message: `Engineering decision successfully recorded: ${decision}`,
    newStatus,
  };
}
