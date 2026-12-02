import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { submitSurveyService } from "@/services/submission-service";
import { AuthorizationError } from "@/domain/auth/permissions";

export async function POST(request: Request) {
  try {
    let user = await getCurrentUser();
    const { survey_record } = await request.json();

    if (!user) {
      // Allow guest/unregistered offline field engineers to submit their surveys to MySQL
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

    const result = await submitSurveyService(user, survey_record);

    if (!result.success) {
      return NextResponse.json(
        {
          error: result.error,
          code: result.code,
          incompleteSteps: result.incompleteSteps,
        },
        { status: result.code === "UNAUTHORIZED" ? 403 : 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Survey ${result.surveyId} successfully validated and submitted for Engineering Review.`,
      surveyId: result.surveyId,
    });
  } catch (error: any) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Survey submission API error:", error);
    return NextResponse.json(
      { error: "Internal server error during survey submission." },
      { status: 500 }
    );
  }
}
