"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { TrendingUp } from "lucide-react";
import { ViabilityVerdictSection } from "@/components/report/ViabilityVerdictSection";
import { useReportData } from "@/lib/shared";

const SHOW_VIABILITY = false;

export default function ViabilityPage() {
  const pathname = usePathname();
  const router = useRouter();
  const surveyId = pathname.split("/")[3] || "srv-001";

  // Viability page is hidden - redirect to main report overview viability tab
  useEffect(() => {
    if (!SHOW_VIABILITY) {
      router.replace(`/report/survey/${surveyId}?tab=viability`);
    }
  }, [router, surveyId]);

  const {
    loading,
    targetRecord,
    viability,
    finalActiveAssumptions,
    scenarios,
    primaryScenarioId,
    setPrimaryScenarioId,
  } = useReportData(surveyId);

  if (!SHOW_VIABILITY) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-sm mt-6">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-4 text-slate-400">
          <TrendingUp className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 mb-1">Viability Verdict Integrated in Report</h2>
        <p className="text-xs text-slate-500 max-w-md mb-6">
          The technical Viability Verdict is directly integrated into the main survey report. Redirecting to report overview...
        </p>
        <Link
          href={`/report/survey/${surveyId}?tab=viability`}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
        >
          View Viability Verdict in Report →
        </Link>
      </div>
    );
  }

  if (loading && (!targetRecord || !targetRecord.survey?.institutionName)) {
    return (
      <div className="space-y-6 font-sans">
        <div className="bg-white rounded-2xl border border-slate-200 p-12 shadow-sm text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-brand-brightblue mb-3" />
          <p className="text-xs font-semibold text-slate-600">Loading technical viability assessment...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      <ViabilityVerdictSection
        record={targetRecord}
        viability={viability}
        assumptions={finalActiveAssumptions}
        scenarios={scenarios}
        primaryScenarioId={primaryScenarioId}
        onSetPrimaryScenario={setPrimaryScenarioId}
      />
    </div>
  );
}

