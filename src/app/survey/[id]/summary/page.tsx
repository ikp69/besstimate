"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import { computeLoadStats, computeReadingStats } from "@/lib/mock-data";
import { AppIcon } from "@/components/Icon";
import { PageHeader, SectionCard, StatusBadge } from "@/components/besstimate";

import { validateSurveyCompleteness } from "@/lib/survey-validation";

export default function SummaryStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey } = useSurveys();
  const record = getSurvey(surveyId);

  const loadStats = computeLoadStats(record.loads || []);
  const readingStats = computeReadingStats(record.readings || []);
  const validation = validateSurveyCompleteness(record);

  const isSubmitted =
    record.survey?.status?.toLowerCase() === "submitted" ||
    record.survey?.status?.toUpperCase() === "SUBMITTED" ||
    record.survey?.status?.toUpperCase() === "APPROVED";

  const areaM2 = (record.feasibility?.areaLengthM || 0) * (record.feasibility?.areaWidthM || 0);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <PageHeader
        iconName="summary"
        title="Survey Summary & Review"
        description="Review collected field data, quality flags, and electrical metrics before engineering handoff."
        whyItMatters="Submitting this survey locks the dataset for automated Lith-ON BESS sizing algorithms and engineer technical evaluation."
      />

      {/* Completeness & Verification Audit */}
      <SectionCard
        title={`Survey Completeness Audit (${validation.completionScore}%)`}
        description={
          isSubmitted
            ? "Survey was validated and submitted for Engineering Review"
            : validation.isComplete
            ? "All mandatory technical parameters are filled. Ready for Engineering Submission."
            : `${validation.incompleteSteps.length} section(s) require attention before submission can proceed.`
        }
      >
        <div className="space-y-3">
          {validation.isComplete ? (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>All 9 mandatory data-entry sections passed validation checks cleanly.</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-200 text-emerald-800 font-bold text-[10px] uppercase">
                Ready
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              {validation.incompleteSteps.map((step) => (
                <div
                  key={step.stepSlug}
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="font-bold flex items-center gap-1.5">
                      <span className="text-amber-500 font-extrabold">⚠️ Step {step.stepNumber}:</span>
                      <span>{step.stepTitle}</span>
                    </div>
                    <ul className="mt-1 text-[11px] text-amber-800 dark:text-amber-300 list-disc list-inside space-y-0.5">
                      {step.missingRequirements.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={`/survey/${surveyId}/${step.stepSlug}`}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white font-bold text-[10px] rounded-lg shrink-0 transition-colors"
                  >
                    Complete →
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </SectionCard>

      {/* Key Metrics Summary Cards */}
      <SectionCard title="Electrical & Site Key Indicators" description="Consolidated parameter summary">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] text-slate-500 uppercase font-semibold block">Institution</span>
            <span className="text-sm font-bold text-slate-900 truncate block mt-0.5">
              {record.survey.institutionName || "Unnamed Site"}
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] text-slate-500 uppercase font-semibold block">Connection</span>
            <span className="text-sm font-bold text-slate-900 truncate block mt-0.5">
              {record.electrical.connectionType || "LT"} ({record.electrical.sanctionedLoadKw || 0} kW)
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] text-slate-500 uppercase font-semibold block">Total Running Load</span>
            <span className="text-sm font-bold text-brand-brightblue block mt-0.5">
              {loadStats.runningKw} kW
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] text-slate-500 uppercase font-semibold block">Measured Peak</span>
            <span className="text-sm font-bold text-amber-600 block mt-0.5">
              {readingStats.peak} kW
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] text-slate-500 uppercase font-semibold block">BESS Usable Area</span>
            <span className="text-sm font-bold text-slate-900 block mt-0.5">
              {areaM2.toFixed(1)} m²
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] text-slate-500 uppercase font-semibold block">Solar PV Capacity</span>
            <span className="text-sm font-bold text-amber-600 block mt-0.5">
              {record.solar?.kwpInstalled || 0} kWp ({record.solar?.peakPowerKw || Math.round((record.solar?.kwpInstalled || 0) * 0.82)} kW AC peak)
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] text-slate-500 uppercase font-semibold block">Bills History</span>
            <span className="text-sm font-bold text-slate-900 block mt-0.5">
              {(record.bills || []).length} months
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] text-slate-500 uppercase font-semibold block">Site Photos</span>
            <span className="text-sm font-bold text-slate-900 block mt-0.5">
              {(record.photos || []).length} attached
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[11px] text-slate-500 uppercase font-semibold block">Survey Status</span>
            <div className="mt-0.5">
              <StatusBadge status={record.survey.status || "draft"} />
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Direct Engineer View Navigation — Only visible once submitted */}
      {isSubmitted ? (
        <SectionCard
          title="View Engineering Calculation Outputs"
          description="Inspect calculated BESS feasibility verdict and battery capacity sizing options"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Link
              href={`/report/survey/${surveyId}?tab=viability`}
              className="p-4 rounded-xl border border-slate-200 bg-white hover:border-brand-brightblue hover:shadow-xs transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 shadow-2xs">
                  <AppIcon name="summary" className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 group-hover:text-brand-brightblue">
                    Viability Verdict
                  </h4>
                  <p className="text-xs text-slate-500">
                    Financial IRR, payback & gate checks
                  </p>
                </div>
              </div>
              <span className="text-slate-400 group-hover:text-brand-brightblue font-bold">→</span>
            </Link>

            <Link
              href={`/report/survey/${surveyId}?tab=sizing`}
              className="p-4 rounded-xl border border-slate-200 bg-white hover:border-brand-brightblue hover:shadow-xs transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 shadow-2xs">
                  <AppIcon name="zap" className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 group-hover:text-brand-brightblue">
                    BESS Sizing Options
                  </h4>
                  <p className="text-xs text-slate-500">
                    Min, recommended & extended capacity
                  </p>
                </div>
              </div>
              <span className="text-slate-400 group-hover:text-brand-brightblue font-bold">→</span>
            </Link>
          </div>
        </SectionCard>
      ) : (
        <SectionCard
          title="Technical Feasibility Report Status"
          description="Report generation requirement"
        >
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-center gap-3">
            <span className="text-amber-500 text-base">🔒</span>
            <span>
              The Technical Feasibility Report is currently locked. Complete all required survey sections and click <strong>Submit Survey for Review</strong> to unlock automated BESS sizing and financial reports.
            </span>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
