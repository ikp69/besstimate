import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/mysql";
import { isAdministrator } from "@/domain/auth/roles";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let user = await getCurrentUser();

    if (!user) {
      // Allow guest/offline field engineers to view and edit surveys by ID (matching save-draft and submit behavior)
      user = {
        id: -999,
        username: "guest.surveyor",
        email: "guest@offline.local",
        phone: "",
        full_name: "Guest Surveyor",
        role: "ENGINEER",
        is_active: 1,
        must_change_password: 0,
      };
    }

    // Fetch survey with all related data
    const surveys = await query<any[]>(
      `SELECT s.*,
              cr.viability_output,
              cr.sizing_output,
              cr.assumptions_applied,
              cr.bom_output,
              sa.engineer_id,
              eng.full_name AS engineer_name,
              eng.phone AS engineer_phone,
              eng.email AS engineer_email
       FROM surveys s
       LEFT JOIN calculation_runs cr ON s.current_calculation_run_id = cr.id
       LEFT JOIN survey_assignments sa ON s.id = sa.survey_id
       LEFT JOIN users eng ON sa.engineer_id = eng.id
       WHERE s.id = ? AND s.archived_at IS NULL`,
      [id]
    );

    if (surveys.length === 0) {
      return NextResponse.json(
        { error: "Survey not found or archived" },
        { status: 404 }
      );
    }

    const survey = surveys[0];

    // Parse survey_data
    let surveyRecord: any = null;
    if (survey.survey_data) {
      try {
        surveyRecord = typeof survey.survey_data === "string" 
          ? JSON.parse(survey.survey_data) 
          : survey.survey_data;

        // Merge calculation run data if available
        if (survey.current_calculation_run_id && survey.viability_output) {
          surveyRecord.viability = typeof survey.viability_output === "string"
            ? JSON.parse(survey.viability_output)
            : survey.viability_output;
          
          surveyRecord.sizing = typeof survey.sizing_output === "string"
            ? JSON.parse(survey.sizing_output)
            : survey.sizing_output;

          if (survey.assumptions_applied) {
            surveyRecord.assumptions = typeof survey.assumptions_applied === "string"
              ? JSON.parse(survey.assumptions_applied)
              : survey.assumptions_applied;
          }

          if (survey.bom_output) {
            surveyRecord.boms = typeof survey.bom_output === "string"
              ? JSON.parse(survey.bom_output)
              : survey.bom_output;
          }
        }
      } catch (e) {
        console.error("Error parsing survey data:", e);
      }
    }

    // Return full survey record
    return NextResponse.json({
      survey_record: surveyRecord,
      metadata: {
        id: survey.id,
        status: survey.status,
        created_at: survey.created_at,
        updated_at: survey.updated_at,
        engineer_id: survey.engineer_id,
        engineer_name: survey.engineer_name,
        engineer_phone: survey.engineer_phone,
        engineer_email: survey.engineer_email,
      },
    });
  } catch (error: any) {
    console.error("Error fetching survey by ID:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
