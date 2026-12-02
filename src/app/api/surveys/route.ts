import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/mysql";
import { isAdministrator } from "@/domain/auth/roles";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const queue = searchParams.get("queue");

    let surveys: any[] = [];

    const enrichJoin = `
      LEFT JOIN (
        SELECT resource_id, user_id, created_at, 
               ROW_NUMBER() OVER (PARTITION BY resource_id ORDER BY created_at DESC) as rn
        FROM audit_logs 
        WHERE action = 'SUBMIT_SURVEY'
      ) last_sub ON s.id = last_sub.resource_id AND last_sub.rn = 1
      LEFT JOIN users sub ON last_sub.user_id = sub.id
      LEFT JOIN (
        SELECT survey_id, engineer_id, decision, comments, updated_at,
               ROW_NUMBER() OVER (PARTITION BY survey_id ORDER BY updated_at DESC) as rn
        FROM engineering_reviews
      ) er ON s.id = er.survey_id AND er.rn = 1
      LEFT JOIN users rev_eng ON er.engineer_id = rev_eng.id
      LEFT JOIN calculation_runs cr ON s.current_calculation_run_id = cr.id
    `;

    const enrichSelect = `
      s.*, 
      cr.viability_output,
      cr.sizing_output,
      cr.assumptions_applied,
      cr.bom_output,
      COALESCE(s.surveyor_name, u.full_name, 'Field Surveyor') AS surveyor_name, 
      COALESCE(s.surveyor_phone, u.phone, '') AS surveyor_phone, 
      sa.engineer_id, 
      eng.full_name AS engineer_name, 
      eng.phone AS engineer_phone, 
      eng.email AS engineer_email, 
      sa.assigned_at,
      sub.full_name AS submitted_by_name,
      last_sub.created_at AS last_submitted_at,
      er.comments AS clarification_notes,
      er.updated_at AS clarification_requested_at,
      rev_eng.full_name AS clarification_requested_by,
      CASE 
        WHEN er.decision = 'RETURN_FOR_CLARIFICATION' AND last_sub.created_at > er.updated_at 
        THEN sub.full_name 
        ELSE NULL 
      END AS clarification_resolved_by
    `;

    const includeArchived = searchParams.get("includeArchived") === "true" || searchParams.get("archived") === "true";
    const archiveCondition = includeArchived ? "1=1" : "s.archived_at IS NULL";

    if (isAdministrator(user.role)) {
      // Administrators and Superadministrators view all active surveys
      surveys = await query<any[]>(
        `SELECT ${enrichSelect}
         FROM surveys s
         LEFT JOIN users u ON s.created_by = u.id
         LEFT JOIN survey_assignments sa ON s.id = sa.survey_id
         LEFT JOIN users eng ON sa.engineer_id = eng.id
         ${enrichJoin}
         WHERE ${archiveCondition}
         ORDER BY s.updated_at DESC`
      );
    } else if (user.role === "ENGINEER") {
      const userPhone = (user.phone || "").trim();
      if (queue === "surveyor") {
        // Surveyor queue: only drafts/surveys created by this engineer
        surveys = await query<any[]>(
          `SELECT ${enrichSelect}
           FROM surveys s
           LEFT JOIN users u ON s.created_by = u.id
           LEFT JOIN survey_assignments sa ON s.id = sa.survey_id
           LEFT JOIN users eng ON sa.engineer_id = eng.id
           ${enrichJoin}
           WHERE ${archiveCondition} AND (s.created_by = ? OR (s.surveyor_phone = ? AND s.surveyor_phone != ''))
           ORDER BY s.updated_at DESC`,
          [user.id, userPhone]
        );
      } else {
        // Engineer queue: ONLY assigned surveys or engineer-created surveys
        surveys = await query<any[]>(
          `SELECT ${enrichSelect}, sa.status AS assignment_status
           FROM surveys s
           LEFT JOIN survey_assignments sa ON s.id = sa.survey_id
           LEFT JOIN users u ON s.created_by = u.id
           LEFT JOIN users eng ON sa.engineer_id = eng.id
           ${enrichJoin}
           WHERE ${archiveCondition} AND (sa.engineer_id = ? OR s.created_by = ? OR (s.surveyor_phone = ? AND s.surveyor_phone != ''))
           ORDER BY s.updated_at DESC`,
          [user.id, user.id, userPhone]
        );
      }
    } else {
      // Other roles: only surveys created by this user
      const userPhone = (user.phone || "").trim();
      surveys = await query<any[]>(
        `SELECT ${enrichSelect}
         FROM surveys s
         LEFT JOIN users u ON s.created_by = u.id
         LEFT JOIN survey_assignments sa ON s.id = sa.survey_id
         LEFT JOIN users eng ON sa.engineer_id = eng.id
         ${enrichJoin}
         WHERE ${archiveCondition} AND (s.created_by = ? OR (s.surveyor_phone = ? AND s.surveyor_phone != ''))
         ORDER BY s.updated_at DESC`,
        [user.id, userPhone]
      );
    }

    const mappedSurveys = surveys.map((s) => {
      if (s.current_calculation_run_id && s.viability_output) {
        try {
          const parsedData = typeof s.survey_data === "string" ? JSON.parse(s.survey_data) : s.survey_data;
          if (parsedData) {
            parsedData.viability = typeof s.viability_output === "string" ? JSON.parse(s.viability_output) : s.viability_output;
            parsedData.sizing = typeof s.sizing_output === "string" ? JSON.parse(s.sizing_output) : s.sizing_output;
            if (s.assumptions_applied) {
              parsedData.assumptions = typeof s.assumptions_applied === "string" ? JSON.parse(s.assumptions_applied) : s.assumptions_applied;
            }
            if (s.bom_output) {
              parsedData.boms = typeof s.bom_output === "string" ? JSON.parse(s.bom_output) : s.bom_output;
            }
            return {
              ...s,
              survey_data: JSON.stringify(parsedData),
            };
          }
        } catch (e) {
          console.warn("Error parsing authoritative calculation run data for survey:", s.id, e);
        }
      }
      return s;
    });

    return NextResponse.json({ surveys: mappedSurveys });
  } catch (error: any) {
    console.error("Error fetching surveys:", error);
    return NextResponse.json({ error: "Failed to fetch surveys" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Survey ID required" }, { status: 400 });
    }

    // Role-based deletion guard: Non-admins can only delete their own DRAFT surveys
    const rows = await query<any[]>("SELECT id, created_by, status, surveyor_phone, archived_at FROM surveys WHERE id = ?", [id]);
    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: "Survey not found" }, { status: 404 });
    }
    const targetSurvey = rows[0];

    if (targetSurvey.archived_at) {
      return NextResponse.json({ success: true, message: "Survey already deleted/archived" });
    }

    if (!isAdministrator(user.role)) {
      const isOwner = (targetSurvey.created_by != null && Number(targetSurvey.created_by) === Number(user.id)) ||
                      (targetSurvey.surveyor_phone && user.phone && targetSurvey.surveyor_phone === user.phone);
      if (!isOwner || targetSurvey.status.toUpperCase() !== "DRAFT") {
        return NextResponse.json({ error: "Forbidden: You are only allowed to delete your own draft surveys." }, { status: 403 });
      }
    }

    // Check if survey has immutable historical ledger records (calculation_runs or report_snapshots)
    const calcRuns = await query<any[]>("SELECT id FROM calculation_runs WHERE survey_id = ? LIMIT 1", [id]);
    const reportSnapshots = await query<any[]>("SELECT id FROM report_snapshots WHERE survey_id = ? LIMIT 1", [id]);
    const hasHistoricalRuns = (calcRuns && calcRuns.length > 0) || (reportSnapshots && reportSnapshots.length > 0);

    if (hasHistoricalRuns) {
      // P0.4 Archival Policy: Soft-archive survey to preserve immutable calculation ledger and audit trail
      await query(
        "UPDATE surveys SET archived_at = NOW(), archived_by = ?, updated_at = NOW() WHERE id = ?",
        [user.id, id]
      );
    } else {
      try {
        await query("DELETE FROM engineering_reviews WHERE survey_id = ?", [id]);
        await query("DELETE FROM survey_assignments WHERE survey_id = ?", [id]);
        await query("DELETE FROM surveys WHERE id = ?", [id]);
      } catch (fkErr: any) {
        console.warn("Hard delete failed due to referenced foreign keys, falling back to soft-archival:", fkErr.message);
        await query(
          "UPDATE surveys SET archived_at = NOW(), archived_by = ?, updated_at = NOW() WHERE id = ?",
          [user.id, id]
        );
      }
    }

    return NextResponse.json({ success: true, message: "Survey deleted successfully" });
  } catch (error: any) {
    console.error("Error deleting survey:", error);
    return NextResponse.json({ error: "Failed to delete survey" }, { status: 500 });
  }
}

