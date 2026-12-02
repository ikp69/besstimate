import crypto from "crypto";
import { cookies } from "next/headers";
import { query } from "./mysql";

export interface DbUser {
  id: number;
  username: string;
  email: string;
  phone?: string | null;
  full_name: string;
  role: "SUPERADMIN" | "ADMIN" | "ENGINEER";
  is_active: number;
  must_change_password: number;
  last_login?: string | null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hash] = parts;
  const testHash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(testHash, "hex"));
}

export async function createSession(userId: number, role?: string): Promise<string> {
  const sessionId = crypto.randomBytes(32).toString("hex");
  // Expire in 7 days
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");

  await query(
    "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)",
    [sessionId, userId, expiresAt]
  );

  await query(
    "UPDATE users SET last_login = NOW() WHERE id = ?",
    [userId]
  );

  const cookieStore = await cookies();
  cookieStore.set("besstimate_session", sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60,
    path: "/",
  });

  if (role) {
    cookieStore.set("besstimate_role", role, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60,
      path: "/",
    });
  }

  return sessionId;
}

export async function getCurrentUser(): Promise<DbUser | null> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("besstimate_session");

    if (sessionCookie && sessionCookie.value) {
      const sessionId = sessionCookie.value;

      const rows = await query<any[]>(
        `SELECT u.id, u.username, u.email, u.phone, u.full_name, u.role, u.is_active, u.must_change_password, u.last_login
         FROM sessions s
         JOIN users u ON s.user_id = u.id
         WHERE s.id = ? AND s.expires_at > NOW() AND u.is_active = 1`,
        [sessionId]
      );

      if (rows && rows.length > 0) {
        return rows[0] as DbUser;
      }
    }

    // Fallback: Check for offline user cookie set during client-side auth caching
    const offlineCookie = cookieStore.get("besstimate_offline_user");
    if (offlineCookie && offlineCookie.value) {
      try {
        const parsed = JSON.parse(decodeURIComponent(offlineCookie.value));
        if (parsed) {
          // If this engineer exists in the database by phone or username, link to their real account
          if (parsed.phone || parsed.username) {
            try {
              const dbUsers = await query<any[]>(
                `SELECT id, username, email, phone, full_name, role, is_active 
                 FROM users 
                 WHERE (phone = ? AND phone != '') OR (username = ? AND username != '') 
                 LIMIT 1`,
                [parsed.phone || "", parsed.username || ""]
              );
              if (dbUsers && dbUsers.length > 0) {
                const u = dbUsers[0];
                return {
                  id: u.id,
                  username: u.username,
                  email: u.email,
                  phone: u.phone,
                  full_name: u.full_name,
                  role: u.role,
                  is_active: u.is_active,
                  must_change_password: 0,
                };
              }
            } catch (dbErr) {
              // DB unreachable in offline mode — continue to fallback
            }
          }

          // If phone is not in database or offline: Assign safe non-conflicting negative ID
          // Offline guests are ALWAYS restricted to ENGINEER role, NEVER ADMIN
          return {
            id: -999,
            username: parsed.username || "field.engineer",
            email: parsed.email || `${parsed.username || "engineer"}@offline.local`,
            phone: parsed.phone || "",
            full_name: parsed.full_name || "Field Engineer",
            role: "ENGINEER",
            is_active: 1,
            must_change_password: 0,
          };
        }
      } catch (err) {
        console.error("Failed to parse offline cookie in getCurrentUser:", err);
      }
    }

    return null;
  } catch (error) {
    console.error("Error in getCurrentUser:", error);
    return null;
  }
}

export async function destroySession(): Promise<void> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("besstimate_session");

    if (sessionCookie && sessionCookie.value) {
      await query("DELETE FROM sessions WHERE id = ?", [sessionCookie.value]);
    }

    cookieStore.delete("besstimate_session");
    cookieStore.delete("besstimate_role");
    cookieStore.delete("besstimate_offline_mode");
    cookieStore.delete("besstimate_offline_user");
  } catch (error) {
    console.error("Error destroying session:", error);
  }
}
