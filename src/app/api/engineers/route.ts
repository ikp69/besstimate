import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/mysql";
import { isAdministrator } from "@/domain/auth/roles";

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser || !isAdministrator(currentUser.role)) {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const engineers = await query<any[]>(
      `SELECT u.id, u.username, u.email, u.phone, u.full_name, u.is_active, u.created_at, u.last_login,
              (SELECT COUNT(*) FROM survey_assignments sa WHERE sa.engineer_id = u.id) AS assigned_count
       FROM users u
       WHERE u.role = 'ENGINEER'
       ORDER BY u.full_name ASC`
    );

    return NextResponse.json({ engineers });
  } catch (error: any) {
    console.error("Fetch engineers error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
