import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getActiveAssumptions } from "@/services/assumption-service";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const active = await getActiveAssumptions();

    return NextResponse.json({
      success: true,
      id: active.id,
      versionCode: active.versionCode,
      assumptions: active.assumptions,
      createdAt: active.createdAt,
    });
  } catch (error: any) {
    console.error("Fetch active assumptions error:", error);
    return NextResponse.json(
      { error: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
