"use client";

import React, { useState, useMemo } from "react";
import {
  calculateCustomerFinancing,
  DEFAULT_FINANCING_INTEREST_RATE,
  DEFAULT_FINANCING_TERM_MONTHS,
  DEFAULT_FINANCING_DOWN_PAYMENT_PCT,
  DEFAULT_FINANCING_BESS_BENCHMARK,
  DEFAULT_FINANCING_SOLAR_BENCHMARK_PER_W,
  DEFAULT_FINANCING_DIESEL_PRICE,
  DEFAULT_FINANCING_OM_PERCENT,
  DEFAULT_CORPORATE_TAX_RATE,
  DEFAULT_BESS_GST_RATE,
  DEFAULT_BATTERY_COST_PER_KWH,
  BASE_TEMPLATE_KW,
  BASE_TEMPLATE_KWH,
  BASE_TEMPLATE_COST_EX_GST,
  type CustomerFinancingResult,
} from "@/lib/shared/bess-financing";
import { resolveDgFleetMetrics, resolveSanctionedLoadKw } from "@/lib/shared";
import { formatInrLakhs } from "@/lib/formatters";
import {
  Banknote,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ShieldCheck,
  TrendingUp,
  Percent,
  Calendar,
  Layers,
  ChevronDown,
  ChevronUp,
  Info,
  Sliders,
  Sparkles,
} from "lucide-react";
import { LeaseCostCalculator } from "./LeaseCostCalculator";

interface FinancingAffordabilitySectionProps {
  record: any;
  viability?: any;
  assumptions?: any;
  activeScenario?: any;
}

