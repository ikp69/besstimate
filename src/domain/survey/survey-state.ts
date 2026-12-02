export type SurveyLifecycleStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "COMPLETED"
  | "REVIEWED"
  | "ASSIGNED"
  | "UNDER_ENGINEERING_REVIEW"
  | "APPROVED"
  | "CLARIFICATION_REQUIRED"
  | "REJECTED";

export const PERMITTED_LIFECYCLE_TRANSITIONS: Record<SurveyLifecycleStatus, SurveyLifecycleStatus[]> = {
  DRAFT: ["SUBMITTED", "COMPLETED"],
  SUBMITTED: ["ASSIGNED", "UNDER_ENGINEERING_REVIEW", "APPROVED", "CLARIFICATION_REQUIRED", "REJECTED"],
  COMPLETED: ["ASSIGNED", "UNDER_ENGINEERING_REVIEW", "APPROVED", "CLARIFICATION_REQUIRED", "REJECTED"],
  REVIEWED: ["APPROVED", "CLARIFICATION_REQUIRED", "REJECTED"],
  ASSIGNED: ["UNDER_ENGINEERING_REVIEW", "APPROVED", "CLARIFICATION_REQUIRED", "REJECTED"],
  UNDER_ENGINEERING_REVIEW: ["APPROVED", "CLARIFICATION_REQUIRED", "REJECTED"],
  CLARIFICATION_REQUIRED: ["DRAFT", "SUBMITTED"],
  APPROVED: [],
  REJECTED: ["DRAFT"],
};

export function canTransition(current: SurveyLifecycleStatus, next: SurveyLifecycleStatus): boolean {
  if (current === next) return true;
  const allowed = PERMITTED_LIFECYCLE_TRANSITIONS[current];
  return allowed ? allowed.includes(next) : false;
}

export function isEditableSurveyState(status: string): boolean {
  const norm = status.toUpperCase();
  return norm === "DRAFT" || norm === "CLARIFICATION_REQUIRED";
}

export function isReviewableSurveyState(status: string): boolean {
  const norm = status.toUpperCase();
  return (
    norm === "SUBMITTED" ||
    norm === "COMPLETED" ||
    norm === "REVIEWED" ||
    norm === "ASSIGNED" ||
    norm === "UNDER_ENGINEERING_REVIEW" ||
    norm === "APPROVED" ||
    norm === "CLARIFICATION_REQUIRED" ||
    norm === "REJECTED"
  );
}
