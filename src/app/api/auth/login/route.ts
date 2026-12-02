import { NextResponse } from "next/server";
import { query } from "@/lib/mysql";
import { verifyPassword, createSession } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const { identifier, username, phone, password } = await request.json();
    const loginId = (identifier || phone || username || "").trim();

    if (!loginId || !password) {
      return NextResponse.json(
        { error: "Phone number/email and password are required." },
        { status: 400 }
      );
    }

    const rows = await query<any[]>(
      "SELECT id, username, email, phone, password_hash, full_name, role, is_active, must_change_password FROM users WHERE phone = ? OR username = ? OR email = ?",
      [loginId, loginId, loginId]
    );

    if (!rows || rows.length === 0) {
      return NextResponse.json(
        { error: "Invalid credentials." },
        { status: 401 }
      );
    }

    const user = rows[0];

    if (!user.is_active) {
      return NextResponse.json(
        { error: "This account has been deactivated. Please contact an administrator." },
        { status: 403 }
      );
    }

    const isMatch = verifyPassword(password, user.password_hash);
    if (!isMatch) {
      return NextResponse.json(
        { error: "Invalid credentials." },
        { status: 401 }
      );
    }

    await createSession(user.id, user.role);

    // Audit log
    await query(
      "INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details) VALUES (?, ?, ?, ?, ?)",
      [
        user.id,
        "LOGIN",
        "USER",
        String(user.id),
        JSON.stringify({ username: user.username, role: user.role }),
      ]
    );

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        phone: user.phone || "9876543210",
        must_change_password: user.must_change_password,
      },
    });
  } catch (error: any) {
    console.error("Login API error:", error);
    return NextResponse.json(
      { error: "Internal server error." },
      { status: 500 }
    );
  }
}
