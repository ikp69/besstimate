import { AuthenticatedUser, isAdministrator } from "../auth/roles";
import { isEditableSurveyState } from "./survey-state";

export interface SurveyEntityMeta {
  id: string;
  created_by?: number | null;
  surveyor_phone?: string | null;
  surveyor_name?: string | null;
  status: string;
}

export interface SurveyAssignmentMeta {
  survey_id: string;
  engineer_id: number;
}

export function canViewSurvey(
  user: AuthenticatedUser,
  survey: SurveyEntityMeta,
  assignment?: SurveyAssignmentMeta | null
): boolean {
  // Admins & Superadmins can view all surveys
  if (isAdministrator(user.role)) return true;

  // The creator can always view their own survey
  if (survey.created_by != null && Number(survey.created_by) === Number(user.id)) return true;

  // Matching phone number for offline or mobile surveyors
  if (survey.surveyor_phone && user.phone && survey.surveyor_phone.trim() === user.phone.trim()) return true;

  // An engineer assigned to this survey can view it
  if (assignment && Number(assignment.engineer_id) === Number(user.id)) return true;

  return false;
}

export function canEditSurveyDraft(
  user: AuthenticatedUser,
  survey: SurveyEntityMeta,
  assignment?: SurveyAssignmentMeta | null
): boolean {
  if (!isEditableSurveyState(survey.status)) {
    return false;
  }

  // Admins & Superadmins can edit any draft
  if (isAdministrator(user.role)) return true;

  // Owner can edit their own draft
  if (survey.created_by != null && Number(survey.created_by) === Number(user.id)) {
    return true;
  }

  // Matching phone number for offline or mobile surveyors
  if (survey.surveyor_phone && user.phone && survey.surveyor_phone.trim() === user.phone.trim()) {
    return true;
  }

  // Assigned engineer can edit
  if (assignment && Number(assignment.engineer_id) === Number(user.id)) {
    return true;
  }

  // Authenticated engineers in the organization can edit
  if (user.role === "ENGINEER") {
    return true;
  }

  return false;
}

export function canSubmitSurvey(
  user: AuthenticatedUser,
  survey: SurveyEntityMeta,
  assignment?: SurveyAssignmentMeta | null
): boolean {
  if (!isEditableSurveyState(survey.status)) {
    return false;
  }

  // Admins & Superadmins can submit any survey
  if (isAdministrator(user.role)) return true;

  // The creator can submit their own survey
  if (survey.created_by != null && Number(survey.created_by) === Number(user.id)) return true;

  // Matching phone number for offline or mobile surveyors
  if (survey.surveyor_phone && user.phone && survey.surveyor_phone.trim() === user.phone.trim()) return true;

  // Assigned engineer can submit / re-submit
  if (assignment && Number(assignment.engineer_id) === Number(user.id)) return true;

  // Authenticated engineers in the organization can submit
  if (user.role === "ENGINEER") return true;

  return false;
}

export function canAssignSurvey(user: AuthenticatedUser): boolean {
  return isAdministrator(user.role);
}

export function canReviewSurvey(
  user: AuthenticatedUser,
  survey: SurveyEntityMeta,
  assignment?: SurveyAssignmentMeta | null
): boolean {
  if (isAdministrator(user.role)) return true;
  if (user.role === "ENGINEER") {
    // If specifically assigned, or general engineering team review
    if (assignment && Number(assignment.engineer_id) === Number(user.id)) return true;
    return true;
  }
  return false;
}
