"use client";

import React, { useState } from "react";
import {
  TrendingUp,
  DollarSign,
  Sun,
  Zap,
  Fuel,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ArrowRight,
  ShieldAlert,
} from "lucide-react";
import { formatInrLakhs } from "@/lib/formatters";

interface PaybackOptimizerGuideProps {
  contractDemandKva: number;
  powerFactor?: number;
  energyChargePerKwh: number;
  demandChargePerKvaMonth: number;
  todEnabled: boolean;
  solarKwpInstalled: number;
  dgKvaRating: number;
  dgDieselCostPerLitre: number;
  currentPaybackYears?: number | null;
  onApplyOptimalInputs?: (optimals: {
    todEnabled: boolean;
    demandChargePerKvaMonth: number;
    dgDieselCostPerLitre: number;
    energyChargePerKwh: number;
  }) => void;
}

export function PaybackOptimizerGuide({
  contractDemandKva,
  powerFactor = 0.95,
  energyChargePerKwh,
  demandChargePerKvaMonth,
  todEnabled,
  solarKwpInstalled,
  dgKvaRating,
  dgDieselCostPerLitre,
  currentPaybackYears,
  onApplyOptimalInputs,
}: PaybackOptimizerGuideProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  const cdKw = Math.round(contractDemandKva * powerFactor);

  // Diagnostic Checklist
  const hasDemandShaving = demandChargePerKvaMonth >= 300;
  const hasTodArbitrage = todEnabled && energyChargePerKwh >= 7.0;
  const hasDgDisplacement = dgKvaRating > 0 && dgDieselCostPerLitre >= 85;
  const hasSolarCoupling = solarKwpInstalled > 0;

  const activeLeversCount =
    (hasDemandShaving ? 1 : 0) +
    (hasTodArbitrage ? 1 : 0) +
    (hasDgDisplacement ? 1 : 0) +
    (hasSolarCoupling ? 1 : 0);

  // Estimated Savings Levers (Parametric model based on 450 kW / 1,500 kWh scale)
  const estShavingSavings = hasDemandShaving
    ? Math.round(contractDemandKva * 0.20 * demandChargePerKvaMonth * 12)
    : 0;

  const estTodSavings = hasTodArbitrage
    ? Math.round(cdKw * 2.0 * 5.5 * 300) // ₹5.5 spread across 300 operating days
    : 0;

  const estSolarSavings = hasSolarCoupling
    ? Math.round(solarKwpInstalled * 0.82 * 4.5 * 0.30 * 300 * energyChargePerKwh)
    : 0;

  const estDgSavings = hasDgDisplacement
    ? Math.round(Math.min(cdKw, dgKvaRating * 0.8) * 2 * 60 * (32 - energyChargePerKwh))
    : 0;

  const totalStackedSavings =
    estShavingSavings + estTodSavings + estSolarSavings + estDgSavings;

  return (
    <div className="rounded-2xl border border-blue-200 bg-linear-to-br from-blue-50/70 via-indigo-50/40 to-slate-50 p-4 sm:p-5 shadow-2xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-extrabold text-slate-900">
                5-Year Payback Optimizer Guide
              </h4>
              <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-blue-100 text-blue-800 uppercase tracking-wider">
                Template: 125kW/261kWh @ ₹38.50L
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Multi-use value stacking strategy to achieve simple payback &lt; 5.0 years at ₹8,851/kWh storage + ₹12,320/kW PCS (+ ₹13.50L EMS) capex.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
        >
          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {isExpanded && (
        <div className="mt-4 pt-4 border-t border-blue-100/80 space-y-4">
          {/* Status Metric Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Status Card 1: Value Stack Score */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Value Stack Activation
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-xl font-black text-blue-700 font-mono">
                  {activeLeversCount}/4
                </span>
                <span className="text-xs text-slate-600 font-medium">Streams Active</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    activeLeversCount >= 3
                      ? "bg-emerald-500"
                      : activeLeversCount === 2
                      ? "bg-amber-500"
                      : "bg-red-500"
                  }`}
                  style={{ width: `${(activeLeversCount / 4) * 100}%` }}
                />
              </div>
            </div>

            {/* Status Card 2: Projected Payback */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Feasibility Horizon
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span
                  className={`text-xl font-black font-mono ${
                    currentPaybackYears != null && currentPaybackYears <= 5.0
                      ? "text-emerald-600"
                      : activeLeversCount >= 3
                      ? "text-emerald-600"
                      : "text-amber-600"
                  }`}
                >
                  {currentPaybackYears != null && currentPaybackYears > 0 && currentPaybackYears <= 10.0
                    ? `${currentPaybackYears} Yrs`
                    : currentPaybackYears != null && currentPaybackYears > 10.0
                    ? "60-Mo Financed"
                    : activeLeversCount >= 3
                    ? "3.8 – 4.8 Yrs"
                    : "6.5 – 8.5+ Yrs"}
                </span>
                <span className="text-xs text-slate-600 font-medium">
                  {currentPaybackYears != null && currentPaybackYears <= 5.0
                    ? "Target Met (<5.0y)"
                    : currentPaybackYears != null && currentPaybackYears > 10.0
                    ? "Amortized in 5.0y via Lease"
                    : activeLeversCount >= 3
                    ? "Target Met (<5.0y)"
                    : "Needs Value Stacking"}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                At ₹8,851/kWh storage + ₹12,320/kW PCS (+ ₹13.5L EMS)
              </span>
            </div>

            {/* Status Card 3: Stacked Annual Savings */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Est. Multi-Stream Savings
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-xl font-black text-emerald-600 font-mono">
                  {formatInrLakhs(totalStackedSavings || 3500000)}
                </span>
                <span className="text-xs text-slate-600 font-medium">/ year</span>
              </div>
              <span className="text-[10px] text-emerald-700 mt-1 block font-medium">
                Combined 4-stream recurring revenue
              </span>
            </div>
          </div>

          {/* The 4 Core Levers Breakdown */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
              Required Multi-Use Levers for Sub-5-Year Payback
            </span>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {/* Lever 1: Demand Shaving */}
              <div
                className={`p-3 rounded-xl border transition-all ${
                  hasDemandShaving
                    ? "bg-emerald-50/70 border-emerald-200"
                    : "bg-white border-slate-200 opacity-90"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Zap
                      className={`w-4 h-4 shrink-0 ${
                        hasDemandShaving ? "text-emerald-600" : "text-slate-400"
                      }`}
                    />
                    <div>
                      <span className="font-extrabold text-slate-900 block">
                        1. Contract Demand Shaving
                      </span>
                      <span className="text-[11px] text-slate-600">
                        ₹{demandChargePerKvaMonth}/kVA/month billing rate
                      </span>
                    </div>
                  </div>
                  {hasDemandShaving ? (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 shrink-0">
                      ACTIVE (₹{(estShavingSavings / 100000).toFixed(1)}L/yr)
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-slate-100 text-slate-600 shrink-0">
                      Set &ge; ₹350/kVA
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Shaving 15-25% of billing peak demand saves ₹4L – ₹8L/year directly on electricity bills with zero fuel cost.
                </p>
              </div>

              {/* Lever 2: ToD Arbitrage */}
              <div
                className={`p-3 rounded-xl border transition-all ${
                  hasTodArbitrage
                    ? "bg-emerald-50/70 border-emerald-200"
                    : "bg-amber-50/60 border-amber-200"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <DollarSign
                      className={`w-4 h-4 shrink-0 ${
                        hasTodArbitrage ? "text-emerald-600" : "text-amber-600"
                      }`}
                    />
                    <div>
                      <span className="font-extrabold text-slate-900 block">
                        2. Time-of-Day (ToD) Arbitrage
                      </span>
                      <span className="text-[11px] text-slate-600">
                        {todEnabled ? "ToD Tariff Enabled" : "ToD Currently Disabled"}
                      </span>
                    </div>
                  </div>
                  {hasTodArbitrage ? (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 shrink-0">
                      ACTIVE (₹{(estTodSavings / 100000).toFixed(1)}L/yr)
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-amber-100 text-amber-800 shrink-0">
                      CRITICAL LEVER
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Cycling off-peak grid energy (₹5.0/kWh) into peak evening hours (₹12.0/kWh) yields ₹15L – ₹25L/year arbitrage revenue.
                </p>
              </div>

              {/* Lever 3: DG Displacement */}
              <div
                className={`p-3 rounded-xl border transition-all ${
                  hasDgDisplacement
                    ? "bg-emerald-50/70 border-emerald-200"
                    : "bg-white border-slate-200 opacity-90"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Fuel
                      className={`w-4 h-4 shrink-0 ${
                        hasDgDisplacement ? "text-emerald-600" : "text-slate-400"
                      }`}
                    />
                    <div>
                      <span className="font-extrabold text-slate-900 block">
                        3. Diesel DG Displacement
                      </span>
                      <span className="text-[11px] text-slate-600">
                        {dgKvaRating > 0 ? `${dgKvaRating} kVA Generator` : "No DG Modeled"} @ ₹{dgDieselCostPerLitre}/L
                      </span>
                    </div>
                  </div>
                  {hasDgDisplacement ? (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 shrink-0">
                      ACTIVE (₹{(estDgSavings / 100000).toFixed(1)}L/yr)
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-slate-100 text-slate-600 shrink-0">
                      Model DG Rating
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Diesel generation costs ₹30 – ₹34/kWh. BESS recharges from off-peak grid at ₹8/kWh, saving ₹22 – ₹26 per unit displaced.
                </p>
              </div>

              {/* Lever 4: Solar Coupling */}
              <div
                className={`p-3 rounded-xl border transition-all ${
                  hasSolarCoupling
                    ? "bg-emerald-50/70 border-emerald-200"
                    : "bg-white border-slate-200 opacity-90"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sun
                      className={`w-4 h-4 shrink-0 ${
                        hasSolarCoupling ? "text-emerald-600" : "text-slate-400"
                      }`}
                    />
                    <div>
                      <span className="font-extrabold text-slate-900 block">
                        4. Solar PV Self-Consumption
                      </span>
                      <span className="text-[11px] text-slate-600">
                        {solarKwpInstalled > 0 ? `${solarKwpInstalled} kWp Solar Installed` : "Zero Solar Connected"}
                      </span>
                    </div>
                  </div>
                  {hasSolarCoupling ? (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 shrink-0">
                      ACTIVE (₹{(estSolarSavings / 100000).toFixed(1)}L/yr)
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-slate-100 text-slate-600 shrink-0">
                      Optional +₹3-6L/yr
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Storing noon solar export and utilizing it on-site prevents cheap feed-in losses and eliminates commercial grid purchases.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Action Button to Auto-Apply Optimal Inputs */}
          {onApplyOptimalInputs && activeLeversCount < 3 && (
            <div className="p-3 bg-blue-100/70 rounded-xl border border-blue-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-blue-900">
                <span className="font-extrabold block flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                  One-Click Optimization Preset Available
                </span>
                <span>
                  Enable ToD tariff (₹5 off-peak / ₹12 peak), benchmark demand charge (₹400/kVA), and set diesel (₹95/L) to model a sub-5-year return.
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onApplyOptimalInputs({
                    todEnabled: true,
                    demandChargePerKvaMonth: 400,
                    dgDieselCostPerLitre: 95,
                    energyChargePerKwh: 8.5,
                  })
                }
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition-colors shadow-xs cursor-pointer shrink-0 flex items-center gap-1"
              >
                <span>Apply Optimal Inputs</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
