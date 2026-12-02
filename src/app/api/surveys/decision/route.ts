import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { submitEngineeringReviewService } from "@/services/review-service";
import { AuthorizationError } from "@/domain/auth/permissions";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const payload = await request.json();

    const result = await submitEngineeringReviewService(user, payload);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: result.statusCode || 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: result.message,
      newStatus: result.newStatus,
    });
  } catch (error: any) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Decision API error:", error);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
