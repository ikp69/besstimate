import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  createOrUpdateSurveyV2Service,
  switchSurveyActiveVersionService,
  resetSurveyV2Service,
  SurveyV2InputOverrides,
} from "@/services/survey-version-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "ADMIN" && user.role !== "SUPERADMIN")) {
      return NextResponse.json(
        { error: "Forbidden: Administrative privileges required to manage survey versions." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: "Survey ID is required." }, { status: 400 });
    }

    const body: SurveyV2InputOverrides = await request.json();

    const result = await createOrUpdateSurveyV2Service(user, id, body);

    return NextResponse.json({
      success: true,
      message: "Survey v2 Admin Scenario created and authoritatively recalculated.",
      activeVersion: result.activeVersion,
      surveyRecord: result.surveyRecord,
    });
  } catch (error: any) {
    console.error("Admin Survey v2 Creation Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to create or update survey v2 scenario." },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "ADMIN" && user.role !== "SUPERADMIN")) {
      return NextResponse.json(
        { error: "Forbidden: Administrative privileges required to switch survey versions." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: "Survey ID is required." }, { status: 400 });
    }

    const body = await request.json();
    const { activeVersion } = body;

    if (activeVersion !== "v1" && activeVersion !== "v2") {
      return NextResponse.json(
        { error: "Invalid target version. Must be 'v1' or 'v2'." },
        { status: 400 }
      );
    }

    const result = await switchSurveyActiveVersionService(user, id, activeVersion);

    return NextResponse.json({
      success: true,
      message: `Survey active version switched to ${activeVersion.toUpperCase()}.`,
      activeVersion: result.activeVersion,
      surveyRecord: result.surveyRecord,
    });
  } catch (error: any) {
    console.error("Admin Survey Version Switch Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to switch survey version." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "ADMIN" && user.role !== "SUPERADMIN")) {
      return NextResponse.json(
        { error: "Forbidden: Administrative privileges required to reset survey versions." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: "Survey ID is required." }, { status: 400 });
    }

    const result = await resetSurveyV2Service(user, id);

    return NextResponse.json({
      success: true,
      message: "Survey reverted to pure v1 Field Baseline. v2 scenario removed.",
      activeVersion: "v1",
      surveyRecord: result.surveyRecord,
    });
  } catch (error: any) {
    console.error("Admin Survey Version Reset Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to reset survey version." },
      { status: 500 }
    );
  }
}
