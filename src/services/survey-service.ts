import { query } from "@/lib/mysql";
import { AuthenticatedUser } from "@/domain/auth/roles";
import { assertAuthenticated } from "@/domain/auth/permissions";
import { canViewSurvey, canEditSurveyDraft } from "@/domain/survey/survey-permissions";
import { isEditableSurveyState } from "@/domain/survey/survey-state";
import { DEFAULT_ASSUMPTIONS } from "@/lib/assumptions";
import { getActiveAssumptions } from "@/services/assumption-service";
import type { SurveyRecord } from "@/lib/survey-context";

export function createBlankSurveyRecord(meta: {
  id: string;
  institutionName: string;
  campusName?: string | null;
  location?: string | null;
  status?: string;
  submittedAt?: string | null;
}): SurveyRecord {
  return {
    survey: {
      id: meta.id,
      createdBy: "usr-001",
      institutionName: meta.institutionName,
      campusName: meta.campusName || "",
      address: meta.location || "",
      surveyorName: "",
      surveyDate: new Date().toISOString().split("T")[0],
      status: (meta.status || "draft").toLowerCase() as any,
      completionPct: 0,
      dataQualityFlags: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      localVersion: 1,
      syncStatus: "uploaded",
      submittedAt: meta.submittedAt || undefined,
    },
    electrical: {
      id: `ei-${meta.id}`,
      surveyId: meta.id,
      connectionType: "HT",
      sanctionedLoadKw: 0,
      powerFactor: 0.9,
    },
    dgSets: [],
    solar: {
      id: `sol-${meta.id}`,
      surveyId: meta.id,
      kwpInstalled: 0,
      netMetering: false,
      existingBattery: false,
    },
    outage: {
      id: `out-${meta.id}`,
      surveyId: meta.id,
      avgOutagesPerMonth: 0,
      avgDurationMinutes: 0,
      impact: "none",
    },
    loads: [],
    meterPoint: {
      id: `mp-${meta.id}`,
      surveyId: meta.id,
      pointName: "Main Incomer",
    },
    readings: [],
    bills: [],
    tariff: {
      id: `tar-${meta.id}`,
      surveyId: meta.id,
      energyChargePerKwh: 0,
      demandChargePerKvaMonth: 0,
      todEnabled: false,
      todSlabs: [],
      pfThreshold: 0.9,
    },
    criticalLoads: [],
    backupReq: {
      id: `br-${meta.id}`,
      surveyId: meta.id,
      requiredBackupHours: 0,
      totalCriticalKw: 0,
      totalCriticalKwh: 0,
    },
    objectives: [],
    feasibility: {
      id: `fs-${meta.id}`,
      surveyId: meta.id,
      areaLengthM: 0,
      areaWidthM: 0,
      locationType: "outdoor",
      floorLevel: 0,
      truckAccess: true,
      craneAccess: true,
      ambientTempMaxC: 40,
      ambientTempMinC: 10,
      floodRisk: "none",
      waterIngressRisk: false,
      fireDetection: false,
      fireSuppression: false,
      fireHydrant: false,
      combustiblesNearby: false,
    },
    photos: [],
    assumptions: DEFAULT_ASSUMPTIONS,
  };
}