export function FinancingAffordabilitySection({
  record,
  viability,
  assumptions,
  activeScenario,
}: FinancingAffordabilitySectionProps) {
  // 1. Resolve Baseline Energy Outflows from Survey Data
  const bills = record?.bills || [];
  const avgMonthlyElecBill = useMemo(() => {
    if (bills.length > 0) {
      const sum = bills.reduce((acc: number, b: any) => acc + (Number(b.billAmount) || 0), 0);
      return Math.round(sum / bills.length);
    }
    // Fallback: estimate from sanctioned load (e.g. 120 kW * 250 hrs * 9 Rs/kWh + demand)
    const kw = resolveSanctionedLoadKw(record) || record?.electrical?.sanctionedLoadKw || 100;
    return Math.round(kw * 250 * 9);
  }, [bills, record]);

  const dgSets = record?.dgSets || [];
  const avgMonthlyDieselSpend = useMemo(() => {
    if (dgSets.length > 0) {
      const fleet = resolveDgFleetMetrics(dgSets);
      if (fleet.totalDailyGrossSpend > 0) {
        return Math.round(fleet.totalDailyGrossSpend * 30);
      }
    }
    const backupSav = viability?.valueStreams?.annualGrossDieselSpendSaved || viability?.valueStreams?.backupSavings;
    if (backupSav && backupSav > 0) {
      return Math.round(backupSav / 12);
    }
    return 0;
  }, [dgSets, viability]);

  // 1. Template quick-selection override (when no survey scenario is active)
  const [templateUnitsOverride, setTemplateUnitsOverride] = useState<number | null>(null);

  // 2. Resolve Sizing from BESStimate Engine (reactive to active scenario, viability, or template override)
  const bessKwh = useMemo(() => {
    if (templateUnitsOverride) return templateUnitsOverride * BASE_TEMPLATE_KWH;
    if (activeScenario) {
      const scenarioKwh =
        Number(activeScenario.energyKwh) ||
        Number(activeScenario.sizing?.batteryCapacityKwh) ||
        Number(activeScenario.batteryCapacityKwh);
      if (scenarioKwh > 0) return scenarioKwh;
    }
    const viabilityKwh = Number(viability?.energyKwh) || Number(viability?.recommendedOption?.energyKwh);
    if (viabilityKwh > 0) return viabilityKwh;

    const sizingOptions = Array.isArray(record?.sizing)
      ? record.sizing
      : record?.sizing?.options || [];
    if (sizingOptions.length > 0) {
      const opt =
        sizingOptions.find((s: any) => s.optionType === "recommended" || s.configType === "recommended") ||
        sizingOptions[1] ||
        sizingOptions[0];
      const optKwh = Number(opt?.energyKwh || opt?.bessEnergyKwh);
      if (optKwh > 0) return optKwh;
    }
    return 0; // Removed 480 arbitrary fallback!
  }, [templateUnitsOverride, activeScenario, viability, record?.sizing]);

  const bessPowerKw = useMemo(() => {
    if (templateUnitsOverride) return templateUnitsOverride * BASE_TEMPLATE_KW;
    if (activeScenario) {
      const scenarioKw =
        Number(activeScenario.powerKw) ||
        Number(activeScenario.sizing?.inverterRatingKw) ||
        Number(activeScenario.inverterRatingKw);
      if (scenarioKw > 0) return scenarioKw;
    }
    const viabilityKw = Number(viability?.powerKw) || Number(viability?.recommendedOption?.powerKw);
    if (viabilityKw > 0) return viabilityKw;

    const sizingOptions = Array.isArray(record?.sizing)
      ? record.sizing
      : record?.sizing?.options || [];
    if (sizingOptions.length > 0) {
      const opt =
        sizingOptions.find((s: any) => s.optionType === "recommended" || s.configType === "recommended") ||
        sizingOptions[1] ||
        sizingOptions[0];
      const optKw = Number(opt?.powerKw || opt?.bessPowerKw);
      if (optKw > 0) return optKw;
    }
    return 0; // Removed 200 arbitrary fallback!
  }, [templateUnitsOverride, activeScenario, viability, record?.sizing]);

  const solarKwp = useMemo(() => {
    const proposedSolar =
      Number(record?.solar?.proposedKwp) ||
      Number(record?.solar?.totalKwp) ||
      Number(viability?.solarComparison?.proposedSolarKwp) ||
      0;

    if (activeScenario) {
      // Check if the scenario includes solar ('S' application or active solar shift)
      const apps = activeScenario.applications || [];
      const hasSolarApp =
        apps.includes("S") ||
        apps.includes("SR") ||
        Boolean(activeScenario.metrics?.solarShiftKwhPerDay && activeScenario.metrics.solarShiftKwhPerDay > 0);

      return hasSolarApp ? proposedSolar : 0;
    }

    return proposedSolar;
  }, [activeScenario, record?.solar?.proposedKwp, viability?.solarComparison]);

  // 3. Interactive State Controls
  const [interestRatePct, setInterestRatePct] = useState<number>(
    Number((DEFAULT_FINANCING_INTEREST_RATE * 100).toFixed(2))
  );
  const [corporateTaxRatePct, setCorporateTaxRatePct] = useState<number>(
    Number((DEFAULT_CORPORATE_TAX_RATE * 100).toFixed(2))
  );
  const [customB4Override, setCustomB4Override] = useState<string>("");
  const [termMonths, setTermMonths] = useState<number>(DEFAULT_FINANCING_TERM_MONTHS);
  const [downPaymentPct, setDownPaymentPct] = useState<number>(DEFAULT_FINANCING_DOWN_PAYMENT_PCT);
  const [bessBenchmark, setBessBenchmark] = useState<number>(
    Number(assumptions?.installedCostPerKwh) || DEFAULT_BATTERY_COST_PER_KWH
  );
  const [solarBenchmark, setSolarBenchmark] = useState<number>(DEFAULT_FINANCING_SOLAR_BENCHMARK_PER_W);

  const [showSensitivityControls, setShowSensitivityControls] = useState<boolean>(false);
  const [showFullSchedule, setShowFullSchedule] = useState<boolean>(true);

  const hasSizingSelected = Boolean(
    (bessKwh > 0 && bessPowerKw > 0) ||
    (customB4Override && Number(customB4Override) > 0)
  );

  const modularUnits = Math.max(
    1,
    Math.round(bessKwh / BASE_TEMPLATE_KWH) || Math.round(bessPowerKw / BASE_TEMPLATE_KW) || 1
  );

  // 4. Evaluate Full 5-Year Lease Model (Zero BESS O&M and Zero Residual Burdens)
  const financing: CustomerFinancingResult = useMemo(() => {
    const parsedB4 = customB4Override ? Number(customB4Override) : null;
    return calculateCustomerFinancing({
      bessKwh,
      solarKwp,
      bessPowerKw,
      currentMonthlyElectricityBill: avgMonthlyElecBill,
      currentMonthlyDieselSpend: avgMonthlyDieselSpend,
      residualMonthlyElectricityBill: 0,
      residualMonthlyDieselSpend: 0,
      monthlyOmCostOverride: 0,
      annualInterestRate: interestRatePct / 100,
      corporateTaxRate: corporateTaxRatePct / 100,
      setupPriceB4Override: parsedB4 && parsedB4 > 0 ? parsedB4 : null,
      loanTermMonths: termMonths,
      downPaymentPercent: downPaymentPct,
      bessCostPerKwhOverride: bessBenchmark,
      solarCostPerWOverride: solarBenchmark,
    });
  }, [
    bessKwh,
    solarKwp,
    bessPowerKw,
    avgMonthlyElecBill,
    avgMonthlyDieselSpend,
    interestRatePct,
    corporateTaxRatePct,
    customB4Override,
    termMonths,
    downPaymentPct,
    bessBenchmark,
    solarBenchmark,
  ]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6 font-sans">
      {/* Title & Benchmarks */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
              <Banknote className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              5-Year Customer Financing & Affordability Model
            </h3>
            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
              Dual-Test Framework
            </span>
            {activeScenario ? (
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                Modeled for {activeScenario.id}: {bessPowerKw} kW / {bessKwh} kWh BESS ({modularUnits} × 125kW/261kWh){solarKwp > 0 ? ` + ${solarKwp} kWp Solar` : " (BESS Only)"}
              </span>
            ) : hasSizingSelected ? (
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                Baseline Sizing: {bessPowerKw} kW / {bessKwh} kWh BESS ({modularUnits} × 125kW/261kWh){solarKwp > 0 ? ` + ${solarKwp} kWp Solar` : ""}
              </span>
            ) : (
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                ⚠️ No Sizing Selected
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {activeScenario
              ? `Evaluating 60-month loan financing for ${activeScenario.id} (${activeScenario.title}) at ${activeScenario.powerKw} kW / ${bessKwh} kWh.`
              : "Independent financing model evaluating 60-month loan amortization, monthly cash outflow (Test A), and 5-year investment recovery (Test B)."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowSensitivityControls((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer self-start md:self-auto"
        >
          <Sliders className="w-3.5 h-3.5 text-blue-600" />
          <span>{showSensitivityControls ? "Hide Parameters" : "Adjust Financing Parameters"}</span>
          {showSensitivityControls ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Sensitivity & Terms Parameter Panel (Collapsible) */}
      {showSensitivityControls && (
        <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200 space-y-4 text-xs animate-in fade-in duration-150">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              Interactive Financing & Tariff Inputs
            </span>
            <span className="text-[11px] text-slate-500">Changes reflect instantly across both tests</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Corporate Tax Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                value={corporateTaxRatePct}
                onChange={(e) => setCorporateTaxRatePct(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-xs font-semibold"
              />
              <span className="text-[10px] text-slate-400">Default: 25.16% Corporate Tax</span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Setup Price Override (₹)
              </label>
              <input
                type="text"
                placeholder="Auto-calculated"
                value={customB4Override}
                onChange={(e) => setCustomB4Override(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-xs font-semibold"
              />
              <span className="text-[10px] text-slate-400">Custom turnkey capital outlay (₹)</span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Financing Tenure (Months)
              </label>
              <select
                value={termMonths}
                onChange={(e) => setTermMonths(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-xs font-semibold"
              >
                <option value={36}>36 Months (3 Years)</option>
                <option value={48}>48 Months (4 Years)</option>
                <option value={60}>60 Months (5 Years / 20 Quarters)</option>
                <option value={84}>84 Months (7 Years)</option>
              </select>
              <span className="text-[10px] text-slate-400">Standard: 60 Months (5 Years)</span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Down Payment (%)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                max="50"
                value={downPaymentPct}
                onChange={(e) => setDownPaymentPct(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-xs font-semibold"
              />
              <span className="text-[10px] text-slate-400">Standard: 10% Initial Deposit</span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                BESS Benchmark (₹/kWh)
              </label>
              <input
                type="number"
                step="500"
                value={bessBenchmark}
                onChange={(e) => setBessBenchmark(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-xs font-semibold"
              />
              <span className="text-[10px] text-slate-400">Pre-GST Storage Benchmark (+18% GST added)</span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Solar Benchmark (₹/W)
              </label>
              <input
                type="number"
                step="0.5"
                value={solarBenchmark}
                onChange={(e) => setSolarBenchmark(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-xs font-semibold"
              />
              <span className="text-[10px] text-slate-400">Pre-GST Solar Benchmark (+12% GST added)</span>
            </div>

            <div className="flex items-end col-span-2">
              <button
                type="button"
                onClick={() => {
                  setInterestRatePct(Number((DEFAULT_FINANCING_INTEREST_RATE * 100).toFixed(2)));
                  setCorporateTaxRatePct(Number((DEFAULT_CORPORATE_TAX_RATE * 100).toFixed(2)));
                  setCustomB4Override("");
                  setTermMonths(DEFAULT_FINANCING_TERM_MONTHS);
                  setDownPaymentPct(DEFAULT_FINANCING_DOWN_PAYMENT_PCT);
                  setBessBenchmark(DEFAULT_FINANCING_BESS_BENCHMARK);
                  setSolarBenchmark(DEFAULT_FINANCING_SOLAR_BENCHMARK_PER_W);
                }}
                className="w-full px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg text-xs transition-colors cursor-pointer"
              >
                Reset Defaults
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standard Modular Packaging & Template Caution Banner */}
      <div className="p-3.5 bg-amber-50/90 border border-amber-200 rounded-xl flex items-start gap-3 text-xs text-amber-950">
        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-extrabold uppercase tracking-wide text-[11px] text-amber-900">
              Commercial Packaging Notice: Standard Modular Template Units
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-200/80 text-amber-950 border border-amber-300">
              {modularUnits} × 125kW/261kWh Template Unit{modularUnits > 1 ? "s" : ""} (@ ₹38.50L/unit)
            </span>
          </div>
          <p className="text-[11px] text-amber-800 leading-relaxed">
            Standard BESS is supplied strictly in complete modular units of <strong>125 kW / 261 kWh @ ₹38,50,000 (pre-GST)</strong> plus <strong>₹13,50,000 Fixed EMS</strong>. Figures shown are modular template benchmarks. A verified 12-month interval load survey is required for a binding commercial lease agreement.
          </p>
        </div>
      </div>

      {!hasSizingSelected ? (
        <div className="p-8 bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h4 className="text-base font-extrabold text-slate-900">No BESS Sizing Package Selected</h4>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Please select a sizing package from the <strong>Sizing tab</strong>, or pick a standard modular template preset below to run 5-year lease &amp; affordability calculations:
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setTemplateUnitsOverride(1)}
              className="px-4 py-2 bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-500 rounded-xl text-xs font-bold text-slate-800 hover:text-blue-700 shadow-2xs transition-all cursor-pointer"
            >
              1 Unit: 125 kW / 261 kWh (₹38.50L Ex-GST)
            </button>
            <button
              type="button"
              onClick={() => setTemplateUnitsOverride(2)}
              className="px-4 py-2 bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-500 rounded-xl text-xs font-bold text-slate-800 hover:text-blue-700 shadow-2xs transition-all cursor-pointer"
            >
              2 Units: 250 kW / 522 kWh (₹77.00L Ex-GST)
            </button>
            <button
              type="button"
              onClick={() => setTemplateUnitsOverride(4)}
              className="px-4 py-2 bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-500 rounded-xl text-xs font-bold text-slate-800 hover:text-blue-700 shadow-2xs transition-all cursor-pointer"
            >
              4 Units: 500 kW / 1,044 kWh (₹1.54 Cr Ex-GST)
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Engineering Safeguard Banner */}
          {financing.hasSafeguardAlert ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-red-900">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-red-800">
                  Engineering Safeguard Triggered — No Artificial Savings Forced
                </h4>
                <p className="text-xs text-red-700 leading-relaxed font-medium">
                  {financing.safeguardMessage}
                </p>
              </div>
            </div>
          ) : (
        <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between text-emerald-900">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <p className="text-xs font-semibold text-emerald-800">
              Engineering Safeguard Passed: Proposed configuration demonstrates positive monthly
              cash savings during the loan term and full 5-year investment recovery.
            </p>
          </div>
          <span className="text-[11px] font-extrabold font-mono px-2.5 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">
            DUAL-TEST PASS
          </span>
        </div>
      )}

      {/* Dual Test Cards (Test A & Test B) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* TEST A CARD: Monthly Affordability */}
        <div
          className={`p-5 rounded-2xl border transition-all ${financing.testA.isAffordable
            ? "bg-gradient-to-br from-emerald-50/40 via-white to-emerald-50/20 border-emerald-200"
            : "bg-red-50/40 border-red-200"
            }`}
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Test A — Cash Flow Affordability
              </span>
              <h4 className="text-sm font-bold text-slate-900">Monthly Cash Outflow</h4>
            </div>
            <span
              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${financing.testA.isAffordable
                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                : "bg-red-100 text-red-800 border border-red-300"
                }`}
            >
              {financing.testA.isAffordable ? "Affordable (Pass)" : "Shortfall (Fail)"}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Current Outflow
              </span>
              <span className="text-base font-extrabold text-slate-900 font-mono">
                ₹{(financing.testA.currentOutflow / 100000).toFixed(2)} L
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Elec: ₹{(avgMonthlyElecBill / 100000).toFixed(2)}L + DG: ₹
                {(avgMonthlyDieselSpend / 100000).toFixed(2)}L
              </span>
            </div>

            <div
              className={`p-3 rounded-xl border ${financing.testA.isAffordable
                ? "bg-emerald-50/60 border-emerald-200"
                : "bg-red-50/60 border-red-200"
                }`}
            >
              <span className="text-[10px] uppercase font-bold text-slate-500 block">New Outflow</span>
              <span
                className={`text-base font-extrabold font-mono ${financing.testA.isAffordable ? "text-emerald-700" : "text-red-700"
                  }`}
              >
                ₹{(financing.testA.newOutflow / 100000).toFixed(2)} L
              </span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                EMI: ₹{financing.monthlyEmiLakhs}L (Zero BESS O&M • No Residuals)
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">Monthly Difference during Loan:</span>
            <span
              className={`font-black font-mono text-sm ${financing.testA.isAffordable ? "text-emerald-700" : "text-red-600"
                }`}
            >
              {financing.testA.isAffordable
                ? `+₹${financing.testA.monthlyNetSaving.toLocaleString("en-IN")}/mo`
                : `-₹${financing.testA.shortfallAmount.toLocaleString("en-IN")}/mo`}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Formula:{" "}
            <code className="font-mono text-[10px] bg-slate-100 px-1 py-0.5 rounded text-slate-700">
              Current Outflow − Monthly EMI
            </code>
          </p>
        </div>

        {/* TEST B CARD: Five-Year Recovery */}
        <div
          className={`p-5 rounded-2xl border transition-all ${financing.testB.isRecovered
            ? "bg-gradient-to-br from-emerald-50/40 via-white to-emerald-50/20 border-emerald-200"
            : "bg-amber-50/40 border-amber-200"
            }`}
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Test B — Investment Recovery
              </span>
              <h4 className="text-sm font-bold text-slate-900">5-Year Cumulative Cash Recovery</h4>
            </div>
            <span
              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${financing.testB.isRecovered
                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                : "bg-amber-100 text-amber-800 border border-amber-300"
                }`}
            >
              {financing.testB.isRecovered ? "Recovered (Pass)" : "Recovery Gap (Fail)"}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Upfront Down Payment
              </span>
              <span className="text-base font-extrabold text-slate-900 font-mono">
                ₹{financing.downPaymentLakhs} L
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Paid at Month 0 ({downPaymentPct}% of setup price)
              </span>
            </div>

            <div
              className={`p-3 rounded-xl border ${financing.testB.isRecovered
                ? "bg-emerald-50/60 border-emerald-200"
                : "bg-amber-50/60 border-amber-200"
                }`}
            >
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Net 5Y Cash Saving
              </span>
              <span
                className={`text-base font-extrabold font-mono ${financing.testB.isRecovered ? "text-emerald-700" : "text-amber-700"
                  }`}
              >
                {financing.testB.isRecovered ? "+" : "-"}₹
                {(Math.abs(financing.testB.netFiveYearCashSaving) / 100000).toFixed(2)} L
              </span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                After fully amortizing Down Payment
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">5-Year Cumulative Position:</span>
            <span
              className={`font-black font-mono text-sm ${financing.testB.isRecovered ? "text-emerald-700" : "text-amber-600"
                }`}
            >
              {financing.testB.isRecovered
                ? `+₹${financing.testB.netFiveYearCashSaving.toLocaleString("en-IN")}`
                : `-₹${financing.testB.recoveryGap.toLocaleString("en-IN")}`}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Formula:{" "}
            <code className="font-mono text-[10px] bg-slate-100 px-1 py-0.5 rounded text-slate-700">
              Baseline 5Y Spend − Post-Install 5Y Outflow − Down Payment
            </code>
          </p>
        </div>
      </div>

      {/* Capital Cost & Lease Structure Breakdown */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase block">Setup Price (Invoice)</span>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-base font-extrabold text-slate-900 font-mono">
                ₹{financing.totalProjectCostLakhs} L
              </span>
              <span className="text-[9px] font-bold text-slate-500 uppercase">
                (Inc-GST)
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-600 font-semibold">
              Ex-GST: ₹{financing.totalProjectCostExGstLakhs} L
              <span className="text-[9px] text-slate-400 font-normal ml-1">
                (+₹{(financing.totalGstAmount / 100000).toFixed(2)}L GST)
              </span>
            </div>
          </div>
          <div className="text-[10px] text-slate-500 pt-1 border-t border-slate-200">
            {financing.solarKwp > 0 && financing.solarCostExGst > 0 ? (
              <span className="block leading-tight">
                BESS: ₹{(financing.bessCostExGst / 100000).toFixed(2)}L (+18% GST) • Solar ({financing.solarKwp} kWp): ₹{(financing.solarCostExGst / 100000).toFixed(2)}L (+12% GST)
              </span>
            ) : (
              <span className="block leading-tight">
                Turnkey BESS Only: ₹{(financing.bessCostExGst / 100000).toFixed(2)}L Ex-GST + 18% GST (₹{(financing.bessGstAmount / 100000).toFixed(2)}L)
              </span>
            )}
          </div>
        </div>

        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
          <span className="text-[10px] font-bold text-slate-500 uppercase block">
            Financed Base ({100 - downPaymentPct}%)
          </span>
          <span className="text-base font-extrabold text-blue-700 font-mono">
            ₹{financing.loanPrincipalLakhs} L
          </span>
          <span className="text-[10px] text-slate-500 block mt-0.5">
            Month 0 Deposit: ₹{financing.downPaymentLakhs} L
          </span>
        </div>

        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
          <span className="text-[10px] font-bold text-slate-500 uppercase block">Monthly Lease EMI</span>
          <span className="text-base font-extrabold text-purple-700 font-mono">
            ₹{financing.monthlyEmi.toLocaleString("en-IN")}
          </span>
          <span className="text-[10px] text-slate-500 block mt-0.5">
            Q16/3 (After Tax Rebate)
          </span>
        </div>

        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
          <span className="text-[10px] font-bold text-slate-500 uppercase block">
            Quarterly Lease Rent
          </span>
          <span className="text-base font-extrabold text-slate-700 font-mono">
            ₹{(financing.quarterlyLeaseRentJ4 / 100000).toFixed(2)} L
          </span>
          <span className="text-[10px] text-slate-500 block mt-0.5">
            Tax Shelter: ₹{(financing.taxShelterO16 / 100000).toFixed(2)}L • Net Q16: ₹{(financing.quarterlyAfterTaxQ16 / 100000).toFixed(2)}L
          </span>
        </div>
      </div>

      {/* Customer-Facing Narrative Text */}
      <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 leading-relaxed space-y-1">
        <span className="font-bold text-slate-900 block flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-blue-600" />
          Customer Report Interpretation
        </span>
        <p>{financing.customerNarrative}</p>
      </div>

      {/* Interactive Equipment Lease Cost Calculator (Dual Tab: Calculator vs Compare) */}
      <LeaseCostCalculator
        initialInvoiceValue={financing.invoiceValueB4}
        initialPtpq={62}
      />

      {/* 60-Month Cash Flow Schedule (Toggleable) */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowFullSchedule((prev) => !prev)}
          className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-bold text-slate-800 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-600" />
            <span>60-Month Month-by-Month Cash Flow Schedule</span>
            <span className="text-[10px] font-medium text-slate-500">
              (Down Payment, Monthly Lease EMI & Cumulative Cash Savings • Zero BESS O&M)
            </span>
          </div>
          <div className="flex items-center gap-1 text-slate-500">
            <span>{showFullSchedule ? "Collapse" : "Expand 60 Months"}</span>
            {showFullSchedule ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </div>
        </button>

        {showFullSchedule && (
          <div className="max-h-96 overflow-y-auto overflow-x-auto p-4 bg-white">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                  <th className="pb-2 pr-2">Mo</th>
                  <th className="pb-2 pr-3">Baseline Total Spend</th>
                  <th className="pb-2 pr-3">Monthly Lease EMI (Q16/3)</th>
                  <th className="pb-2 pr-3">New Monthly Outflow</th>
                  <th className="pb-2 pr-3">Monthly Net Saving</th>
                  <th className="pb-2">5-Year Cumulative Cash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {financing.schedule.map((row) => (
                  <tr
                    key={row.month}
                    className={`hover:bg-slate-50/70 ${row.month === 0
                      ? "bg-slate-50 font-bold"
                      : row.cumulativeSavingAfterDownPayment >= 0 &&
                        financing.schedule[row.month - 1]?.cumulativeSavingAfterDownPayment < 0
                        ? "bg-emerald-50/80 font-bold"
                        : ""
                      }`}
                  >
                    <td className="py-2 pr-2 text-slate-900 font-sans font-semibold">
                      {row.month === 0 ? "Mo 0" : `M${row.month}`}
                    </td>
                    <td className="py-2 pr-3 text-slate-600">
                      {row.month === 0 ? "—" : `₹${row.baselineTotal.toLocaleString("en-IN")}`}
                    </td>
                    <td className="py-2 pr-3 text-purple-700 font-bold">
                      {row.month === 0 ? "—" : `₹${row.loanEmi.toLocaleString("en-IN")}`}
                    </td>
                    <td className="py-2 pr-3 text-slate-900 font-bold">
                      {row.month === 0
                        ? `₹${financing.downPayment.toLocaleString("en-IN")} (Down Pmt)`
                        : `₹${row.postInstallTotal.toLocaleString("en-IN")}`}
                    </td>
                    <td
                      className={`py-2 pr-3 font-bold ${row.monthlySaving >= 0 ? "text-emerald-700" : "text-red-600"
                        }`}
                    >
                      {row.month === 0
                        ? "—"
                        : `${row.monthlySaving >= 0 ? "+" : ""}₹${row.monthlySaving.toLocaleString(
                          "en-IN"
                        )}`}
                    </td>
                    <td
                      className={`py-2 font-bold ${row.cumulativeSavingAfterDownPayment >= 0
                        ? "text-emerald-700"
                        : "text-amber-700"
                        }`}
                    >
                      {row.cumulativeSavingAfterDownPayment >= 0 ? "+" : ""}₹
                      {row.cumulativeSavingAfterDownPayment.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
