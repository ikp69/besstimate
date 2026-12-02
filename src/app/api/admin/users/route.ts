import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { query } from "@/lib/mysql";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "ADMIN" && user.role !== "SUPERADMIN")) {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const users = await query<any[]>(
      `SELECT u.id, u.username, u.email, u.phone, u.full_name, u.role, u.is_active, u.must_change_password, u.last_login, u.created_at,
              (SELECT COUNT(*) FROM survey_assignments sa WHERE sa.engineer_id = u.id) AS assigned_count
       FROM users u
       ORDER BY u.created_at DESC`
    );

    return NextResponse.json({ users, currentUserRole: user.role, currentUserId: user.id });
  } catch (error: any) {
    console.error("Admin fetch users error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const adminUser = await getCurrentUser();
    if (!adminUser || (adminUser.role !== "ADMIN" && adminUser.role !== "SUPERADMIN")) {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const { phone, username, email, full_name, password, role } = await request.json();

    const userPhone = (phone || username || "").trim();
    if (!userPhone || !email || !full_name || !password) {
      return NextResponse.json({ error: "Phone number, email, full name and password are required." }, { status: 400 });
    }

    // Role permission check: ADMIN cannot create SUPERADMIN accounts
    let assignedRole = role === "SUPERADMIN" ? "SUPERADMIN" : role === "ADMIN" ? "ADMIN" : "ENGINEER";
    if (assignedRole === "SUPERADMIN" && adminUser.role !== "SUPERADMIN") {
      return NextResponse.json({ error: "Forbidden: Only a Superadmin can create Superadmin accounts." }, { status: 403 });
    }

    const existing = await query<any[]>(
      "SELECT id FROM users WHERE phone = ? OR username = ? OR email = ?",
      [userPhone, userPhone, email.trim()]
    );

    if (existing && existing.length > 0) {
      return NextResponse.json({ error: "Username or Email already exists." }, { status: 400 });
    }

    const passwordHash = hashPassword(password);

    const result = await query<any>(
      `INSERT INTO users (username, phone, email, password_hash, full_name, role, is_active, must_change_password)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1)`,
      [userPhone, userPhone, email.trim(), passwordHash, full_name.trim(), assignedRole]
    );

    // Retroactively link any past surveys created offline by this phone number
    if (result && result.insertId) {
      try {
        await query(
          "UPDATE surveys SET created_by = ? WHERE (surveyor_phone = ? AND surveyor_phone != '') AND created_by IS NULL",
          [result.insertId, userPhone]
        );
      } catch (linkErr) {
        console.error("Failed to retroactively link surveys:", linkErr);
      }
    }

    // Audit log
    await query(
      "INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details) VALUES (?, ?, ?, ?, ?)",
      [
        adminUser.id,
        "CREATE_USER",
        "USER",
        String(result.insertId),
        JSON.stringify({ username, full_name, role: assignedRole }),
      ]
    );

    return NextResponse.json({ success: true, message: `User account created for ${full_name}` });
  } catch (error: any) {
    console.error("Admin create user error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const adminUser = await getCurrentUser();
    if (!adminUser || (adminUser.role !== "ADMIN" && adminUser.role !== "SUPERADMIN")) {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const { user_id, is_active } = await request.json();

    if (user_id == null || is_active == null) {
      return NextResponse.json({ error: "user_id and is_active are required" }, { status: 400 });
    }

    // 1. Anti-Self-Deactivation Guard: Users cannot deactivate their own account
    if (Number(user_id) === Number(adminUser.id)) {
      return NextResponse.json({ error: "Action blocked: You cannot deactivate your own account." }, { status: 400 });
    }

    // 2. Fetch target user to enforce role hierarchy
    const targetUsers = await query<any[]>("SELECT id, role, full_name FROM users WHERE id = ?", [user_id]);
    if (!targetUsers || targetUsers.length === 0) {
      return NextResponse.json({ error: "Target user not found." }, { status: 404 });
    }

    const targetUser = targetUsers[0];

    // ADMIN cannot modify or deactivate a SUPERADMIN
    if (targetUser.role === "SUPERADMIN" && adminUser.role !== "SUPERADMIN") {
      return NextResponse.json({ error: "Forbidden: Only a Superadmin can manage Superadmin accounts." }, { status: 403 });
    }

    await query("UPDATE users SET is_active = ?, updated_at = NOW() WHERE id = ?", [
      is_active ? 1 : 0,
      user_id,
    ]);

    // Audit log
    await query(
      "INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details) VALUES (?, ?, ?, ?, ?)",
      [
        adminUser.id,
        is_active ? "ACTIVATE_USER" : "DEACTIVATE_USER",
        "USER",
        String(user_id),
        JSON.stringify({ is_active, target_role: targetUser.role }),
      ]
    );

    return NextResponse.json({ success: true, message: `Status updated for ${targetUser.full_name}.` });
  } catch (error: any) {
    console.error("Admin toggle status error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const adminUser = await getCurrentUser();
    if (!adminUser || (adminUser.role !== "ADMIN" && adminUser.role !== "SUPERADMIN")) {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "User ID required" }, { status: 400 });
    }

    if (Number(id) === Number(adminUser.id)) {
      return NextResponse.json({ error: "Action blocked: You cannot delete your own account." }, { status: 400 });
    }

    const targetUsers = await query<any[]>("SELECT id, role, full_name FROM users WHERE id = ?", [id]);
    if (!targetUsers || targetUsers.length === 0) {
      return NextResponse.json({ error: "Target user not found." }, { status: 404 });
    }

    const targetUser = targetUsers[0];
    if (targetUser.role === "SUPERADMIN" && adminUser.role !== "SUPERADMIN") {
      return NextResponse.json({ error: "Forbidden: Only a Superadmin can delete Superadmin accounts." }, { status: 403 });
    }

    // Delete user assignments & user record
    await query("DELETE FROM survey_assignments WHERE engineer_id = ?", [id]);
    await query("DELETE FROM users WHERE id = ?", [id]);

    // Audit log
    await query(
      "INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details) VALUES (?, ?, ?, ?, ?)",
      [
        adminUser.id,
        "DELETE_USER",
        "USER",
        String(id),
        JSON.stringify({ full_name: targetUser.full_name, role: targetUser.role }),
      ]
    );

    return NextResponse.json({ success: true, message: `User ${targetUser.full_name} deleted successfully` });
  } catch (error: any) {
    console.error("Admin delete user error:", error);
    return NextResponse.json({ error: "Failed to delete user" }, { status: 500 });
  }
}

