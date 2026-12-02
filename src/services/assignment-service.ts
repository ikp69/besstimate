import { query } from "@/lib/mysql";
import { AuthenticatedUser } from "@/domain/auth/roles";
import { assertAdmin } from "@/domain/auth/permissions";

export async function assignSurveyService(
  user: AuthenticatedUser | null | undefined,
  surveyId: string,
  engineerId: number
): Promise<{ success: boolean; message?: string; error?: string; statusCode?: number }> {
  assertAdmin(user);

  if (!surveyId || !engineerId) {
    return { success: false, error: "surveyId and engineerId are required.", statusCode: 400 };
  }

  // Verify survey exists
  const surveyRows = await query<any[]>("SELECT id, status, archived_at FROM surveys WHERE id = ?", [surveyId]);
  if (!surveyRows || surveyRows.length === 0 || surveyRows[0].archived_at) {
    return { success: false, error: "Survey not found.", statusCode: 404 };
  }

  // Verify target engineer exists and is active
  const engRows = await query<any[]>(
    "SELECT id, full_name, role, is_active FROM users WHERE id = ?",
    [engineerId]
  );

  if (!engRows || engRows.length === 0 || engRows[0].role !== "ENGINEER" || !engRows[0].is_active) {
    return { success: false, error: "Invalid or inactive engineer selected.", statusCode: 400 };
  }

  const engineer = engRows[0];

  // Upsert assignment record
  await query(
    `INSERT INTO survey_assignments (survey_id, engineer_id, assigned_by, status)
     VALUES (?, ?, ?, 'PENDING')
     ON DUPLICATE KEY UPDATE engineer_id = VALUES(engineer_id), assigned_by = VALUES(assigned_by), updated_at = NOW()`,
    [surveyId, engineerId, user.id]
  );

  // Update survey status to ASSIGNED if currently SUBMITTED
  await query(
    "UPDATE surveys SET status = CASE WHEN status = 'SUBMITTED' THEN 'ASSIGNED' ELSE status END, updated_at = NOW() WHERE id = ?",
    [surveyId]
  );

  // Audit log
  await query(
    "INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details) VALUES (?, ?, ?, ?, ?)",
    [
      user.id,
      "ASSIGN_SURVEY",
      "SURVEY",
      surveyId,
      JSON.stringify({ assigned_to: engineerId, engineer_name: engineer.full_name }),
    ]
  );

  return { success: true, message: `Survey successfully assigned to ${engineer.full_name}.` };
}
