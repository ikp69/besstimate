import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getActiveAssumptions,
  getAssumptionVersionsHistory,
  createAndActivateAssumptionVersion,
  activateAssumptionVersion,
} from "@/services/assumption-service";
import { DEFAULT_ASSUMPTIONS, ASSUMPTION_LABELS } from "@/lib/assumptions";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "ADMIN" && user.role !== "SUPERADMIN")) {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const [active, history] = await Promise.all([
      getActiveAssumptions(),
      getAssumptionVersionsHistory(),
    ]);

    return NextResponse.json({
      success: true,
      active,
      history,
      labels: ASSUMPTION_LABELS,
      defaults: DEFAULT_ASSUMPTIONS,
    });
  } catch (error: any) {
    console.error("Admin fetch assumptions error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to fetch assumption versions." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "ADMIN" && user.role !== "SUPERADMIN")) {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const body = await request.json();
    const { versionCode, assumptions, recalculateSurveys } = body;

    if (!versionCode || typeof versionCode !== "string") {
      return NextResponse.json(
        { error: "Version code is required (e.g. COMMERCIAL-2026-OCT-18K)." },
        { status: 400 }
      );
    }

    if (!assumptions || typeof assumptions !== "object") {
      return NextResponse.json(
        { error: "Assumptions configuration object is required." },
        { status: 400 }
      );
    }

    const result = await createAndActivateAssumptionVersion({
      versionCode,
      assumptions,
      userId: user.id,
      recalculateSurveys: Boolean(recalculateSurveys),
    });

    return NextResponse.json({
      success: true,
      message: `Assumption version '${result.version.versionCode}' successfully activated.${
        result.recalculatedCount > 0 ? ` Recalculated ${result.recalculatedCount} survey(s).` : ""
      }`,
      version: result.version,
      recalculatedCount: result.recalculatedCount,
    });
  } catch (error: any) {
    console.error("Admin create assumption version error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to create assumption version." },
      { status: error?.statusCode || 400 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "ADMIN" && user.role !== "SUPERADMIN")) {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const body = await request.json();
    const { versionId, recalculateSurveys } = body;

    if (!versionId || typeof versionId !== "number") {
      return NextResponse.json({ error: "Valid numeric versionId is required." }, { status: 400 });
    }

    const result = await activateAssumptionVersion(
      versionId,
      user.id,
      Boolean(recalculateSurveys)
    );

    return NextResponse.json({
      success: true,
      message: `Successfully switched active version to '${result.activeVersion.versionCode}'.${
        result.recalculatedCount > 0 ? ` Recalculated ${result.recalculatedCount} survey(s).` : ""
      }`,
      activeVersion: result.activeVersion,
      recalculatedCount: result.recalculatedCount,
    });
  } catch (error: any) {
    console.error("Admin activate assumption version error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to activate assumption version." },
      { status: 400 }
    );
  }
}
