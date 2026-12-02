import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { assignSurveyService } from "@/services/assignment-service";
import { AuthorizationError } from "@/domain/auth/permissions";

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { survey_id, engineer_id } = await request.json();

    const result = await assignSurveyService(currentUser, survey_id, Number(engineer_id));

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: result.statusCode || 400 }
      );
    }

    return NextResponse.json({ success: true, message: result.message });
  } catch (error: any) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Assignment API error:", error);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
