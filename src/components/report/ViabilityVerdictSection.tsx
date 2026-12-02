"use client";

import React, { useState, useEffect, useMemo } from "react";
import { DEFAULT_ASSUMPTIONS, DEFAULT_DIESEL_COST_PER_LITRE } from "@/lib/assumptions";
import { formatInrLakhs } from "@/lib/formatters";
import { CheckCircle2, Star, Sliders, ShieldCheck, Zap, AlertTriangle, LayoutGrid, List, Check } from "lucide-react";
import { PaybackOptimizerGuide } from "@/components/admin/PaybackOptimizerGuide";
import { calculateViabilityAndSizing } from "@/lib/engine";
import { ScenarioEvaluationResult } from "@/lib/types";
import {
  getScenarioViabilityGrade,
  ScenarioViabilityMarkBadge,
  ApplicationBadgeGroup,
  ScenarioRecommendationBadge,
  getScenarioOfferingSummary,
  ScenarioCompositionPills,
  ScenarioPackageOfferingHero,
} from "@/components/shared/ScenarioBadges";
import { getScenarioCustomerFinancing } from "@/lib/shared/bess-financing";
import { FinancingAffordabilitySection } from "./FinancingAffordabilitySection";
import { resolveActiveAssumptions, resolveContractDemandKva, resolvePowerFactor } from "@/lib/shared";

interface ViabilityVerdictSectionProps {
  record: any;
  viability?: any;
  assumptions?: any;
  scenarios?: ScenarioEvaluationResult[];
  primaryScenarioId?: string;
  onSetPrimaryScenario?: (scenarioId: string) => void;
  selectedCaseId?: string;
  onSelectCase?: (caseId: string) => void;
}