export async function getSurveyByIdService(
  user: AuthenticatedUser | null | undefined,
  surveyId: string
): Promise<{ success: boolean; surveyRecord?: SurveyRecord; error?: string; statusCode?: number }> {
  assertAuthenticated(user);

  if (!surveyId) {
    return { success: false, error: "Survey ID is required.", statusCode: 400 };
  }

  const rows = await query<any[]>("SELECT * FROM surveys WHERE id = ?", [surveyId]);
  if (!rows || rows.length === 0) {
    return { success: false, error: "Survey not found.", statusCode: 404 };
  }

  const row = rows[0];
  if (row.archived_at) {
    return { success: false, error: "Survey not found.", statusCode: 404 };
  }

  // Retrieve assignment if exists
  const assignmentRows = await query<any[]>(
    `SELECT sa.survey_id, sa.engineer_id, u.full_name AS assigned_engineer_name, u.email AS assigned_engineer_email
     FROM survey_assignments sa
     LEFT JOIN users u ON sa.engineer_id = u.id
     WHERE sa.survey_id = ?`,
    [surveyId]
  );
  const assignment = assignmentRows && assignmentRows.length > 0 ? assignmentRows[0] : null;

  // Enforce access control
  const hasAccess = canViewSurvey(
    user,
    {
      id: row.id,
      created_by: row.created_by,
      status: row.status,
      surveyor_phone: row.surveyor_phone,
      surveyor_name: row.surveyor_name,
    },
    assignment
  );
  if (!hasAccess) {
    return { success: false, error: "Forbidden: You are not authorized to access this survey.", statusCode: 403 };
  }

  let record: SurveyRecord | null = null;
  if (row.survey_data) {
    try {
      const parsed = JSON.parse(row.survey_data);
      if (parsed.survey && parsed.electrical) {
        record = parsed;
      }
    } catch (e) {
      console.error("JSON parse error for survey_data:", e);
    }
  }

  // If no complete structured survey_data, synthesize clean blank structure with metadata (NO mock data contamination)
  if (!record) {
    record = createBlankSurveyRecord({
      id: row.id,
      institutionName: row.institution_name,
      campusName: row.campus_name,
      location: row.location,
      status: row.status,
      submittedAt: row.submitted_at,
    });
  }

  // Always synchronize authoritative status from database table
  if (record && row.status) {
    record.survey.status = row.status as any;
    (record.survey as any).lifecycleStatus = row.status.toUpperCase();
  }

  if (record) {
    if (row.surveyor_name && !record.survey.surveyorName) {
      record.survey.surveyorName = row.surveyor_name;
    }
    if (assignment) {
      (record as any).assignment = assignment;
      (record.survey as any).assignedEngineerName = assignment.assigned_engineer_name;
    }
  }

  // Retrieve latest engineering review if any (to surface clarification notes, decision feedback, and assumptions)
  const reviewRows = await query<any[]>(
    `SELECT er.decision, er.comments, er.assumptions_override, er.recalculated_results, er.updated_at, u.full_name AS engineer_name
     FROM engineering_reviews er
     LEFT JOIN users u ON er.engineer_id = u.id
     WHERE er.survey_id = ?
     ORDER BY er.updated_at DESC
     LIMIT 1`,
    [surveyId]
  );
  if (reviewRows && reviewRows.length > 0 && record) {
    const latestReview = reviewRows[0];
    let parsedAssumptions = latestReview.assumptions_override;
    if (typeof parsedAssumptions === "string") {
      try {
        parsedAssumptions = JSON.parse(parsedAssumptions);
      } catch {}
    }
    let parsedRecalculated = latestReview.recalculated_results;
    if (typeof parsedRecalculated === "string") {
      try {
        parsedRecalculated = JSON.parse(parsedRecalculated);
      } catch {}
    }

    record.review = {
      decision: latestReview.decision,
      comments: latestReview.comments,
      engineer_name: latestReview.engineer_name,
      updated_at: latestReview.updated_at,
      assumptions_override: parsedAssumptions || null,
      recalculated_results: parsedRecalculated || null,
    };
    record.survey.clarificationNotes = latestReview.comments;
    record.survey.clarificationRequestedBy = latestReview.engineer_name;
    record.survey.clarificationRequestedAt = latestReview.updated_at;
  }

  // Retrieve current calculation run if linked
  if (row.current_calculation_run_id && record) {
    const runRows = await query<any[]>(
      `SELECT cr.id, cr.survey_input_hash, cr.engine_version, cr.assumption_version_id,
              cr.assumptions_applied, cr.viability_output, cr.sizing_output, cr.bom_output,
              cr.provenance, cr.triggered_by_action, cr.created_at,
              av.version_code AS assumption_version_code
       FROM calculation_runs cr
       LEFT JOIN assumption_versions av ON cr.assumption_version_id = av.id
       WHERE cr.id = ? AND cr.survey_id = ?`,
      [row.current_calculation_run_id, surveyId]
    );

    if (runRows && runRows.length > 0) {
      const run = runRows[0];
      const safeParse = (val: any) => (typeof val === "string" ? JSON.parse(val) : val);

      const runAssumptions = safeParse(run.assumptions_applied);
      const runViability = safeParse(run.viability_output);
      const runSizing = safeParse(run.sizing_output);
      const runBoms = safeParse(run.bom_output);

      // Overwrite record calculation fields with the authoritative ledger values
      record.viability = runViability;
      record.sizing = runSizing;
      (record as any).boms = runBoms;
      record.assumptions = runAssumptions;

      (record as any).authoritativeRun = {
        id: run.id,
        surveyInputHash: run.survey_input_hash,
        engineVersion: run.engine_version,
        assumptionVersionCode: run.assumption_version_code,
        assumptionVersionId: run.assumption_version_id,
        provenance: run.provenance,
        triggeredByAction: run.triggered_by_action,
        createdAt: run.created_at,
      };
    }
  }

  // Ensure record assumptions are populated with active system assumptions if not attached
  if (record && !record.assumptions) {
    try {
      const activeAssump = await getActiveAssumptions();
      record.assumptions = activeAssump.assumptions;
    } catch {
      record.assumptions = DEFAULT_ASSUMPTIONS;
    }
  }

  // Retrieve active issued report snapshot if present
  const snapshotRows = await query<any[]>(
    `SELECT id, report_version, template_version, status, document_artifact_hash, issued_at, issued_by
     FROM report_snapshots
     WHERE survey_id = ? AND status = 'ISSUED'
     ORDER BY report_version DESC
     LIMIT 1`,
    [surveyId]
  );
  if (snapshotRows && snapshotRows.length > 0 && record) {
    (record as any).issuedSnapshot = snapshotRows[0];
  }

  return { success: true, surveyRecord: record };
}

