export type UserRole = "SUPERADMIN" | "ADMIN" | "ENGINEER";

export interface AuthenticatedUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: number;
  phone?: string | null;
  must_change_password: number;
  last_login?: string | null;
}

export function isAdministrator(role?: string | null): boolean {
  return role === "ADMIN" || role === "SUPERADMIN";
}

export function isSuperAdmin(role?: string | null): boolean {
  return role === "SUPERADMIN";
}

export function isEngineer(role?: string | null): boolean {
  return role === "ENGINEER" || role === "ADMIN" || role === "SUPERADMIN";
}
