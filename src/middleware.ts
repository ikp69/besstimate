import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const sessionCookie = request.cookies.get("besstimate_session");
  const roleCookie = request.cookies.get("besstimate_role");
  const offlineCookie = request.cookies.get("besstimate_offline_mode");
  const offlineUserCookie = request.cookies.get("besstimate_offline_user");
  const { pathname } = request.nextUrl;

  const isOfflineActive = offlineCookie?.value === "1" || offlineCookie?.value === "true";

  // Determine user role from cookies
  let userRole: string | null = roleCookie?.value || null;
  if (!userRole && offlineUserCookie?.value) {
    try {
      const parsed = JSON.parse(decodeURIComponent(offlineUserCookie.value));
      userRole = parsed.role || "ENGINEER";
    } catch {}
  }
  if (!userRole && isOfflineActive) {
    userRole = "ENGINEER";
  }

  const isAuthenticated = Boolean((sessionCookie && sessionCookie.value) || isOfflineActive);

  // Redirect legacy /review and /engineer/survey paths to canonical /report and /engineer routes
  if (pathname.startsWith("/review/survey")) {
    const newPath = pathname.replace("/review/survey", "/report/survey");
    return NextResponse.redirect(new URL(newPath, request.url));
  }
  if (pathname.startsWith("/engineer/survey")) {
    const newPath = pathname.replace("/engineer/survey", "/report/survey");
    return NextResponse.redirect(new URL(newPath, request.url));
  }
  if (pathname === "/review") {
    const target = userRole === "ADMIN" || userRole === "SUPERADMIN" ? "/admin" : "/engineer";
    return NextResponse.redirect(new URL(target, request.url));
  }

  // Strict RBAC Gate for /admin:
  // ONLY ADMIN and SUPERADMIN are allowed! Engineers and offline guests are strictly redirected to /engineer.
  if (pathname.startsWith("/admin")) {
    if (!isAuthenticated) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (userRole === "ENGINEER") {
      return NextResponse.redirect(new URL("/engineer", request.url));
    }
  }

  // Strict RBAC Gate for /engineer:
  // ONLY ENGINEERS are allowed! Administrators belong in /admin and must not access /engineer.
  if (pathname.startsWith("/engineer")) {
    if (!isAuthenticated) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (userRole === "ADMIN" || userRole === "SUPERADMIN") {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
  }

  // If already authenticated and visiting /login:
  if (pathname === "/login" && isAuthenticated) {
    const target = userRole === "ADMIN" || userRole === "SUPERADMIN" ? "/admin" : "/engineer";
    return NextResponse.redirect(new URL(target, request.url));
  }

  // If visiting root / while authenticated:
  if (pathname === "/" && isAuthenticated) {
    const target = userRole === "ADMIN" || userRole === "SUPERADMIN" ? "/admin" : "/engineer";
    return NextResponse.redirect(new URL(target, request.url));
  }

  // Protected route patterns that require authentication
  // Note: /report is intentionally NOT protected — admins can access reports directly
  const isProtectedRoute =
    pathname === "/" ||
    pathname.startsWith("/survey");

  if (isProtectedRoute && !isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - api routes (handled individually)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, images, logos
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.png|.*\\.jpg|.*\\.jpeg|.*\\.svg).*)",
  ],
};