export async function saveDraftService(
  user: AuthenticatedUser | null | undefined,
  surveyRecord: SurveyRecord
): Promise<{ success: boolean; message?: string; error?: string; statusCode?: number }> {
  assertAuthenticated(user);

  if (!surveyRecord || !surveyRecord.survey || !surveyRecord.survey.id) {
    return { success: false, error: "Invalid survey payload: Survey record is required.", statusCode: 400 };
  }

  const survey = surveyRecord.survey;
  const institutionName = survey.institutionName?.trim() || "Live Started Draft";

  // Check if survey already exists
  const existingRows = await query<any[]>("SELECT id, status, created_by, surveyor_phone, archived_at FROM surveys WHERE id = ?", [survey.id]);
  let isClarification = false;
  if (existingRows && existingRows.length > 0) {
    const existing = existingRows[0];
    if (existing.archived_at) {
      return {
        success: false,
        error: "Cannot modify survey: Survey has been deleted/archived.",
        statusCode: 400,
      };
    }
    isClarification = existing.status === "CLARIFICATION_REQUIRED";

    // Cannot overwrite an already submitted or approved survey via save-draft!
    if (!isEditableSurveyState(existing.status)) {
      return {
        success: false,
        error: `Cannot modify draft: Survey is currently in '${existing.status}' state and is locked for editing.`,
        statusCode: 400,
      };
    }

    const assignmentRows = await query<any[]>("SELECT survey_id, engineer_id FROM survey_assignments WHERE survey_id = ?", [survey.id]);
    const assignment = assignmentRows && assignmentRows.length > 0 ? assignmentRows[0] : null;

    // Verify ownership & edit permission
    if (!canEditSurveyDraft(user, { id: existing.id, created_by: existing.created_by, status: existing.status, surveyor_phone: existing.surveyor_phone }, assignment)) {
      return {
        success: false,
        error: "Forbidden: You are not authorized to modify this survey draft.",
        statusCode: 403,
      };
    }
  }

  const currentStatus = isClarification ? "CLARIFICATION_REQUIRED" : "DRAFT";
  surveyRecord.survey.status = isClarification ? "clarification_required" : "draft";
  surveyRecord.survey.syncStatus = "uploaded";
  surveyRecord.survey.updatedAt = new Date().toISOString();

  const campusName = survey.campusName?.trim() || null;
  const location = survey.address?.trim() || null;
  const surveyorName = survey.surveyorName?.trim() || user.full_name || user.username;
  const surveyorPhone = survey.surveyorPhone?.trim() || user.phone || "";

  const createdById = user.id > 0 ? user.id : null;

  await query(
    `INSERT INTO surveys 
     (id, institution_name, campus_name, location, created_by, surveyor_name, surveyor_phone, status, priority, data_quality_score, feasibility_status, survey_data, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NORMAL', ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
     institution_name = VALUES(institution_name),
     campus_name = VALUES(campus_name),
     location = VALUES(location),
     surveyor_name = VALUES(surveyor_name),
     surveyor_phone = VALUES(surveyor_phone),
     data_quality_score = VALUES(data_quality_score),
     status = ?,
     survey_data = VALUES(survey_data),
     updated_at = NOW()`,
    [
      survey.id,
      institutionName,
      campusName,
      location,
      createdById,
      surveyorName,
      surveyorPhone,
      currentStatus,
      survey.completionPct != null && !isNaN(Number(survey.completionPct))
        ? Math.min(100, Math.max(0, Math.round(Number(survey.completionPct))))
        : 0,
      (surveyRecord.viability?.verdict || "AMBER").toUpperCase(),
      JSON.stringify(surveyRecord),
      currentStatus,
    ]
  );

  return { success: true, message: `Draft for ${survey.id} saved successfully.` };
}
