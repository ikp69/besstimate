"use client";

import React, { useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  FileSearch,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Info,
  Scale,
  Zap,
  TrendingDown,
} from "lucide-react";
import type { SurveyRecord } from "@/lib/survey-context";
import {
  auditSurveyPlausibility,
  BILL_BENCHMARK_TABLE,
  type AuditCheckItem,
} from "@/lib/engine/survey-audit";

interface SurveyPlausibilityAuditCardProps {
  surveyRecord: Partial<SurveyRecord>;
  onPopulateReviewComments?: (notes: string) => void;
}

export function SurveyPlausibilityAuditCard({
  surveyRecord,
  onPopulateReviewComments,
}: SurveyPlausibilityAuditCardProps) {
  const [showTable, setShowTable] = useState(false);
  const [copied, setCopied] = useState(false);

  const audit = auditSurveyPlausibility(surveyRecord);

  const isAuthentic = audit.plausibilityRating === "HIGH_AUTHENTICITY";
  const isModerate = audit.plausibilityRating === "MODERATE_WARNINGS";
  const isSuspect = audit.plausibilityRating === "SUSPECT_DATA";

  const handleCopyAuditNotes = () => {
    const issues = audit.checks
      .filter((c) => c.status !== "PASS")
      .map((c) => `[${c.status}] ${c.title}: ${c.message}${c.recommendation ? ` -> Action: ${c.recommendation}` : ""}`)
      .join("\n");

    const textToCopy = `=== SURVEY DATA PLAUSIBILITY AUDIT (Score: ${audit.overallScore}/100 - ${audit.ratingLabel}) ===\nReference Bill Tier: ₹${audit.billAmountLakhs} Lakhs/mo\nRecommendation: ${audit.reviewRecommendation}\n\n${issues || "All checks physically verified against C&I electrical benchmarks."}`;

    if (onPopulateReviewComments) {
      onPopulateReviewComments(textToCopy);
    }

    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
      {/* Top Banner Header */}
      <div
        className={`p-4 sm:p-5 border-b transition-colors ${
          isAuthentic
            ? "bg-emerald-50/80 border-emerald-200 text-emerald-950"
            : isModerate
            ? "bg-amber-50/80 border-amber-200 text-amber-950"
            : "bg-red-50/80 border-red-200 text-red-950"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-xl text-white shadow-xs shrink-0 ${
                isAuthentic ? "bg-emerald-600" : isModerate ? "bg-amber-600" : "bg-red-600"
              }`}
            >
              {isAuthentic ? (
                <ShieldCheck className="w-5 h-5" />
              ) : isModerate ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <ShieldAlert className="w-5 h-5" />
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-extrabold tracking-tight">
                  Survey Data Plausibility & Authenticity Audit
                </h3>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${
                    isAuthentic
                      ? "bg-emerald-200 text-emerald-900"
                      : isModerate
                      ? "bg-amber-200 text-amber-900"
                      : "bg-red-200 text-red-900"
                  }`}
                >
                  {audit.ratingLabel}
                </span>
              </div>
              <p className="text-xs opacity-90 mt-0.5">
                Evaluates physical realism against empirical C&amp;I benchmarks (Reference Bill:{" "}
                <strong className="font-mono">₹{audit.billAmountLakhs} Lakhs/mo</strong>).
              </p>
            </div>
          </div>

          {/* Plausibility Score Pill */}
          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold tracking-wider block opacity-70">
                Plausibility Index
              </span>
              <span className="text-2xl font-black font-mono leading-none">
                {audit.overallScore}
                <span className="text-sm font-semibold opacity-60">/100</span>
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyAuditNotes}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white/90 hover:bg-white text-slate-800 border border-slate-300 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
              title="Copy audit findings into review decision notes"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied to Clipboard!" : "Copy Audit Notes"}</span>
            </button>
          </div>
        </div>

        {/* Summary Description Box */}
        <div className="mt-3.5 pt-3 border-t border-black/10 text-xs leading-relaxed flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 opacity-75" />
          <div>
            <span>{audit.summary}</span>
            <span className="block mt-1 font-semibold">
              Action Recommendation:{" "}
              <span className="underline underline-offset-2">{audit.reviewRecommendation}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Audit Checklist Table */}
      <div className="p-4 sm:p-5 space-y-3">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <FileSearch className="w-3.5 h-3.5 text-blue-600" />
          <span>Cross-Verification Audit Matrix (Field Input vs. Physical Physics)</span>
        </h4>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                <th className="py-2.5 px-3">Audit Dimension</th>
                <th className="py-2.5 px-3">Field Surveyor Input</th>
                <th className="py-2.5 px-3">Physical Reference Envelope</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3">Diagnostic Finding &amp; Corrective Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {audit.checks.map((chk) => (
                <tr
                  key={chk.id}
                  className={`transition-colors ${
                    chk.status === "FAIL"
                      ? "bg-red-50/40"
                      : chk.status === "WARN"
                      ? "bg-amber-50/30"
                      : "hover:bg-slate-50/50"
                  }`}
                >
                  <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                    {chk.title}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {chk.surveyValueDisplay}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                    {chk.expectedBenchmarkDisplay}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    {chk.status === "PASS" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" /> PASS
                      </span>
                    )}
                    {chk.status === "WARN" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">
                        <AlertTriangle className="w-3 h-3 text-amber-600" /> WARN
                      </span>
                    )}
                    {chk.status === "FAIL" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-100 text-red-800 border border-red-200">
                        <XCircle className="w-3 h-3 text-red-600" /> FAIL
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 text-[11px] leading-relaxed">
                    <span className="font-medium">{chk.message}</span>
                    {chk.recommendation && (
                      <span className="block mt-0.5 text-blue-700 font-semibold">
                        &rarr; Action: {chk.recommendation}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Collapsible Reference Data Table */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowTable(!showTable)}
            className="text-xs font-bold text-slate-600 hover:text-blue-700 flex items-center gap-1.5 transition-colors cursor-pointer py-1"
          >
            <span>{showTable ? "Hide" : "View"} Empirical Reference Benchmark Matrix (29 Billing Tiers)</span>
            {showTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showTable && (
            <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2 animate-in fade-in duration-150">
              <div className="flex items-center justify-between text-slate-600 text-[11px]">
                <span>
                  Source: <strong>Approx Consumption from Average bill.xlsx</strong> (Tariff basis: ₹8.00/kWh, 30 days/mo, 24h factor).
                </span>
                <span className="text-slate-500 font-mono">Showing 29 Tiers</span>
              </div>

              <div className="overflow-x-auto max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left text-[11px] border-collapse font-mono">
                  <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-slate-700 font-sans font-bold">
                    <tr>
                      <th className="py-2 px-2.5">Monthly Bill</th>
                      <th className="py-2 px-2.5">Monthly Energy</th>
                      <th className="py-2 px-2.5">Daily Energy</th>
                      <th className="py-2 px-2.5">Avg Load</th>
                      <th className="py-2 px-2.5">Stable Base</th>
                      <th className="py-2 px-2.5">Peak Demand</th>
                      <th className="py-2 px-2.5">BESS Sizing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {BILL_BENCHMARK_TABLE.map((row, idx) => (
                      <tr
                        key={idx}
                        className={
                          audit.billAmountLakhs >= row.minBillLakhs &&
                          audit.billAmountLakhs < row.maxBillLakhs
                            ? "bg-blue-100/60 font-bold text-blue-900"
                            : "hover:bg-slate-50"
                        }
                      >
                        <td className="py-1.5 px-2.5 font-sans">
                          ₹{row.minBillLakhs}&ndash;{row.maxBillLakhs} Lakh
                        </td>
                        <td className="py-1.5 px-2.5">
                          {row.minMonthlyUnits.toLocaleString("en-IN")}&ndash;{row.maxMonthlyUnits.toLocaleString("en-IN")} kWh
                        </td>
                        <td className="py-1.5 px-2.5">
                          {row.minDailyUnits.toLocaleString("en-IN")}&ndash;{row.maxDailyUnits.toLocaleString("en-IN")} kWh
                        </td>
                        <td className="py-1.5 px-2.5">
                          {row.minAvgLoadKw}&ndash;{row.maxAvgLoadKw} kW
                        </td>
                        <td className="py-1.5 px-2.5">
                          {row.minStableLoadKw}&ndash;{row.maxStableLoadKw} kW
                        </td>
                        <td className="py-1.5 px-2.5">
                          {row.minPeakLoadKw}&ndash;{row.maxPeakLoadKw} kW
                        </td>
                        <td className="py-1.5 px-2.5 font-sans font-semibold">
                          {row.minBessKwh}&ndash;{row.maxBessKwh} kWh
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
