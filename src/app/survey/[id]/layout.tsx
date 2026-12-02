"use client";

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { WIZARD_STEPS } from "@/lib/types";
import { useSurveys, computeStepCompletion, computeSurveyCompletionPct } from "@/lib/survey-context";
import { validateSurveyCompleteness, validateStepCompleteness, type SurveyCompletenessResult } from "@/lib/survey-validation";
import { AutosaveIndicator, type AutosaveState } from "@/components/besstimate/AutosaveIndicator";
import { AlertTriangle, AlertCircle, CheckCircle2, ArrowRight, X, ExternalLink, ShieldCheck, Eye, Lock, Shield, Zap } from "lucide-react";
import { getCachedUser, setCachedUser } from "@/lib/offline-auth";

// ============================================================
// Dev/Prod Validation Toggle
// ============================================================
const IS_DEV_MODE = process.env.NODE_ENV === "development";
const ENFORCE_VALIDATION = !IS_DEV_MODE;

// ============================================================
// Autosave Context — shared across all page components
// ============================================================
interface AutosaveContextType {
  state: AutosaveState;
  lastSaved: Date | null;
  notifySaving: () => void;
  notifySaved: () => void;
  notifyError: () => void;
  triggerSave: () => void;
  isReadOnly?: boolean;
}

const AutosaveContext = createContext<AutosaveContextType | null>(null);

export function useAutosaveStatus() {
  const ctx = useContext(AutosaveContext);
  if (!ctx) throw new Error("useAutosaveStatus must be used within SurveyLayout");
  return ctx;
}

