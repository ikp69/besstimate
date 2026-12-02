"use client";

export interface OfflineUser {
  id: number | string;
  username: string;
  email: string;
  full_name: string;
  phone?: string;
  role: "SUPERADMIN" | "ADMIN" | "ENGINEER";
  is_offline_guest?: boolean;
  cached_at: number;
}

const CACHE_KEY = "besstimate_cached_user";
const SEVEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000; // 14-day offline lease

export function getCachedUser(): OfflineUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed: OfflineUser = JSON.parse(raw);
    if (!parsed || !parsed.username) return null;
    
    // Check if within offline lease
    if (Date.now() - parsed.cached_at > SEVEN_DAYS_MS) {
      localStorage.removeItem(CACHE_KEY);
      return null;
    }
    return parsed;
  } catch (err) {
    console.error("Failed to parse cached user:", err);
    return null;
  }
}

export function setCachedUser(user: any): OfflineUser {
  if (typeof window === "undefined") return user;
  const existing = getCachedUser();

  // If user being saved is a generic name (e.g. "Field Engineer", "Field Engineer (Offline Mode)")
  // and we already have a real customized name from user entry, preserve the customized name!
  const isIncomingGeneric = !user.full_name || user.full_name === "Field Engineer" || user.full_name.includes("Offline Mode");
  const preservedName = !isIncomingGeneric
    ? user.full_name
    : (existing?.full_name && !existing.full_name.includes("Offline Mode") ? existing.full_name : (user.full_name || "Field Engineer"));

  // Preserve phone number if incoming user doesn't have one but existing does
  const preservedPhone = user.phone || existing?.phone || "";

  const offlineUser: OfflineUser = {
    id: user.id || existing?.id || "local-engineer",
    username: user.username || existing?.username || "engineer",
    email: user.email || existing?.email || "engineer@lithon.local",
    full_name: preservedName,
    phone: preservedPhone,
    role: user.role === "SUPERADMIN" || user.role === "ADMIN" ? user.role : "ENGINEER",
    is_offline_guest: user.is_offline_guest !== undefined ? !!user.is_offline_guest : !!existing?.is_offline_guest,
    cached_at: Date.now(),
  };
  try {
    const jsonStr = JSON.stringify(offlineUser);
    localStorage.setItem(CACHE_KEY, jsonStr);
    document.cookie = "besstimate_offline_mode=1; path=/; max-age=1209600; SameSite=Lax";
    document.cookie = `besstimate_offline_user=${encodeURIComponent(jsonStr)}; path=/; max-age=1209600; SameSite=Lax`;
    document.cookie = `besstimate_role=${offlineUser.role}; path=/; max-age=1209600; SameSite=Lax`;
  } catch (err) {
    console.error("Failed to cache user:", err);
  }
  return offlineUser;
}

export function clearCachedUser(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(CACHE_KEY);
    document.cookie = "besstimate_session=; path=/; max-age=0; SameSite=Lax";
    document.cookie = "besstimate_role=; path=/; max-age=0; SameSite=Lax";
    document.cookie = "besstimate_offline_mode=; path=/; max-age=0; SameSite=Lax";
    document.cookie = "besstimate_offline_user=; path=/; max-age=0; SameSite=Lax";
  } catch (err) {
    console.error("Failed to clear cached user:", err);
  }
}

export function setOfflineGuestUser(fullName: string, phone?: string): OfflineUser {
  const cleanName = fullName.trim() || "Field Engineer";
  const cleanPhone = phone?.trim() || "";
  const guestUser: OfflineUser = {
    id: `guest-${Date.now()}`,
    username: cleanName.toLowerCase().replace(/\s+/g, "."),
    email: `${cleanName.toLowerCase().replace(/\s+/g, ".")}@offline.local`,
    full_name: cleanName,
    phone: cleanPhone,
    role: "ENGINEER",
    is_offline_guest: true,
    cached_at: Date.now(),
  };
  return setCachedUser(guestUser);
}

export function isDeviceOnline(): boolean {
  if (typeof window === "undefined") return true;
  return navigator.onLine;
}