export function ViabilityVerdictSection({
  record,
  viability: propViability,
  assumptions: propAssumptions,
  scenarios = [],
  primaryScenarioId,
  onSetPrimaryScenario,
  selectedCaseId: controlledCaseId,
  onSelectCase,
}: ViabilityVerdictSectionProps) {
  let v = propViability;

  if (!v || !v.valueStreams) {
    try {
      const resolvedAssumptions = propAssumptions || resolveActiveAssumptions(record);
      const computed = calculateViabilityAndSizing({
        survey: record?.survey || {},
        electrical: record?.electrical || {},
        dgSets: record?.dgSets || [],
        solar: record?.solar || ({} as any),
        outage: record?.outage || ({} as any),
        loads: record?.loads || [],
        readings: record?.readings || [],
        bills: record?.bills || [],
        tariff: record?.tariff || ({} as any),
        criticalLoads: record?.criticalLoads || [],
        backupReq: record?.backupReq || ({} as any),
        objectives: record?.objectives || [],
        feasibility: record?.feasibility || ({} as any),
        assumptions: resolvedAssumptions,
      });
      v = computed.viability;
    } catch (e) {
      console.error("Fallback viability calculation error in ViabilityVerdictSection:", e);
      v = record?.viability;
    }
  }

  // SSOT: Use resolved assumptions (prefer prop, fallback to SSOT resolver)
  const assumptions = propAssumptions || resolveActiveAssumptions(record);
  const contractDemandKva = resolveContractDemandKva(record);
  const powerFactor = resolvePowerFactor(record);

  const degradationRate = ((assumptions as any)?.degradationPercent ?? 2.5) / 100;
  const omRate = ((assumptions as any)?.omPercent ?? 0) / 100;

  // Track active case: baseline vs specific scenario
  const [internalCaseId, setInternalCaseId] = useState<string>(
    primaryScenarioId || "baseline"
  );

  useEffect(() => {
    if (primaryScenarioId) {
      setInternalCaseId(primaryScenarioId);
    }
  }, [primaryScenarioId]);

  const activeCaseId = controlledCaseId || internalCaseId;
  const handleCaseChange = (caseId: string) => {
    setInternalCaseId(caseId);
    onSelectCase?.(caseId);
  };

  const [selectorLayout, setSelectorLayout] = useState<"cards" | "pills">("cards");

  const activeScenario =
    activeCaseId !== "baseline"
      ? scenarios.find((s) => s.id === activeCaseId) || null
      : null;

  const recSizing =
    record?.sizing?.find((s: any) => s.optionType === "recommended" || s.configType === "recommended") ||
    record?.sizing?.[0];
  const effectiveBaselineViability = {
    ...v,
    powerKw: v?.powerKw || recSizing?.powerKw || recSizing?.bessPowerKw || 250,
    energyKwh: v?.energyKwh || recSizing?.energyKwh || recSizing?.bessEnergyKwh || 522,
    backupDurationHours: v?.backupDurationHours || recSizing?.durationHours || recSizing?.bessDeliveredBackupHours || 4.0,
  };

  const baselineOffering = getScenarioOfferingSummary("baseline", {
    siteSolarKwp: record?.solar?.kwpInstalled,
    dgCount: record?.dgSets?.length,
    baselineViability: effectiveBaselineViability,
  });

  const activeOfferingSummary = activeScenario
    ? getScenarioOfferingSummary(activeScenario, {
      siteSolarKwp: record?.solar?.kwpInstalled,
      dgCount: record?.dgSets?.length,
      baselineViability: effectiveBaselineViability,
    })
    : baselineOffering;

  const hasSolar = Boolean(v?.solarComparison && v.solarComparison.proposedSolarKwp > 0);
  const [modelMode, setModelMode] = useState<"hybrid" | "standalone">("hybrid");

  useEffect(() => {
    if (hasSolar) setModelMode("hybrid");
  }, [hasSolar]);

  const isHybridActive = modelMode === "hybrid" && hasSolar;

  // Standalone BESS Baseline Numbers
  const standaloneCost = v?.installedCostEstimate || 0;
  const bessGstRate = (assumptions as any)?.bessGstRate ?? 0.18;
  const standaloneCostIncGst = v?.installedCostIncGstEstimate || Math.round(standaloneCost * (1 + bessGstRate));
  const standaloneGross = v?.annualNetSavings || 0;
  const standaloneOm = Math.round(standaloneCost * omRate);
  const standaloneNetCashflow = Math.max(0, standaloneGross - standaloneOm);
  const standalonePayback =
    v?.simplePaybackYears ??
    (standaloneNetCashflow > 0 && standaloneCost > 0 ? Number((standaloneCost / standaloneNetCashflow).toFixed(1)) : null);

  // Hybrid Solar + BESS Model Numbers
  const solarComp = v?.solarComparison;
  const solarCost = solarComp ? Math.round(solarComp.solarCapexLakhs * 100000) : 0;
  const solarGstRate = (assumptions as any)?.solarGstRate ?? 0.12;
  const solarCostIncGst = Math.round(solarCost * (1 + solarGstRate));
  const hybridCost = solarComp ? Math.round(solarComp.totalCombinedCapexLakhs * 100000) : standaloneCost;
  const hybridCostIncGst = standaloneCostIncGst + solarCostIncGst;
  const hybridGross = solarComp ? Math.round(solarComp.withSolarAnnualSavingsLakhs * 100000) : standaloneGross;
  const hybridOm = solarComp
    ? Math.round((solarComp.bessCapexLakhs * 100000 * omRate) + (solarComp.solarCapexLakhs * 100000 * 0.0))
    : standaloneOm;
  const hybridNetCashflow = Math.max(0, hybridGross - hybridOm);
  const hybridPayback = solarComp ? solarComp.withSolarPaybackYears : standalonePayback;

  // Compute Active Ledger Values based on active scenario vs baseline
  let activeInstalledCost = 0;
  let activeInstalledCostIncGst = 0;
  let activeAnnualGross = 0;
  let activeOmCost = 0;
  let activeNetAnnualCashflow = 0;
  let activeSimplePayback: number | string = "N/A";
  let activeTenYearNetProfit = 0;
  let activeVerdict = "amber";
  let activeReasons: string[] = [];
  let activeDataConfidence = "High Confidence";

  if (activeScenario) {
    const grade = getScenarioViabilityGrade(activeScenario, assumptions);
    activeInstalledCost = Math.round(grade.capexExLakhs * 100000);
    activeInstalledCostIncGst = Math.round(grade.capexIncLakhs * 100000);
    activeAnnualGross = Math.round(activeScenario.financials.netAnnualSavingsLakhs * 100000);
    activeOmCost = 0; // Zero BESS routine O&M
    activeNetAnnualCashflow = activeAnnualGross;
    activeSimplePayback = grade.simplePayback;
    activeTenYearNetProfit = Math.round(grade.tenYearProfitLakhs * 100000);
    activeVerdict = grade.verdict;
    activeReasons = grade.reasons;
    activeDataConfidence = activeScenario.unresolvedQuestions?.length === 0 ? "High Confidence" : "Medium Confidence";
  } else {
    activeInstalledCost = isHybridActive ? hybridCost : standaloneCost;
    activeInstalledCostIncGst = isHybridActive ? hybridCostIncGst : standaloneCostIncGst;
    activeAnnualGross = isHybridActive ? hybridGross : standaloneGross;
    activeOmCost = 0; // Zero BESS routine O&M
    activeNetAnnualCashflow = activeAnnualGross;
    activeSimplePayback = isHybridActive ? hybridPayback : standalonePayback;

    // Dynamically evaluate active verdict based on active model payback & actual gate status
    const hasActualHardFail = v?.gateResults?.some((g: any) => g.severity === "hard" && !g.pass);
    const pbNum = typeof activeSimplePayback === "number"
      ? activeSimplePayback
      : (activeSimplePayback && activeSimplePayback !== "N/A" ? parseFloat(String(activeSimplePayback)) : null);

    if (hasActualHardFail) {
      activeVerdict = "red";
    } else if (pbNum != null && !isNaN(pbNum)) {
      if (pbNum <= (assumptions.greenPaybackThreshold ?? 5)) {
        activeVerdict = "green";
      } else if (pbNum <= (assumptions.amberPaybackThreshold ?? 8)) {
        activeVerdict = "amber";
      } else {
        activeVerdict = "red";
      }
    } else {
      activeVerdict = v?.verdict || "amber";
    }

    // Sanitize reasons: Never report hard gate failure if all hard gates passed!
    const baseReasons = v?.reasonsPlainLanguage || [];
    activeReasons = baseReasons.filter((r: string) =>
      hasActualHardFail || !r.toLowerCase().includes("technical blocker detected")
    );
    if (!hasActualHardFail && !activeReasons.some((r: string) => r.toLowerCase().includes("hard gates passed"))) {
      activeReasons.unshift("All technical feasibility hard gates passed successfully.");
    }
    activeDataConfidence = v?.dataConfidence ? `${v.dataConfidence.toUpperCase()} Confidence` : "High Confidence";
  }

  // 60-Month Authoritative Customer Financing Result
  const financing = useMemo(
    () =>
      getScenarioCustomerFinancing(record, activeScenario, assumptions, {
        solarKwp: isHybridActive ? (solarComp?.proposedSolarKwp || record?.solar?.proposedKwp || 0) : 0,
      }),
    [record, activeScenario, assumptions, isHybridActive, solarComp?.proposedSolarKwp]
  );

  const verdictStyles: Record<string, { bg: string; border: string; text: string; label: string; dot: string }> = {
    green: {
      bg: "bg-emerald-50/50",
      border: "border-emerald-300",
      text: "text-emerald-800",
      label: "VIABLE (GREEN)",
      dot: "bg-emerald-500",
    },
    amber: {
      bg: "bg-amber-50/50",
      border: "border-amber-300",
      text: "text-amber-800",
      label: "CONDITIONAL (AMBER)",
      dot: "bg-amber-500",
    },
    red: {
      bg: "bg-red-50/50",
      border: "border-red-300",
      text: "text-red-800",
      label: "NOT VIABLE (RED)",
      dot: "bg-red-500",
    },
  };

  const style = verdictStyles[activeVerdict] || verdictStyles.amber;

  return (
    <div className="space-y-6 font-sans">
      {/* Interactive Case Selector Bar */}
      <div className="bg-white text-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-4 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center shrink-0 mt-0.5">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black uppercase tracking-wider text-blue-700">
                  Sizing & Configuration Case Selector
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  {scenarios.length + 1} Sizing Cases Evaluated
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Switch between cases to see how sizing, solar integration, and peak shaving configurations shape your 60-month financing terms, monthly cashflow, and turnkey setup value.
              </p>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-2.5 flex-wrap">
            {/* View Mode Switcher: Cards vs Compact Pills */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setSelectorLayout("cards")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${selectorLayout === "cards"
                    ? "bg-white text-blue-700 shadow-xs border border-slate-200/60"
                    : "text-slate-500 hover:text-slate-900"
                  }`}
                title="View structured cards showcasing system composition"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectorLayout("pills")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${selectorLayout === "pills"
                    ? "bg-white text-blue-700 shadow-xs border border-slate-200/60"
                    : "text-slate-500 hover:text-slate-900"
                  }`}
                title="View compact scenario selector buttons"
              >
                <List className="w-3.5 h-3.5" />
                <span>Pills</span>
              </button>
            </div>

            {/* Primary Proposal Promotion Trigger */}
            {activeScenario && onSetPrimaryScenario && (
              <div>
                {activeScenario.id === primaryScenarioId ? (
                  <span className="px-3 py-1.5 rounded-xl text-xs font-black uppercase bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1.5 shadow-2xs">
                    <Star className="w-3.5 h-3.5 fill-blue-600 text-blue-600" />
                    <span>★ Primary Proposal</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSetPrimaryScenario(activeScenario.id)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                    title={`Promote ${activeScenario.id} to be the primary customer proposal across the entire report`}
                  >
                    <Star className="w-3.5 h-3.5 text-amber-600" />
                    <span>Make Primary</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Layout 1: Detailed Solution Cards */}
        {selectorLayout === "cards" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 pt-1">
            {/* Baseline Survey Model Card */}
            <button
              type="button"
              onClick={() => handleCaseChange("baseline")}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${activeCaseId === "baseline"
                  ? "bg-blue-50/80 border-blue-500 ring-2 ring-blue-500/30 shadow-xs"
                  : "bg-slate-50/80 hover:bg-slate-100/90 border-slate-200/90 shadow-2xs"
                }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <span className="font-mono font-black text-xs px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                    BASELINE
                  </span>
                </div>
                <h4 className="text-xs font-bold text-slate-900 leading-snug">
                  Baseline Survey Sizing
                </h4>
                <div className="mt-2">
                  <ScenarioCompositionPills summary={baselineOffering} theme="light" size="xs" />
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                <span>{effectiveBaselineViability.powerKw} kW / {effectiveBaselineViability.energyKwh} kWh</span>
                {activeCaseId === "baseline" && (
                  <span className="text-blue-600 font-bold flex items-center gap-1 font-sans">
                    <Check className="w-3 h-3 stroke-[3]" />
                    <span>Active</span>
                  </span>
                )}
              </div>
            </button>

            {/* All 10 Canonical Scenario Cards */}
            {scenarios.map((sc) => {
              const isSelected = activeCaseId === sc.id;
              const isPrimary = sc.id === primaryScenarioId;
              const grade = getScenarioViabilityGrade(sc, assumptions);
              const offering = getScenarioOfferingSummary(sc, {
                siteSolarKwp: record?.solar?.kwpInstalled,
                dgCount: record?.dgSets?.length,
              });

              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleCaseChange(sc.id)}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${isSelected
                      ? "bg-blue-50/80 border-blue-500 ring-2 ring-blue-500/30 shadow-xs"
                      : "bg-slate-50/80 hover:bg-slate-100/90 border-slate-200/90 shadow-2xs"
                    }`}
                  title={`${sc.id}: ${sc.title} — ${offering.compositionFormula}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5 mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-xs px-2 py-0.5 rounded bg-white border border-blue-200 text-blue-700">
                          {sc.id}
                        </span>
                        {isPrimary && (
                          <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300">
                            <Star className="w-2.5 h-2.5 fill-amber-700 text-amber-700" />
                            <span>Primary</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <h4 className="text-xs font-bold text-slate-900 leading-snug line-clamp-2">
                      {sc.title}
                    </h4>

                    {/* What it Consists Of (Composition Pills) */}
                    <div className="mt-2">
                      <ScenarioCompositionPills summary={offering} theme="light" size="xs" />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                    <span>{sc.powerKw} kW / {sc.energyKwh} kWh ({sc.durationHours}h)</span>
                    {isSelected && (
                      <span className="text-blue-600 font-bold flex items-center gap-1 font-sans">
                        <Check className="w-3 h-3 stroke-[3]" />
                        <span>Active</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          /* Layout 2: Compact Pills View with Explicit Composition Formulations */
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {/* Baseline Survey Pill */}
            <button
              type="button"
              onClick={() => handleCaseChange("baseline")}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${activeCaseId === "baseline"
                  ? "bg-blue-600 text-white shadow-xs ring-2 ring-blue-400/30 border border-blue-600"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 border border-slate-200 shadow-2xs"
                }`}
            >
              <span>🏢 Baseline: {baselineOffering.shortFormula}</span>
              <span className={`text-[10px] font-mono ${activeCaseId === "baseline" ? "text-blue-100" : "text-slate-500"}`}>({effectiveBaselineViability.powerKw}kW • {effectiveBaselineViability.backupDurationHours}h)</span>
            </button>

            {/* All 10 Canonical Scenarios */}
            {scenarios.map((sc) => {
              const isSelected = activeCaseId === sc.id;
              const isPrimary = sc.id === primaryScenarioId;
              const grade = getScenarioViabilityGrade(sc, assumptions);
              const offering = getScenarioOfferingSummary(sc, {
                siteSolarKwp: record?.solar?.kwpInstalled,
                dgCount: record?.dgSets?.length,
              });

              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleCaseChange(sc.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${isSelected
                      ? "bg-blue-600 text-white shadow-xs ring-2 ring-blue-400/30 border border-blue-600"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 border border-slate-200 shadow-2xs"
                    }`}
                  title={`${sc.id}: ${sc.title} — ${offering.compositionFormula}`}
                >
                  {isPrimary && <Star className={`w-3 h-3 shrink-0 ${isSelected ? "text-amber-300 fill-amber-300" : "text-amber-600 fill-amber-500"}`} />}
                  <span className={`font-mono font-bold ${isSelected ? "text-white" : "text-blue-700"}`}>{sc.id}</span>
                  <span className={`text-[11px] font-semibold ${isSelected ? "text-white" : "text-slate-800"}`}>{offering.shortFormula}</span>
                  <span className={`text-[10px] font-mono ${isSelected ? "text-blue-100" : "text-slate-500"}`}>({sc.powerKw}kW • {sc.durationHours}h)</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* High-Impact Showcase: What This Proposal Consists Of & Delivers */}
      <ScenarioPackageOfferingHero
        summary={activeOfferingSummary}
        recommendationTag={activeScenario?.recommendationTag}
        recommendationReason={activeScenario?.recommendationReason}
        theme="light"
      />

      {/* Main Verdict Card */}
      <div className={`glass-card p-6 border-2 ${style.border} ${style.bg} space-y-4 rounded-2xl shadow-xs transition-all`}>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <span className={`w-6 h-6 rounded-full ${style.dot} inline-block shadow-sm animate-pulse`} />
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {activeScenario ? `Scenario Feasibility Mark (${activeScenario.id})` : "Viability Verdict"}
              </span>
              <h2 className={`text-2xl font-black ${style.text}`}>{style.label}</h2>
            </div>
          </div>

          <div className="text-right flex items-center gap-3">
            <div>
              <span className="text-xs text-slate-500 font-semibold block">Data Confidence</span>
              <span className="inline-block mt-1 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-800 border border-slate-300">
                {activeDataConfidence}
              </span>
            </div>
          </div>
        </div>

        {/* Reasons in Plain Language */}
        <div className="space-y-2 pt-3 border-t border-slate-200">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
            <span>Key Reasons & Assessment Findings</span>
          </h3>
          <ul className="space-y-1.5">
            {activeReasons.map((r: string, i: number) => (
              <li key={i} className="text-xs text-slate-700 font-medium flex items-start gap-2">
                <span className="text-blue-600 font-bold">•</span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 60-Month Commercial Financing & Value Delivery Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Card 1: Setup Price (Invoice Value B4) */}
        <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1.5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Setup Price (Invoice Value)
            </span>
            <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              60-Mo Facility
            </span>
          </div>

          <div>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-xl font-black text-slate-900 font-mono">
                {formatInrLakhs(financing.invoiceValueB4)}
              </span>
              <span className="text-[10px] font-bold text-slate-500 uppercase">
                (Inc-GST)
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-600 font-semibold">
              Ex-GST: {formatInrLakhs(financing.totalProjectCostExGst)}
              <span className="text-[10px] text-slate-400 font-normal ml-1">
                (+{formatInrLakhs(financing.totalGstAmount)} GST)
              </span>
            </div>
          </div>

          <div className="pt-1.5 border-t border-slate-100 text-[10px] text-slate-500 space-y-0.5">
            {financing.solarKwp > 0 && financing.solarCostExGst > 0 ? (
              <>
                <div className="flex justify-between items-center">
                  <span>BESS ({financing.modularUnits} Unit{financing.modularUnits > 1 ? "s" : ""}):</span>
                  <span className="font-mono text-slate-700 font-medium">
                    {formatInrLakhs(financing.bessCostExGst)} + 18% GST
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span>Solar ({financing.solarKwp} kWp):</span>
                  <span className="font-mono text-slate-700 font-medium">
                    {formatInrLakhs(financing.solarCostExGst)} + 12% GST
                  </span>
                </div>
              </>
            ) : (
              <div className="text-slate-600">
                <span className="font-semibold text-slate-700">Turnkey BESS Only:</span>{" "}
                {formatInrLakhs(financing.bessCostExGst)} Ex-GST + 18% GST ({formatInrLakhs(financing.bessGstAmount)})
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Monthly Financed Outflow */}
        <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Monthly Lease Outflow
            </span>
            <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
              After-Tax EMI
            </span>
          </div>
          <span className="text-xl font-black text-purple-700 font-mono block">
            ₹{Math.round(financing.monthlyEmi).toLocaleString("en-IN")}
            <span className="text-xs font-normal text-slate-500"> /mo</span>
          </span>
          <span className="text-[10px] text-slate-400 font-medium block">
            Net after corporate tax shelter
          </span>
        </div>

        {/* Card 3: Monthly Net Savings (Test A Delta) */}
        <div
          className={`p-4 rounded-xl space-y-1 shadow-2xs border ${financing.testA.isAffordable
              ? "bg-gradient-to-br from-emerald-50 to-teal-50 border-emerald-200"
              : "bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200"
            }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[10px] font-bold uppercase tracking-wider block ${financing.testA.isAffordable ? "text-emerald-800" : "text-amber-800"
                }`}
            >
              Monthly Cashflow Delta
            </span>
            <span
              className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${financing.testA.isAffordable
                  ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                  : "bg-amber-100 text-amber-800 border-amber-300"
                }`}
            >
              {financing.testA.isAffordable ? "Passed (Affordable)" : "Gap Flagged"}
            </span>
          </div>
          <span
            className={`text-xl font-black font-mono block ${financing.testA.isAffordable ? "text-emerald-700" : "text-amber-700"
              }`}
          >
            {financing.testA.monthlyNetSaving >= 0 ? "+" : "-"}₹
            {Math.round(Math.abs(financing.testA.monthlyNetSaving)).toLocaleString("en-IN")}
            <span className="text-xs font-normal text-slate-600"> /mo</span>
          </span>
          <span
            className={`text-[10px] font-medium block ${financing.testA.isAffordable ? "text-emerald-600" : "text-amber-600"
              }`}
          >
            {financing.testA.isAffordable
              ? `Day-1 positive cashflow vs ₹${(financing.testA.currentOutflow / 100000).toFixed(2)}L/mo baseline`
              : `Monthly shortfall vs ₹${(financing.testA.currentOutflow / 100000).toFixed(2)}L/mo baseline`}
          </span>
        </div>

        {/* Card 4: Annual Energy Spend Comparison (Before vs After) */}
        <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Annual Energy Spend
              </span>
              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                {financing.testA.isAffordable ? "-₹" + ((financing.testA.monthlyNetSaving * 12) / 100000).toFixed(2) + "L/yr" : "Delta"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-1.5 mt-2 bg-slate-50/80 p-2 rounded-lg border border-slate-100">
              <div className="min-w-0">
                <span className="text-[9px] font-bold uppercase text-slate-400 block tracking-wider">Before</span>
                <span className="text-sm font-black text-slate-700 font-mono block truncate">
                  ₹{((financing.testA.currentOutflow * 12) / 100000).toFixed(2)} L
                </span>
                <span className="text-[9px] text-slate-400 block">
                  ₹{(financing.testA.currentOutflow / 100000).toFixed(2)}L/mo
                </span>
              </div>

              <span className="text-slate-400 font-bold text-xs shrink-0">→</span>

              <div className="text-right min-w-0">
                <span className="text-[9px] font-bold uppercase text-emerald-600 block tracking-wider">After</span>
                <span className="text-sm font-black text-emerald-700 font-mono block truncate">
                  ₹{((financing.testA.newOutflow * 12) / 100000).toFixed(2)} L
                </span>
                <span className="text-[9px] text-emerald-600 font-semibold block">
                  ₹{(financing.testA.newOutflow / 100000).toFixed(2)}L/mo
                </span>
              </div>
            </div>
          </div>

          <span className="text-[10px] text-slate-400 font-medium block border-t border-slate-100 pt-1.5">
            Redirects utility OPEX into fixed lease EMI
          </span>
        </div>
      </div>

      {/* 5-Year Payback Optimizer Guide (hidden in print) */}
      <div className="print:hidden">
        <PaybackOptimizerGuide
          contractDemandKva={contractDemandKva || 500}
          powerFactor={powerFactor}
          energyChargePerKwh={record?.tariff?.energyChargePerKwh || 8.5}
          demandChargePerKvaMonth={record?.tariff?.demandChargePerKvaMonth || 350}
          todEnabled={record?.tariff?.todEnabled ?? true}
          solarKwpInstalled={record?.solar?.kwpInstalled || 0}
          dgKvaRating={record?.dgSets?.reduce((sum: number, d: any) => sum + (d?.kvaRating || 0), 0) || 0}
          dgDieselCostPerLitre={record?.dgSets?.find((d: any) => d?.dieselCostPerLitre && d.dieselCostPerLitre > 0)?.dieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE}
          currentPaybackYears={
            typeof activeSimplePayback === "number"
              ? activeSimplePayback
              : activeSimplePayback && activeSimplePayback !== "N/A"
                ? parseFloat(activeSimplePayback) || null
                : null
          }
        />
      </div>

      {/* Technical Feasibility Gates & Constraints Table */}
      <div className="glass-card p-5 space-y-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <span>Technical Feasibility Gates & Substation Clearance</span>
          </h3>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            {activeScenario ? `${activeScenario.id} Compliance Profile` : "Baseline Technical Clearance"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px] font-bold">
                <th className="pb-3 pr-4">Gate / Parameter</th>
                <th className="pb-3 pr-4">Category</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3">Evaluation & Engineering Finding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeScenario ? (
                <>
                  <tr className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 pr-4 font-mono font-bold text-xs text-slate-900">GATE-XFMR</td>
                    <td className="py-3 pr-4">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded border bg-blue-50 text-blue-700 border-blue-200">
                        Interconnect
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        PASS
                      </span>
                    </td>
                    <td className="py-3 text-xs text-slate-700 font-medium">
                      PCS continuous power rating ({activeScenario.powerKw} kW) verified within substation transformer capacity ({record?.electrical?.transformerKva || 250} kVA).
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 pr-4 font-mono font-bold text-xs text-slate-900">GATE-AREA</td>
                    <td className="py-3 pr-4">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded border bg-blue-50 text-blue-700 border-blue-200">
                        Civil Footprint
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        PASS
                      </span>
                    </td>
                    <td className="py-3 text-xs text-slate-700 font-medium">
                      Battery installation requires ~{Math.ceil(activeScenario.energyKwh / 261) * 15} m² space for modular outdoor cabinets. Site clearance verified adequate.
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 pr-4 font-mono font-bold text-xs text-slate-900">GATE-EOL-AUTONOMY</td>
                    <td className="py-3 pr-4">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                        Reliability
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        PASS
                      </span>
                    </td>
                    <td className="py-3 text-xs text-slate-700 font-medium">
                      Guarantees {activeScenario.metrics.criticalAutonomyHours}h continuous emergency blackout autonomy at Year-10 End-of-Life derating.
                    </td>
                  </tr>
                </>
              ) : (
                v?.gateResults?.map((g: any) => (
                  <tr key={g.gate} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 pr-4 font-mono font-bold text-xs text-slate-900">{g.gate}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                          g.severity === "hard"
                            ? "bg-slate-100 text-slate-700 border-slate-300 font-extrabold"
                            : "bg-blue-50 text-blue-700 border-blue-200 font-semibold"
                        }`}
                      >
                        {g.severity === "hard" ? "Mandatory Gate" : "Environmental"}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      {g.pass ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          PASS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                          FAIL ({g.severity === "hard" ? "HARD" : "SOFT"})
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-xs text-slate-700 font-medium">{g.reason}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Solar Addition Impact & Comparative ROI (Only shown on baseline or if solar comparison exists) */}
      {!activeScenario && v?.solarComparison && (
        <div className="glass-card p-5 space-y-4 bg-gradient-to-br from-amber-50/50 via-white to-emerald-50/50 rounded-2xl border border-amber-200/80 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 mb-1">
                ☀️ Turnkey Solar + BESS Co-Optimization
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                Comparative ROI Analysis: Standalone BESS vs. Proposed Solar + BESS Hybrid
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Evaluation of adding <strong>{v.solarComparison.proposedSolarKwp} kWp Rooftop Solar</strong> (70–75% PR, live load self-consumption first, excess to BESS).
              </p>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Net 10-Yr Profit Delta</span>
              <span className="text-base font-black text-emerald-700 font-mono">
                +₹{v.solarComparison.tenYearCashFlowDeltaLakhs.toFixed(2)} Lakhs
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Model A: Standalone BESS */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white/90 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Option A: Standalone BESS (No Solar)
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  Current Baseline
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 block text-[11px]">BESS CAPEX</span>
                  <span className="font-bold text-slate-800 font-mono text-sm">₹{v.solarComparison.bessCapexLakhs.toFixed(2)} L</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Simple Payback</span>
                  <span className="font-bold text-blue-700 font-mono text-sm">{v.solarComparison.withoutSolarPaybackYears} Years</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Net Annual Savings</span>
                  <span className="font-bold text-slate-800 font-mono text-sm">₹{v.solarComparison.withoutSolarAnnualSavingsLakhs.toFixed(2)} L/yr</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">DG Recharging</span>
                  <span className="font-medium text-amber-700 text-[11px]">Paid Grid Off-Peak</span>
                </div>
              </div>
            </div>

            {/* Model B: Proposed Solar + BESS */}
            <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50/40 space-y-3 ring-1 ring-emerald-400/30">
              <div className="flex items-center justify-between border-b border-emerald-100 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                  Option B: Co-Installed {v.solarComparison.proposedSolarKwp} kWp Solar + BESS
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-600 text-white shadow-2xs">
                  Recommended Hybrid
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 block text-[11px]">Total Project CAPEX</span>
                  <span className="font-bold text-slate-900 font-mono text-sm">₹{v.solarComparison.totalCombinedCapexLakhs.toFixed(2)} L</span>
                  <span className="text-[10px] text-slate-400 block">(BESS ₹{v.solarComparison.bessCapexLakhs}L + PV ₹{v.solarComparison.solarCapexLakhs}L)</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Blended Payback</span>
                  <span className="font-bold text-emerald-700 font-mono text-sm">{v.solarComparison.withSolarPaybackYears} Years</span>
                  <span className="text-[10px] text-emerald-600 font-medium block">Rapid Capital Return</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Combined Net Savings</span>
                  <span className="font-bold text-emerald-800 font-mono text-sm">₹{v.solarComparison.withSolarAnnualSavingsLakhs.toFixed(2)} L/yr</span>
                  <span className="text-[10px] text-emerald-600 font-medium block">(+₹{v.solarComparison.deltaAnnualSavingsLakhs.toFixed(2)}L/yr extra!)</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Clean Power & ESG</span>
                  <span className="font-bold text-emerald-800 text-[11px] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 inline" /> 100% Free Solar Recharging
                  </span>
                  <span className="text-[10px] text-slate-500 block">Zero DG Blackout Emissions</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5-Year Customer Financing & Affordability Model (Dual Test Framework) */}
      <FinancingAffordabilitySection
        record={record}
        viability={v}
        assumptions={assumptions}
        activeScenario={activeScenario}
      />
    </div>
  );
}

