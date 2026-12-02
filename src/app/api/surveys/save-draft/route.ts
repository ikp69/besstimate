import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { saveDraftService } from "@/services/survey-service";
import { AuthorizationError } from "@/domain/auth/permissions";

export async function POST(request: Request) {
  try {
    let user = await getCurrentUser();
    const { survey_record } = await request.json();

    if (!user) {
      // Allow guest/unregistered offline field engineers to sync their local drafts to MySQL
      const surveyorName = survey_record?.survey?.surveyorName?.trim() || "Guest Surveyor";
      const surveyorPhone = survey_record?.survey?.surveyorPhone?.trim() || "";
      user = {
        id: -999,
        username: surveyorName.toLowerCase().replace(/\s+/g, "."),
        email: `${surveyorName.toLowerCase().replace(/\s+/g, ".")}@offline.local`,
        phone: surveyorPhone,
        full_name: surveyorName,
        role: "ENGINEER",
        is_active: 1,
        must_change_password: 0,
      };
    }

    if (!survey_record || !survey_record.survey || !survey_record.survey.id) {
      return NextResponse.json(
        { error: "Invalid survey payload: Survey record is required." },
        { status: 400 }
      );
    }

    const result = await saveDraftService(user, survey_record);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: result.statusCode || 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: result.message,
      syncStatus: "uploaded",
    });
  } catch (error: any) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Draft survey save error:", error);
    return NextResponse.json(
      { error: "Failed to save survey draft." },
      { status: 500 }
    );
  }
}
