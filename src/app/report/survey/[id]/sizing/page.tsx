"use client";

import React, { useState, useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useSurveys } from "@/lib/survey-context";
import {
  calculateValueStreams,
  calculateBackupAutonomyMetrics,
  calculateOutcomePackages,
  calculate15YearDcf,
} from "@/lib/engine";
import { DEFAULT_ASSUMPTIONS, DEFAULT_DIESEL_COST_PER_LITRE } from "@/lib/assumptions";
import { resolveCriticalLoadKw, calculateBessCapex, useReportData } from "@/lib/shared";
import type { SizingOption, CustomerPreferences, RecommendationPackage } from "@/lib/types";
import {
  formatKw,
  formatKwVal,
  formatKwh,
  formatKwhVal,
  formatHours,
  formatHoursLong,
  formatInrLakhs,
  scalePower,
  scaleEnergy,
} from "@/lib/formatters";
import {
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Zap,
  ShieldCheck,
  Sliders,
  TrendingUp,
  Sun,
  Shield,
  Sparkles,
  Info,
  Check,
  Building2,
  ArrowRight,
  Clock,
} from "lucide-react";
import { PaybackOptimizerGuide } from "@/components/admin/PaybackOptimizerGuide";

const SHOW_SIZING = false;

export default function SizingPage() {
  const pathname = usePathname();
  const router = useRouter();
  const surveyId = pathname.split("/")[3] || "srv-001";
  const { updateSurveyData } = useSurveys();

  // Sizing page is hidden - redirect to main report overview sizing tab
  useEffect(() => {
    if (!SHOW_SIZING) {
      router.replace(`/report/survey/${surveyId}?tab=sizing`);
    }
  }, [router, surveyId]);

  const {
    loading,
    targetRecord: record,
    finalActiveAssumptions: activeAssumptions,
    sizingOptions: baseOptions,
  } = useReportData(surveyId);

  if (!SHOW_SIZING) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-sm mt-6">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-4 text-slate-400">
          <Zap className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 mb-1">Sizing Options Integrated in Report</h2>
        <p className="text-xs text-slate-500 max-w-md mb-6">
          The BESS Sizing Architecture & Options are directly integrated into the main survey report. Redirecting to report overview...
        </p>
        <Link
          href={`/report/survey/${surveyId}?tab=sizing`}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
        >
          View Sizing Options in Report →
        </Link>
      </div>
    );
  }

  // Read preferences from survey data (read-only - no live editing)
  const preferences: CustomerPreferences = useMemo(() => {
    const backupHours = record?.backupReq?.requiredBackupHours || 3.0;
    const hasSolar = record?.solar?.kwpInstalled > 0;
    
    return {
      primaryObjective: "multi_benefit",
      backupDurationHours: backupHours,
      targetGridReductionPct: 50,
      solarStatus: hasSolar ? "existing" : "planned",
      dgStrategy: "reduce_fuel",
      investmentPreference: "balance_roi",
    };
  }, [record?.backupReq?.requiredBackupHours, record?.solar?.kwpInstalled]);

  // 1. Calculate Outcome-Based Packages (Essential, Optimised, Energy Independence)
  const outcomePackages: RecommendationPackage[] = useMemo(() => {
    if (!record) return [];
    try {
      return calculateOutcomePackages(
        {
          survey: record.survey || {},
          electrical: record.electrical || {},
          dgSets: record.dgSets || [],
          solar: record.solar || ({} as any),
          outage: record.outage || ({} as any),
          loads: record.loads || [],
          readings: record.readings || [],
          bills: record.bills || [],
          tariff: record.tariff || ({} as any),
          criticalLoads: record.criticalLoads || [],
          backupReq: record.backupReq || ({} as any),
          objectives: record.objectives || [],
          feasibility: record.feasibility || ({} as any),
          assumptions: activeAssumptions,
        },
        preferences
      );
    } catch (e) {
      console.error("Error calculating outcome packages:", e);
      return [];
    }
  }, [record, preferences, activeAssumptions]);

  // 2. Base Sizing Options (Synchronized via useReportData SSOT + Enriched with Packages)
  const options: SizingOption[] = useMemo(() => {
    if (!baseOptions || baseOptions.length === 0) return [];
    return baseOptions.map((s: SizingOption) => {
      const matchingPkg = outcomePackages.find(
        (p) => p.optionType === s.optionType || p.tier === s.tier
      );
      return {
        ...s,
        tier: matchingPkg?.tier || (s.optionType === "minimum" ? "essential" : s.optionType === "recommended" ? "optimised" : "independence"),
        packageDetails: matchingPkg,
      };
    });
  }, [baseOptions, outcomePackages]);

  const institutionName = record?.survey?.institutionName || "College / University Site";

  const critKw = resolveCriticalLoadKw(record, 0);
  const targetHours = record?.backupReq?.requiredBackupHours || 3;

  const recOpt = options.find((o: SizingOption) => o.optionType === "recommended") || options[1] || options[0];
  const recActivePower = recOpt?.powerKw ?? 0;
  const recActiveEnergy = recOpt?.energyKwh ?? 0;

  const recTargetHours = recOpt?.autonomyMetrics?.targetDurationHours || (activeAssumptions?.sizingStrategy === "critical_load" ? 4.0 : targetHours);
  const recAutonomySummary = calculateBackupAutonomyMetrics(
    recActiveEnergy,
    recOpt?.breakdown?.backupKwh || recActiveEnergy,
    critKw,
    recTargetHours,
    activeAssumptions,
    recActivePower
  );

  if (loading && (!record || !record.survey?.institutionName)) {
    return (
      <div className="space-y-6 font-sans">
        <div className="bg-white rounded-2xl border border-slate-200 p-12 shadow-sm text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-brand-brightblue mb-3" />
          <p className="text-xs font-semibold text-slate-600">Loading BESS sizing options and outcome packages...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {/* Simplified Header - Report Assumptions (Read-Only) */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-6 rounded-2xl shadow-md">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider bg-blue-500/20 text-blue-200 rounded-full border border-blue-400/30">
              BESS Sizing Analysis
            </span>
            <span className="text-xs text-slate-300">| Decoupled PCS & Storage Sizing</span>
          </div>
          <h2 className="text-xl font-black text-white tracking-tight">
            Tailored BESS Packages for {institutionName}
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Three outcome-based packages balancing critical reliability, peak-demand bill reduction, and renewable microgrid autonomy.
          </p>
        </div>
      </div>

      {/* Report Assumptions Summary (Read-Only) */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
        <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
          <Info className="w-4 h-4 text-blue-600" />
          Report Assumptions (Fixed at Survey Completion)
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="bg-white p-2.5 rounded-lg border border-slate-200">
            <span className="text-slate-500 font-medium block mb-1">Critical Load:</span>
            <span className="font-bold text-slate-900 text-base">{Math.round(critKw)} kW</span>
          </div>
          <div className="bg-white p-2.5 rounded-lg border border-slate-200">
            <span className="text-slate-500 font-medium block mb-1">Required Backup:</span>
            <span className="font-bold text-slate-900 text-base">{targetHours} hours</span>
          </div>
          <div className="bg-white p-2.5 rounded-lg border border-slate-200">
            <span className="text-slate-500 font-medium block mb-1">Solar Installed:</span>
            <span className="font-bold text-slate-900 text-base">{record?.solar?.kwpInstalled || 0} kWp</span>
          </div>
          <div className="bg-white p-2.5 rounded-lg border border-slate-200">
            <span className="text-slate-500 font-medium block mb-1">DG Capacity:</span>
            <span className="font-bold text-slate-900 text-base">
              {record?.dgSets?.reduce((sum: number, d: any) => sum + (d?.kvaRating || 0), 0) || 0} kVA
            </span>
          </div>
        </div>
        <p className="text-[11px] text-slate-600 mt-3 flex items-start gap-2">
          <span>💡</span>
          <span>
            <strong>To modify assumptions:</strong> Return to Survey → Backup Requirements, 
            update values, then regenerate this report. Live editing is disabled in reports to maintain audit trail integrity.
          </span>
        </p>
      </div>

      {/* Plain Language Stakeholder Guide */}
      <div className="bg-emerald-50/70 border border-emerald-200/90 rounded-2xl p-4 text-xs text-slate-700 space-y-2">
        <div className="flex items-center gap-2 font-extrabold text-emerald-950 text-xs uppercase tracking-wide">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Understanding Decoupled PCS & Battery Sizing (Engineering Standard)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-600 pt-1">
          <div>
            <strong className="text-slate-900 block mb-0.5">⚡ PCS Inverter Power (kW / kVA) — Instantaneous Rate:</strong>
            Sized to match the peak demand spike you want to shave from your electricity bill, or the surge current required to start campus water pumps and chiller motors during blackouts. A larger battery pack does not require a larger inverter.
          </div>
          <div>
            <strong className="text-slate-900 block mb-0.5">🔋 Battery Pack Capacity (kWh) — Energy Over Time:</strong>
            Sized to deliver continuous kilowatt-hours through multi-hour outages, evening TOU tariff discharge, or storing daytime solar generation for night-time campus self-consumption.
          </div>
        </div>
      </div>

      {/* 5-Year Payback Optimizer Guide */}
      <PaybackOptimizerGuide
        contractDemandKva={record?.electrical?.contractDemandKva || 500}
        powerFactor={record?.electrical?.powerFactor || 0.95}
        energyChargePerKwh={record?.tariff?.energyChargePerKwh || 8.5}
        demandChargePerKvaMonth={record?.tariff?.demandChargePerKvaMonth || 350}
        todEnabled={record?.tariff?.todEnabled ?? true}
        solarKwpInstalled={record?.solar?.kwpInstalled || 0}
        dgKvaRating={record?.dgSets?.reduce((sum: number, d: any) => sum + (d?.kvaRating || 0), 0) || 0}
        dgDieselCostPerLitre={record?.dgSets?.find((d: any) => d?.dieselCostPerLitre && d.dieselCostPerLitre > 0)?.dieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE}
        currentPaybackYears={record?.viability?.simplePaybackYears}
      />

      {/* 3 Outcome-Based Package Cards - Simplified Table View */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-blue-600" />
          Three Sizing Options
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {options.map((opt: SizingOption, idx: number) => {
            const pkg = opt.packageDetails || outcomePackages[idx] || ({} as RecommendationPackage);
            const tier = opt.tier || (idx === 0 ? "essential" : idx === 1 ? "optimised" : "independence");

            const isEssential = tier === "essential";
            const isOptimised = tier === "optimised";
            const isIndependence = tier === "independence";

            const activePower = opt.powerKw;
            const activeEnergy = opt.energyKwh;

            const optValueStreams = calculateValueStreams(
              record.dgSets || [],
              record.readings || [],
              record.bills || [],
              record.tariff || ({} as any),
              record.solar || ({} as any),
              record.loads || [],
              record.objectives || [],
              activeEnergy,
              activeAssumptions,
              record.electrical,
              activePower,
              record.criticalLoads || [],
              record.outage || ({} as any)
            );

            const optSavings = isEssential
              ? (optValueStreams.backupSavings > 0 ? optValueStreams.backupSavings : optValueStreams.totalNetSavings)
              : optValueStreams.totalNetSavings;

            const optCapexResult = calculateBessCapex({
              powerKw: activePower,
              energyKwh: activeEnergy,
              assumptions: activeAssumptions,
            });
            const capexEx = optCapexResult.totalCapexEx;
            const capexInc = optCapexResult.totalCapexIncGst;
            const dcfResult = calculate15YearDcf(capexEx, capexInc, optSavings, activeAssumptions);

            return (
              <div
                key={opt.id}
                className={`p-5 rounded-xl border-2 ${
                  isOptimised
                    ? "border-indigo-400 bg-gradient-to-br from-indigo-50 to-white"
                    : isEssential
                    ? "border-slate-300 bg-white"
                    : "border-emerald-400 bg-gradient-to-br from-emerald-50 to-white"
                } shadow-sm`}
              >
                {/* Package Header */}
                <div className="text-center mb-4">
                  {isEssential && (
                    <span className="inline-block bg-slate-600 text-white text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-2">
                      Package A: Essential
                    </span>
                  )}
                  {isOptimised && (
                    <span className="inline-block bg-indigo-600 text-white text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-2">
                      ★ Package B: Optimised
                    </span>
                  )}
                  {isIndependence && (
                    <span className="inline-block bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-2">
                      🌱 Package C: Independence
                    </span>
                  )}
                  <h3 className="text-base font-bold text-slate-900 mt-2">
                    {pkg.title || `${tier} Package`}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    {pkg.subtitle || (isEssential ? "Critical Backup" : isOptimised ? "Maximum ROI" : "High Autonomy")}
                  </p>
                </div>

                {/* Key Metrics */}
                <div className="space-y-3 py-3 border-y border-slate-200">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-slate-600 uppercase font-semibold">PCS Inverter Power</span>
                    <span className="text-xl font-black text-blue-700 font-mono">
                      {activePower} <span className="text-sm text-slate-500">kW</span>
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-slate-600 uppercase font-semibold">Battery Pack Energy</span>
                    <span className="text-xl font-black text-amber-600 font-mono">
                      {activeEnergy} <span className="text-sm text-slate-500">kWh</span>
                    </span>
                  </div>
                </div>

                {/* Financials */}
                <div className="space-y-2 mt-4">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-600">Estimated CAPEX:</span>
                    <span className="font-bold text-slate-900">₹{(capexEx / 100000).toFixed(2)} L</span>
                  </div>
                  <div className="flex justify-between items-center bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                    <span className="text-xs text-emerald-900 font-semibold">Annual Savings:</span>
                    <span className="text-sm font-black text-emerald-700">{formatInrLakhs(optSavings)}/yr</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-600">DCF Payback:</span>
                    <span className={`font-bold ${dcfResult.dcfPaybackYears <= 5.0 ? "text-emerald-700" : "text-indigo-700"}`}>
                      {dcfResult.dcfPaybackYears} Years
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
