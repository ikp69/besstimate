import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    const cookieStore = await cookies();
    const offlineUserCookie = cookieStore.get("besstimate_offline_user");
    if (offlineUserCookie?.value) {
      try {
        const parsed = JSON.parse(decodeURIComponent(offlineUserCookie.value));
        if (parsed && (parsed.full_name || parsed.username)) {
          return NextResponse.json({
            authenticated: true,
            user: {
              id: parsed.id || "offline-engineer",
              username: parsed.username || "field.engineer",
              email: parsed.email || "field.engineer@lithon.local",
              full_name: parsed.full_name || "Field Engineer",
              phone: parsed.phone || "",
              role: "ENGINEER",
              must_change_password: 0,
              is_offline_guest: true,
            },
          });
        }
      } catch (err) {
        // Fall back to offlineMode check
      }
    }

    const offlineMode = cookieStore.get("besstimate_offline_mode");
    if (offlineMode?.value === "1" || offlineMode?.value === "true") {
      return NextResponse.json({
        authenticated: true,
        user: {
          id: "offline-engineer",
          username: "field.engineer",
          email: "field.engineer@lithon.local",
          full_name: "Field Engineer",
          phone: "",
          role: "ENGINEER",
          must_change_password: 0,
          is_offline_guest: true,
        },
      });
    }

    return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
  }

  const res = NextResponse.json({
    authenticated: true,
    user: {
      id: user.id,
      username: user.username,
      phone: user.phone || "",
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      must_change_password: user.must_change_password,
    },
  });

  res.cookies.set("besstimate_role", user.role, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60,
    path: "/",
  });

  return res;
}
