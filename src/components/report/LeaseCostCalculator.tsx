"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  calculateLease,
  validateLeaseInputs,
  type LeaseCalculationResult,
} from "@/lib/shared/lease-calc";
import {
  Calculator,
  Sliders,
  Scale,
  Sparkles,
  Info,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from "lucide-react";

interface LeaseCostCalculatorProps {
  initialInvoiceValue?: number;
  initialPtpq?: number;
  title?: string;
  subtitle?: string;
}

export function LeaseCostCalculator({
  initialInvoiceValue = 13873125,
  initialPtpq = 62,
  title = "Commercial Equipment Lease Calculator",
  subtitle = "Interactive Ex-GST vs. In-GST commercial leasing engine and dual-view comparison model",
}: LeaseCostCalculatorProps) {
  // Tab state: "calculator" (default) or "compare"
  const [activeTab, setActiveTab] = useState<"calculator" | "compare">("calculator");

  // Raw input states (debounced by 150ms)
  const [rawInvoiceValue, setRawInvoiceValue] = useState<string>(initialInvoiceValue.toString());
  const [rawPtpq, setRawPtpq] = useState<string>(initialPtpq.toString());
  const [rawGstRate, setRawGstRate] = useState<string>("18");
  const [rawTermQuarters, setRawTermQuarters] = useState<string>("20");
  const [rawDepositPct, setRawDepositPct] = useState<string>("10");
  const [rawBuyoutPct, setRawBuyoutPct] = useState<string>("10");
  const [rebateClaimable, setRebateClaimable] = useState<boolean>(true);

  // Debounced input state
  const [debouncedParams, setDebouncedParams] = useState({
    invoiceValue: initialInvoiceValue,
    ptpq: initialPtpq,
    gstRate: 0.18,
    termQuarters: 20,
    depositPct: 0.10,
    buyoutPct: 0.10,
  });

  // Debounce handler (150ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      const inv = parseFloat(rawInvoiceValue);
      const p = parseFloat(rawPtpq);
      const gst = parseFloat(rawGstRate) / 100;
      const t = parseInt(rawTermQuarters, 10);
      const dep = parseFloat(rawDepositPct) / 100;
      const buy = parseFloat(rawBuyoutPct) / 100;

      setDebouncedParams({
        invoiceValue: isNaN(inv) ? 0 : inv,
        ptpq: isNaN(p) ? 0 : p,
        gstRate: isNaN(gst) ? 0.18 : gst,
        termQuarters: isNaN(t) ? 20 : t,
        depositPct: isNaN(dep) ? 0.10 : dep,
        buyoutPct: isNaN(buy) ? 0.10 : buy,
      });
    }, 150);

    return () => clearTimeout(handler);
  }, [rawInvoiceValue, rawPtpq, rawGstRate, rawTermQuarters, rawDepositPct, rawBuyoutPct]);

  // Validation
  const validationErrors = useMemo(() => {
    return validateLeaseInputs({
      invoiceValue: debouncedParams.invoiceValue,
      ptpq: debouncedParams.ptpq,
      gstRate: debouncedParams.gstRate,
      termQuarters: debouncedParams.termQuarters,
      depositPct: debouncedParams.depositPct,
      buyoutPct: debouncedParams.buyoutPct,
    });
  }, [debouncedParams]);

  const isValid = validationErrors.length === 0;

  // Calculation output
  const result: LeaseCalculationResult | null = useMemo(() => {
    if (!isValid) return null;
    try {
      return calculateLease({
        invoiceValue: debouncedParams.invoiceValue,
        ptpq: debouncedParams.ptpq,
        gstRate: debouncedParams.gstRate,
        termQuarters: debouncedParams.termQuarters,
        depositPct: debouncedParams.depositPct,
        buyoutPct: debouncedParams.buyoutPct,
        rebateClaimable,
      });
    } catch {
      return null;
    }
  }, [debouncedParams, rebateClaimable, isValid]);

  // Helper formatting for whole rupees in Indian format
  const formatInr = (val: number): string => {
    const rounded = Math.round(val);
    return `₹${rounded.toLocaleString("en-IN")}`;
  };

  const formatPct = (val: number | null): string => {
    if (val === null || isNaN(val)) return "—";
    const sign = val > 0 ? "+" : "";
    return `${sign}${val.toFixed(2)}%`;
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 md:p-6 shadow-sm space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
              <Calculator className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
              Commercial SSOT
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
        </div>

        {/* Tab Switcher */}
        <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab("calculator")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "calculator"
                ? "bg-white text-indigo-900 shadow-xs border border-slate-200/80"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Calculator (Ex-GST)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("compare")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "compare"
                ? "bg-white text-indigo-900 shadow-xs border border-slate-200/80"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Compare (Ex vs In-GST)</span>
          </button>
        </div>
      </div>

      {/* Shared Inputs Panel */}
      <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-indigo-600" />
            Lease & Equipment Parameters
          </span>
          <span className="text-[11px] text-slate-500">Live recalculation with 150ms debounce</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Invoice Value */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Invoice Value (₹ Inc-GST)
            </label>
            <input
              type="number"
              value={rawInvoiceValue}
              onChange={(e) => setRawInvoiceValue(e.target.value)}
              min="1"
              step="1000"
              className="w-full px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="e.g. 13873125"
            />
          </div>

          {/* PTPQ with Presets */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-700">
                Rental Rate (PTPQ)
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setRawPtpq("62")}
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                    rawPtpq === "62"
                      ? "bg-emerald-600 text-white"
                      : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                  }`}
                  title="Best case rental rate per 1000"
                >
                  Best: 62
                </button>
                <button
                  type="button"
                  onClick={() => setRawPtpq("67")}
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                    rawPtpq === "67"
                      ? "bg-amber-600 text-white"
                      : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                  }`}
                  title="Worst case rental rate per 1000"
                >
                  Worst: 67
                </button>
              </div>
            </div>
            <input
              type="number"
              value={rawPtpq}
              onChange={(e) => setRawPtpq(e.target.value)}
              min="0"
              max="200"
              step="0.5"
              className="w-full px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="0–200"
            />
          </div>

          {/* Term Quarters */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Term ({rawTermQuarters ? `${Math.round(parseInt(rawTermQuarters, 10) / 4)} Years` : "Quarters"})
            </label>
            <input
              type="number"
              value={rawTermQuarters}
              onChange={(e) => setRawTermQuarters(e.target.value)}
              min="1"
              step="1"
              className="w-full px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="e.g. 20 quarters"
            />
          </div>

          {/* GST Rate */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              GST Tax Rate (%)
            </label>
            <input
              type="number"
              value={rawGstRate}
              onChange={(e) => setRawGstRate(e.target.value)}
              min="0"
              max="100"
              step="1"
              className="w-full px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="18"
            />
          </div>

          {/* Deposit Pct */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Security Deposit (%)
            </label>
            <input
              type="number"
              value={rawDepositPct}
              onChange={(e) => setRawDepositPct(e.target.value)}
              min="0"
              max="100"
              step="1"
              className="w-full px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="10"
            />
          </div>

          {/* Buyout Pct */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Indicative Buyout (%)
            </label>
            <input
              type="number"
              value={rawBuyoutPct}
              onChange={(e) => setRawBuyoutPct(e.target.value)}
              min="0"
              max="100"
              step="1"
              className="w-full px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="10"
            />
          </div>

          {/* Rebate Claimable Toggle */}
          <div className="sm:col-span-2 flex items-center justify-between p-2.5 bg-white rounded-lg border border-slate-200">
            <div>
              <span className="text-[11px] font-bold text-slate-800 block">
                GST Rebate Claimable?
              </span>
              <span className="text-[10px] text-slate-500">
                Spreads GST credit over {rawTermQuarters || 20} quarters in In-GST view
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRebateClaimable((prev) => !prev)}
              className={`relative inline-flex h-5 w-10 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                rebateClaimable ? "bg-indigo-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  rebateClaimable ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Validation Errors */}
        {!isValid && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-red-800 text-xs">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Invalid calculation inputs:</p>
              <ul className="list-disc pl-4 mt-0.5 space-y-0.5">
                {validationErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Results View */}
      {result && (
        <>
          {activeTab === "calculator" ? (
            /* TAB 1: CALCULATOR (EX-GST VIEW) */
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  Ex-GST Lease Cost Results (Cost Basis: {formatInr(result.baseCost)})
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  PTPQ: {debouncedParams.ptpq} ({debouncedParams.ptpq <= 62 ? "Best Case" : debouncedParams.ptpq >= 67 ? "Worst Case" : "Custom"})
                </span>
              </div>

              {/* 5 KPI Result Cards */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">
                    Quarterly Rent
                  </span>
                  <span className="text-base font-extrabold text-slate-900 block mt-1">
                    {formatInr(result.exGst.grossQuarterlyRent)}
                  </span>
                  <span className="text-[10px] text-slate-400">every 3 months</span>
                </div>

                <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200">
                  <span className="text-[10px] uppercase font-bold text-indigo-700 block">
                    Monthly Rent (EMI)
                  </span>
                  <span className="text-base font-extrabold text-indigo-950 block mt-1">
                    {formatInr(result.exGst.grossMonthlyRent)}
                  </span>
                  <span className="text-[10px] text-indigo-600">Net monthly equivalent</span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">
                    Total Over Term
                  </span>
                  <span className="text-base font-extrabold text-slate-900 block mt-1">
                    {formatInr(result.exGst.totalNetCostOverTerm)}
                  </span>
                  <span className="text-[10px] text-slate-400">{debouncedParams.termQuarters} quarters</span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">
                    Security Deposit ({rawDepositPct}%)
                  </span>
                  <span className="text-base font-extrabold text-slate-900 block mt-1">
                    {formatInr(result.exGst.deposit)}
                  </span>
                  <span className="text-[10px] text-slate-400">Upfront refundable</span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">
                    Indicative Buyout ({rawBuyoutPct}%)
                  </span>
                  <span className="text-base font-extrabold text-slate-900 block mt-1">
                    {formatInr(result.exGst.buyout)}
                  </span>
                  <span className="text-[10px] text-slate-400">At end of 5-year lease</span>
                </div>
              </div>

              {/* Sub-summary card */}
              <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200 text-xs text-blue-900 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    Ex-GST financing is benchmarked directly on the pre-tax base cost of <strong>{formatInr(result.baseCost)}</strong> without financing GST overhead.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("compare")}
                  className="text-xs font-bold text-blue-700 hover:text-blue-900 underline cursor-pointer"
                >
                  View In-GST Comparison →
                </button>
              </div>
            </div>
          ) : (
            /* TAB 2: COMPARE (SIDE BY SIDE TABLE) */
            <div className="space-y-4">
              {/* Summary text above table */}
              <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-slate-600 pb-1">
                <div>
                  Invoice: <strong className="text-slate-900">{formatInr(debouncedParams.invoiceValue)}</strong> | Base Cost: <strong className="text-slate-900">{formatInr(result.baseCost)}</strong> | GST: <strong className="text-slate-900">{formatInr(result.gst)}</strong>
                </div>
                <div className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  PTPQ: {debouncedParams.ptpq} | Quarters: {debouncedParams.termQuarters}
                </div>
              </div>

              {/* Break-even Note Banner */}
              {result.breakEvenPtpq !== null && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Break-Even PTPQ Benchmark: {result.breakEvenPtpq.toFixed(1)}</span>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Below this PTPQ ({result.breakEvenPtpq.toFixed(1)}), the In-GST view is cheaper; above it, the Ex-GST view is costlier. Currently at PTPQ <strong>{debouncedParams.ptpq}</strong>, {debouncedParams.ptpq > result.breakEvenPtpq ? "Ex-GST view is more cost-effective" : "In-GST view is more cost-effective"}.
                    </p>
                  </div>
                </div>
              )}

              {/* Responsive Comparison Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <th className="py-2.5 px-3.5 font-bold">Metric</th>
                      <th className="py-2.5 px-3.5 font-bold text-right">Ex-GST View</th>
                      <th className="py-2.5 px-3.5 font-bold text-right bg-indigo-50/50 text-indigo-900">In-GST View</th>
                      <th className="py-2.5 px-3.5 font-bold text-right">Difference (₹ / %)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-150">
                    <tr>
                      <td className="py-2 px-3.5 font-semibold text-slate-800">1. Cost basis</td>
                      <td className="py-2 px-3.5 text-right font-medium text-slate-700">{formatInr(result.exGst.costBasis)}</td>
                      <td className="py-2 px-3.5 text-right font-medium bg-indigo-50/30 text-indigo-900">{formatInr(result.inGst.costBasis)}</td>
                      <td className="py-2 px-3.5 text-right font-bold text-slate-900">
                        {formatInr(result.difference.costBasis)} ({formatPct(result.differencePct.costBasis)})
                      </td>
                    </tr>

                    <tr>
                      <td className="py-2 px-3.5 font-semibold text-slate-800">2. Gross quarterly rent</td>
                      <td className="py-2 px-3.5 text-right font-medium text-slate-700">{formatInr(result.exGst.grossQuarterlyRent)}</td>
                      <td className="py-2 px-3.5 text-right font-medium bg-indigo-50/30 text-indigo-900">{formatInr(result.inGst.grossQuarterlyRent)}</td>
                      <td className="py-2 px-3.5 text-right font-bold text-slate-900">
                        {formatInr(result.difference.grossQuarterlyRent)} ({formatPct(result.differencePct.grossQuarterlyRent)})
                      </td>
                    </tr>

                    <tr>
                      <td className="py-2 px-3.5 font-semibold text-slate-800">3. GST rebate per quarter</td>
                      <td className="py-2 px-3.5 text-right font-medium text-slate-400">₹0 (N/A)</td>
                      <td className="py-2 px-3.5 text-right font-medium bg-indigo-50/30 text-emerald-700">
                        {rebateClaimable ? `-${formatInr(result.inGst.rebatePerQuarter)}` : "₹0 (Unclaimed)"}
                      </td>
                      <td className="py-2 px-3.5 text-right font-medium text-slate-600">
                        {formatInr(result.difference.rebatePerQuarter)}
                      </td>
                    </tr>

                    <tr className="bg-slate-50/60 font-semibold">
                      <td className="py-2.5 px-3.5 text-slate-900">4. Net quarterly cost</td>
                      <td className="py-2.5 px-3.5 text-right text-slate-900">{formatInr(result.exGst.netQuarterlyCost)}</td>
                      <td className="py-2.5 px-3.5 text-right bg-indigo-50/60 text-indigo-950 font-bold">{formatInr(result.inGst.netQuarterlyCost)}</td>
                      <td className="py-2.5 px-3.5 text-right font-extrabold text-indigo-700">
                        {formatInr(result.difference.netQuarterlyCost)} ({formatPct(result.differencePct.netQuarterlyCost)})
                      </td>
                    </tr>

                    <tr className="bg-indigo-50/40">
                      <td className="py-2.5 px-3.5 font-bold text-indigo-950">5. Net monthly cost (EMI)</td>
                      <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">{formatInr(result.exGst.netMonthlyCost)}</td>
                      <td className="py-2.5 px-3.5 text-right font-extrabold bg-indigo-100/60 text-indigo-950">{formatInr(result.inGst.netMonthlyCost)}</td>
                      <td className="py-2.5 px-3.5 text-right font-extrabold text-indigo-700">
                        {formatInr(result.difference.netMonthlyCost)} ({formatPct(result.differencePct.netMonthlyCost)})
                      </td>
                    </tr>

                    <tr>
                      <td className="py-2 px-3.5 font-semibold text-slate-800">6. Total over term</td>
                      <td className="py-2 px-3.5 text-right font-medium text-slate-700">{formatInr(result.exGst.totalNetCostOverTerm)}</td>
                      <td className="py-2 px-3.5 text-right font-medium bg-indigo-50/30 text-indigo-900">{formatInr(result.inGst.totalNetCostOverTerm)}</td>
                      <td className="py-2 px-3.5 text-right font-bold text-slate-900">
                        {formatInr(result.difference.totalNetCostOverTerm)} ({formatPct(result.differencePct.totalNetCostOverTerm)})
                      </td>
                    </tr>

                    <tr>
                      <td className="py-2 px-3.5 font-semibold text-slate-800">7. Security deposit ({rawDepositPct}%)</td>
                      <td className="py-2 px-3.5 text-right font-medium text-slate-700">{formatInr(result.exGst.deposit)}</td>
                      <td className="py-2 px-3.5 text-right font-medium bg-indigo-50/30 text-indigo-900">{formatInr(result.inGst.deposit)}</td>
                      <td className="py-2 px-3.5 text-right font-bold text-slate-900">
                        {formatInr(result.difference.deposit)} ({formatPct(result.differencePct.deposit)})
                      </td>
                    </tr>

                    <tr>
                      <td className="py-2 px-3.5 font-semibold text-slate-800">8. Buyout ({rawBuyoutPct}%)</td>
                      <td className="py-2 px-3.5 text-right font-medium text-slate-700">{formatInr(result.exGst.buyout)}</td>
                      <td className="py-2 px-3.5 text-right font-medium bg-indigo-50/30 text-indigo-900">{formatInr(result.inGst.buyout)}</td>
                      <td className="py-2 px-3.5 text-right font-bold text-slate-900">
                        {formatInr(result.difference.buyout)} ({formatPct(result.differencePct.buyout)})
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Disclaimer */}
              <p className="text-[11px] text-slate-400 italic">
                Illustrative figures. The in-GST view assumes the GST rebate is claimable. Confirm tax treatment with your accountant.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