export default function SurveyLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isReadOnlyMode = searchParams.get("readonly") === "true";

  const {
    submitSurvey,
    getSurvey,
    hasSurvey,
    loadSurvey,
    setSurveyRecord,
    updateSurveySections,
    surveys,
    isMounted,
    isOnline,
  } = useSurveys();

  const parts = pathname.split("/");
  const surveyId = parts[2] || "new";
  const currentSlug = parts[3] || parts.pop() || "";
  const currentStep = WIZARD_STEPS.find((s) => s.slug === currentSlug);
  const currentIdx = currentStep ? currentStep.id : 0; // Updated: id now starts at 0

  // Authoritative live record derived directly from survey context
  const record = surveys[surveyId] || getSurvey(surveyId);
  const [loadingRecord, setLoadingRecord] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [validationModal, setValidationModal] = useState<SurveyCompletenessResult | null>(null);
  const [stepValidationError, setStepValidationError] = useState<{
    stepTitle: string;
    missingRequirements: string[];
  } | null>(null);

  // Clear step validation error upon page change
  useEffect(() => {
    setStepValidationError(null);
  }, [pathname]);

  // Sync survey record — support local new draft creation & offline state while enforcing 404 for unknown IDs
  useEffect(() => {
    if (!surveyId || surveyId === "new") {
      setNotFound(true);
      setLoadingRecord(false);
      return;
    }

    const hasLocal = hasSurvey(surveyId) || Boolean(surveys[surveyId]?.survey?.id);
    if (hasLocal) {
      setNotFound(false);
      setLoadingRecord(false);
    } else if (!isMounted) {
      setLoadingRecord(true);
    }

    // Fetch authoritative database record from server to ensure status updates (such as CLARIFICATION_REQUIRED)
    // and engineering review feedback notes are synced live
    fetch(`/api/surveys/${surveyId}`)
      .then((r) => {
        if (r.status === 404) {
          if (!hasSurvey(surveyId) && !surveys[surveyId]?.survey?.id) setNotFound(true);
          return null;
        }
        return r.json();
      })
      .then((d) => {
        if (d && d.survey_record) {
          setSurveyRecord(surveyId, d.survey_record);
          setNotFound(false);
        } else if (!hasSurvey(surveyId) && !surveys[surveyId]?.survey?.id) {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (!hasSurvey(surveyId) && !surveys[surveyId]?.survey?.id) setNotFound(true);
      })
      .finally(() => setLoadingRecord(false));
  }, [surveyId, isMounted]);

  // Current authenticated user detection for role awareness
  const [currentUser, setCurrentUser] = useState<any>(null);
  useEffect(() => {
    const cached = getCachedUser();
    if (cached) setCurrentUser(cached);
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.authenticated && d.user) {
          setCurrentUser(d.user);
          setCachedUser(d.user);
        }
      })
      .catch(() => {});
  }, []);

  // Autosave state management
  const [autosaveState, setAutosaveState] = useState<AutosaveState>("idle");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const notifySaving = useCallback(() => {
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    setAutosaveState("saving");
  }, []);

  const notifySaved = useCallback(() => {
    setAutosaveState("saved");
    setLastSaved(new Date());
    savedTimerRef.current = setTimeout(() => setAutosaveState("idle"), 3000);
  }, []);

  const notifyError = useCallback(() => {
    setAutosaveState("error");
  }, []);

  const triggerSave = useCallback(() => {
    notifySaving();
    setTimeout(() => {
      notifySaved();
    }, 400);
  }, [notifySaving, notifySaved]);

  // Check whether this survey is submitted
  const isSubmitted =
    record?.survey?.status?.toLowerCase() === "submitted" ||
    record?.survey?.status?.toUpperCase() === "SUBMITTED" ||
    record?.survey?.status?.toUpperCase() === "APPROVED" ||
    record?.survey?.status?.toUpperCase() === "UNDER_ENGINEERING_REVIEW";

  // 404 Guard: Enforce database check — if survey does not exist in DB or state, render 404
  if (isMounted && !loadingRecord && (notFound || !record || !record.survey || !record.survey.id)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-900 p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 font-black text-xl flex items-center justify-center mx-auto border border-red-100">
            404
          </div>
          <h2 className="text-xl font-bold text-slate-900">Survey Not Found</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            The requested survey ID <code className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded font-mono font-semibold">{surveyId}</code> does not exist or has been removed.
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-block w-full py-2.5 px-4 bg-brand-navy hover:bg-brand-navy/90 text-white font-bold text-xs rounded-xl shadow-sm transition-colors"
            >
              ← Return to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const stepStatuses = computeStepCompletion(record);
  const completionPct = isSubmitted ? 100 : computeSurveyCompletionPct(record);

  const handleSubmit = async () => {
    setSubmitError(null);
    const liveRecord = surveys[surveyId] || getSurvey(surveyId) || record;
    const validation = validateSurveyCompleteness(liveRecord);

    if (!validation.isComplete) {
      setValidationModal(validation);
      return;
    }

    try {
      setSubmitting(true);
      const res = await submitSurvey(surveyId);
      if (!res.success) {
        if (res.incompleteSteps) {
          const liveVal = validateSurveyCompleteness(liveRecord);
          setValidationModal({
            isComplete: false,
            completionScore: liveVal.completionScore,
            incompleteSteps: res.incompleteSteps,
            summaryMessage: res.error || "Please complete all mandatory survey steps.",
          });
        } else {
          setSubmitError(res.error || "Submission failed. Please try again.");
        }
        return;
      }
      router.push(`/report/survey/${surveyId}`);
    } catch (e: any) {
      setSubmitError(e.message || "Failed to submit survey.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextStep = () => {
    // If in read-only mode or already submitted, allow free navigation
    if (isSubmitted || isReadOnlyMode) {
      if (currentIdx < WIZARD_STEPS.length - 1) {
        router.push(`/survey/${surveyId}/${WIZARD_STEPS[currentIdx + 1].slug}`);
      }
      return;
    }

    // Dev mode: skip validation, allow free navigation for testing
    if (!ENFORCE_VALIDATION) {
      triggerSave();
      if (currentIdx < WIZARD_STEPS.length - 1) {
        router.push(`/survey/${surveyId}/${WIZARD_STEPS[currentIdx + 1].slug}`);
      }
      return;
    }

    // Production mode: validate current step before proceeding
    // Always fetch latest survey record from survey-context to validate latest inputs
    const currentRec = surveys[surveyId] || getSurvey(surveyId) || record;
    const stepVal = validateStepCompleteness(currentSlug, currentRec);

    if (!stepVal.isComplete) {
      setStepValidationError({
        stepTitle: stepVal.stepTitle,
        missingRequirements: stepVal.missingRequirements,
      });

      // Scroll smoothly to top so surveyor sees the error and missing fields immediately
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // Step is completely filled according to requirements! Clear errors and advance
    setStepValidationError(null);
    triggerSave();
    if (currentIdx < WIZARD_STEPS.length - 1) {
      router.push(`/survey/${surveyId}/${WIZARD_STEPS[currentIdx + 1].slug}`);
    }
  };

  const handleStepDotClick = (e: React.MouseEvent, targetStep: typeof WIZARD_STEPS[number]) => {
    // If navigating backward, or survey is already submitted / read-only, allow freely
    if (isSubmitted || isReadOnlyMode || targetStep.id <= currentIdx + 1) {
      setStepValidationError(null);
      return;
    }

    // Dev mode: allow free navigation without validation
    if (!ENFORCE_VALIDATION) {
      setStepValidationError(null);
      return;
    }

    // Production mode: validate before skipping ahead
    // Attempting to skip ahead to a future step:
    const currentRec = surveys[surveyId] || getSurvey(surveyId) || record;
    const currentVal = validateStepCompleteness(currentSlug, currentRec);
    if (!currentVal.isComplete) {
      e.preventDefault();
      setStepValidationError({
        stepTitle: currentVal.stepTitle,
        missingRequirements: currentVal.missingRequirements,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // Also check intermediate steps between current and target
    for (let i = currentIdx; i < targetStep.id - 1; i++) {
      const intermediateSlug = WIZARD_STEPS[i].slug;
      const intermediateVal = validateStepCompleteness(intermediateSlug, currentRec);
      if (!intermediateVal.isComplete) {
        e.preventDefault();
        setStepValidationError({
          stepTitle: intermediateVal.stepTitle,
          missingRequirements: intermediateVal.missingRequirements,
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    setStepValidationError(null);
  };

  /**
   * Returns visual state of wizard dot:
   */
  const getStepVisualState = (step: typeof WIZARD_STEPS[number]) => {
    if (step.slug === currentSlug) return "active";
    if (isSubmitted) return "complete";
    const status = stepStatuses[step.slug];
    if (status === "complete") return "complete";
    // If a step is incomplete (partial or empty) and the user has passed it or is on summary, highlight with caution '!'
    if (step.id < currentIdx || status === "partial" || currentSlug === "summary") {
      return "incomplete";
    }
    return "empty";
  };

  const getStepDotClass = (state: string) => {
    switch (state) {
      case "active":
        return "bg-brand-brightblue text-white shadow-lg shadow-brand-brightblue/30 ring-2 ring-brand-brightblue/50 scale-110";
      case "complete":
        return "bg-emerald-600 text-white";
      case "incomplete":
        return "bg-amber-500 text-white font-black shadow-md shadow-amber-500/20";
      default:
        return "bg-slate-100 text-slate-500 border border-slate-200 hover:border-slate-300";
    }
  };

  const getStepDotContent = (step: typeof WIZARD_STEPS[number], state: string) => {
    switch (state) {
      case "complete":
        return "✓";
      case "incomplete":
        return "!";
      default:
        return step.id;
    }
  };

  return (
    <AutosaveContext.Provider value={{ state: autosaveState, lastSaved, notifySaving, notifySaved, notifyError, triggerSave }}>
      <div className="min-h-screen flex flex-col bg-surface-50 text-surface-900">
        {/* Header */}
        <header className="app-header">
          <div className="survey-container px-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Link
                  href={currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN" ? "/admin" : "/engineer"}
                  className="btn-ghost text-xs px-2.5 py-1 min-h-0 text-slate-600 hover:text-brand-brightblue font-semibold"
                >
                  ← {currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN" ? "Admin Portal" : "Engineer Portal"}
                </Link>
                {!isOnline && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                    ⚡ Offline
                  </span>
                )}
                {isSubmitted && (
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                    ✓ Submitted
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <img src="/lithon-logo-dark.png" alt="Lith-On" className="h-6 w-auto object-contain" />
                <h1 className="text-sm font-bold text-surface-900">
                  BESS<span className="text-brand-brightblue">timate</span>
                </h1>
              </div>
              <div className="flex items-center gap-2">
                {isSubmitted && isOnline && (
                  <Link
                    href={`/report/survey/${surveyId}`}
                    className="text-[11px] font-bold text-brand-brightblue hover:text-brand-blue flex items-center gap-1"
                  >
                    <span>Feasibility Report</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
                <span className="text-xs text-slate-500 font-mono font-bold">
                  {currentStep ? `${currentStep.id}/10` : ""}
                </span>
              </div>
            </div>

            {/* Step progress dots — data-driven completion (12 steps: 0-11) */}
            <div className="flex items-center gap-1 justify-center flex-wrap">
              {WIZARD_STEPS.slice(0, 2).map((step) => {
                // Desk Analysis Steps (0-1): Highlight with separator
                const state = getStepVisualState(step);
                return (
                  <div key={step.id} className="flex flex-col items-center gap-0.5">
                    <Link
                      href={`/survey/${surveyId}/${step.slug}`}
                      onClick={(e) => handleStepDotClick(e, step)}
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-200 ${getStepDotClass(state)}`}
                      title={`${step.title}${state === "incomplete" ? " (incomplete)" : state === "complete" ? " (complete)" : ""}`}
                    >
                      {step.icon}
                    </Link>
                    <span className="hidden md:block text-[8px] text-slate-500 font-medium truncate max-w-[50px] text-center">
                      {step.shortTitle}
                    </span>
                  </div>
                );
              })}
              <div className="h-0.5 w-4 bg-slate-300 mx-1" title="Desk Analysis Complete → Field Survey" />
              {WIZARD_STEPS.slice(2).map((step) => {
                // Field Survey Steps (2-11)
                const state = getStepVisualState(step);
                return (
                  <div key={step.id} className="flex flex-col items-center gap-0.5">
                    <Link
                      href={`/survey/${surveyId}/${step.slug}`}
                      onClick={(e) => handleStepDotClick(e, step)}
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-200 ${getStepDotClass(state)}`}
                      title={`${step.title}${state === "incomplete" ? " (incomplete)" : state === "complete" ? " (complete)" : ""}`}
                    >
                      {getStepDotContent(step, state)}
                    </Link>
                    <span className="hidden md:block text-[8px] text-slate-500 font-medium truncate max-w-[50px] text-center">
                      {step.shortTitle}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Overall progress — based on actual data (12 steps total) */}
            <div className="mt-2">
              <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
                <span>{isSubmitted ? "Status: Complete & Submitted" : "Survey Progress"}</span>
                <span className="font-mono font-bold text-slate-700">{completionPct}%</span>
              </div>
              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>
          </div>
        </header>

        {/* Global Readonly Mode Report Banner */}
        {isReadOnlyMode && (
          <div className="bg-blue-50 border-b border-blue-200 px-4 py-2.5 text-xs text-blue-950">
            <div className="survey-container flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 font-semibold">
                <Lock className="w-4 h-4 text-brand-brightblue shrink-0" />
                <span>
                  <strong>Report Viewing Mode (Read-Only)</strong> — You are inspecting this collected field survey in read-only report view. Inputs and fields are locked.
                </span>
              </div>
              <div className="flex items-center gap-2">
                {(currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN") ? (
                  <Link
                    href={`/admin/survey/${surveyId}`}
                    className="px-3 py-1 bg-brand-blue hover:bg-brand-brightblue text-white font-extrabold text-[11px] rounded-lg shadow-sm whitespace-nowrap transition-colors flex items-center gap-1"
                  >
                    <span>Executive Dossier</span> 📑
                  </Link>
                ) : (
                  <Link
                    href={`/report/survey/${surveyId}`}
                    className="px-3 py-1 bg-brand-blue hover:bg-brand-brightblue text-white font-extrabold text-[11px] rounded-lg shadow-sm whitespace-nowrap transition-colors flex items-center gap-1"
                  >
                    <span>Technical Report</span> ⚡
                  </Link>
                )}
                <Link
                  href={`/survey/${surveyId}/${currentSlug}`}
                  className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-[11px] rounded-lg shadow-sm whitespace-nowrap transition-colors flex items-center gap-1"
                >
                  <span>Switch to Editing Access</span> ✏️
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Global Submitted Banner — lets surveyor view all form pages without restriction */}
        {isSubmitted && !isReadOnlyMode && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-xs text-emerald-950">
            <div className="survey-container flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>Survey Submitted</strong> — You are viewing the submitted field survey dataset. All 10 sections are accessible below.
                </span>
              </div>
              {isOnline ? (
                <Link
                  href={`/report/survey/${surveyId}`}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg shadow-sm whitespace-nowrap transition-colors flex items-center gap-1"
                >
                  <span>Feasibility Report</span> →
                </Link>
              ) : (
                <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 font-bold text-[11px] rounded-lg border border-emerald-300">
                  Ready to Sync
                </span>
              )}
            </div>
          </div>
        )}



        {/* Role-Aware Banner: Admin Offsite Revision Mode */}
        {!isReadOnlyMode && !isSubmitted && (currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN") && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-950">
            <div className="survey-container flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-medium">
                <Shield className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Admin Offsite Revision Mode</strong> — Editing survey as Administrator. Field surveyor attribution (<strong>{record?.survey?.surveyorName || "Field Surveyor"}</strong>) is preserved.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/admin/survey/${surveyId}`}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] rounded-lg shadow-sm whitespace-nowrap transition-colors flex items-center gap-1"
                >
                  <span>Executive Dossier</span> 📑
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Role-Aware Banner: Engineer Field Survey Mode */}
        {!isReadOnlyMode && !isSubmitted && currentUser?.role === "ENGINEER" && (
          <div className="bg-gradient-to-r from-blue-50 via-sky-50 to-blue-50 border-b border-blue-200/80 px-4 py-2 text-xs text-blue-950 shadow-2xs">
            <div className="survey-container flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-medium">
                <Zap className="w-4 h-4 text-brand-brightblue shrink-0" />
                <span>
                  <strong>Field Survey Mode</strong> — Logged in as <strong>{currentUser?.full_name || "Engineer"}</strong>. Edits autosave locally and sync to cloud.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-blue-700 font-semibold italic">
                  Draft Autosaved
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Clarification Feedback Alert Banner */}
        {((record?.survey?.status?.toUpperCase() === "CLARIFICATION_REQUIRED") || (record?.survey as any)?.lifecycleStatus === "CLARIFICATION_REQUIRED") && (
          <div className="bg-purple-50 border-b border-purple-200 px-4 py-3 text-xs text-purple-950 shadow-xs">
            <div className="survey-container flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-purple-900 flex items-center gap-2">
                    <span className="text-sm">Clarification Requested by Engineering Reviewer</span>
                    {(record?.review?.engineer_name || record?.survey?.clarificationRequestedBy) && (
                      <span className="text-[10px] font-bold text-purple-700 bg-purple-100 border border-purple-200 px-2 py-0.5 rounded-full">
                        👤 {record.review?.engineer_name || record.survey.clarificationRequestedBy}
                      </span>
                    )}
                  </div>
                  <div className="text-purple-800 mt-1 text-xs font-medium bg-white/80 border border-purple-200 rounded-lg p-2.5">
                    <strong>Reviewer Feedback:</strong>{" "}
                    {record?.review?.comments || record?.survey?.clarificationNotes || "Please review the highlighted sections, correct the parameters, and re-submit the survey."}
                  </div>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 bg-purple-100 border border-purple-200 px-2.5 py-1 rounded-lg">
                  ✍️ Form Unlocked for Correction
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Page content with locked pointer-events container when in read-only report mode */}
        <main className={`flex-1 survey-container w-full px-4 py-5 pb-28 animate-fade-in ${isReadOnlyMode ? "pointer-events-none opacity-90 select-none" : ""}`}>
          {/* Google Forms-style Required Fields Validation Alert */}
          {stepValidationError && (
            <div className="mb-6 p-4 rounded-2xl bg-red-50 border-2 border-red-400 shadow-md animate-shake">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                    <AlertCircle className="w-5 h-5 font-bold" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-red-950">
                        Cannot Proceed — Required Questions Unanswered
                      </h4>
                      <span className="text-[10px] font-black uppercase tracking-wider bg-red-600 text-white px-2 py-0.5 rounded-full">
                        Required *
                      </span>
                    </div>
                    <p className="text-xs text-red-700 mt-1">
                      You must complete all required fields on <strong>{stepValidationError.stepTitle}</strong> before you can move to the next section:
                    </p>
                    <ul className="mt-2.5 text-xs text-red-900 list-disc list-inside space-y-1.5 font-semibold bg-white/90 p-3 rounded-xl border border-red-200">
                      {stepValidationError.missingRequirements.map((req, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {req}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStepValidationError(null)}
                  className="text-red-400 hover:text-red-700 p-1 rounded-lg transition-colors cursor-pointer"
                  title="Close alert"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {submitError && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between">
              <span>{submitError}</span>
              <button onClick={() => setSubmitError(null)} className="text-red-500 hover:text-red-700">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {children}
        </main>

        {/* Bottom action bar */}
        <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-xl border-t border-surface-600 p-3 z-50 shadow-[0_-4px_16px_rgba(0,0,0,0.04)]">
          {stepValidationError && (
            <div className="survey-container px-4 mb-2">
              <div className="py-2 px-3.5 bg-red-50 border border-red-300 text-red-900 text-xs font-semibold rounded-xl flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-2 truncate">
                  <span className="w-5 h-5 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">*</span>
                  <span className="truncate">
                    Please fill {stepValidationError.missingRequirements.length} required field(s) on this page to continue.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStepValidationError(null)}
                  className="text-red-500 hover:text-red-800 p-1 shrink-0 ml-2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          <div className="survey-container px-4 flex gap-3">
            {currentIdx > 0 && (
              <Link
                href={`/survey/${surveyId}/${WIZARD_STEPS[currentIdx - 1].slug}`}
                onClick={() => setStepValidationError(null)}
                className="btn-secondary flex-1 text-center py-3"
              >
                ← Previous
              </Link>
            )}

            {currentIdx < WIZARD_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="btn-primary flex-1 text-center py-3 flex items-center justify-center gap-2 cursor-pointer font-bold shadow-sm"
              >
                <span>Save & Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : isSubmitted ? (
              <Link
                href={`/report/survey/${surveyId}`}
                className="btn-primary flex-1 py-3 font-bold text-center flex items-center justify-center gap-2"
                style={{ background: "linear-gradient(135deg, #2563eb, #1d4ed8)" }}
              >
                <ShieldCheck className="w-4 h-4" /> View Engineering Review →
              </Link>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="btn-primary flex-1 py-3 font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                style={{ background: "linear-gradient(135deg, #22c55e, #16a34a)" }}
              >
                {submitting
                  ? "Submitting Survey..."
                  : ((record?.survey?.status?.toUpperCase() === "CLARIFICATION_REQUIRED" || (record?.survey as any)?.lifecycleStatus === "CLARIFICATION_REQUIRED")
                    ? "Re-Submit Survey with Clarifications →"
                    : "Submit Survey for Review")}
              </button>
            )}
          </div>
          {!isSubmitted && (
            <div className="flex justify-center mt-1.5">
              <AutosaveIndicator state={autosaveState} lastSaved={lastSaved} />
            </div>
          )}
        </div>

        {/* Incomplete Survey Submission Validation Modal */}
        {validationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-lg w-full p-6 text-white shadow-2xl animate-scale-in">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">Cannot Submit Incomplete Survey</h3>
                    <p className="text-xs text-amber-300">
                      Engineering evaluation requires complete data across mandatory sections.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setValidationModal(null)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-800/80 rounded-xl p-3 mb-4 border border-slate-700">
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="text-slate-400">Current Survey Completion:</span>
                  <span className="font-bold text-amber-400">{validationModal.completionScore}%</span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Please complete the following {validationModal.incompleteSteps.length} section(s) before submitting:
                </p>
              </div>

              <div className="max-h-60 overflow-y-auto space-y-2.5 mb-6 pr-1">
                {validationModal.incompleteSteps.map((step) => (
                  <div
                    key={step.stepSlug}
                    className="p-3 bg-slate-800/60 rounded-xl border border-slate-700/80 flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold flex items-center justify-center">
                          {step.stepNumber}
                        </span>
                        <h4 className="text-xs font-bold text-white">{step.stepTitle}</h4>
                      </div>
                      <ul className="mt-1 text-[11px] text-slate-400 list-disc list-inside space-y-0.5">
                        {step.missingRequirements.map((req, i) => (
                          <li key={i}>{req}</li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      href={`/survey/${surveyId}/${step.stepSlug}`}
                      onClick={() => setValidationModal(null)}
                      className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-[10px] rounded-lg shrink-0 flex items-center gap-1 transition-colors"
                    >
                      <span>Fix</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setValidationModal(null)}
                  className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Return to Survey Form
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AutosaveContext.Provider>
  );
}
