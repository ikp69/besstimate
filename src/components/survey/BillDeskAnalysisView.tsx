"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  analyzeElectricityBills,
  AVERAGE_BILL_PRESETS,
  DEFAULT_DEMAND_CHARGE_RATE,
  type MonthlyBillRecord,
  type BillDeskAnalysisResult,
} from "@/lib/shared/bill-analyzer";
import { formatInrLakhs, formatKw, formatKva } from "@/lib/formatters";
import {
  FileText,
  Zap,
  TrendingDown,
  Sun,
  Battery,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Calculator,
  Building,
  RotateCcw,
  Sliders,
  DollarSign,
  HelpCircle,
  Plus,
  Trash2,
} from "lucide-react";

// Audited real historical bills from MVVNL UPPCL for Azad Institute of Engineering & Technology (AIET)
export const AIET_SAMPLE_BILLS: MonthlyBillRecord[] = [
  {
    month: "2026-03",
    periodDays: 16.4,
    kwhConsumed: 15976,
    kvahConsumed: 16096,
    billAmount: 219106,
    recordedMaxDemandKva: 80,
    billedDemandKva: 150,
  },
  {
    month: "2026-04",
    periodDays: 30,
    kwhConsumed: 27832,
    kvahConsumed: 28048,
    billAmount: 319472,
    recordedMaxDemandKva: 96,
    billedDemandKva: 150,
  },
  {
    month: "2026-05",
    periodDays: 31,
    kwhConsumed: 35016,
    kvahConsumed: 35192,
    billAmount: 423303,
    recordedMaxDemandKva: 112,
    billedDemandKva: 150,
  },
  {
    month: "2026-06",
    periodDays: 30,
    kwhConsumed: 33664,
    kvahConsumed: 33912,
    billAmount: 356314,
    recordedMaxDemandKva: 120,
    billedDemandKva: 150,
  },
  {
    month: "2026-07",
    periodDays: 31,
    kwhConsumed: 29160,
    kvahConsumed: 29416,
    billAmount: 323993,
    recordedMaxDemandKva: 104,
    billedDemandKva: 150,
  },
  {
    month: "2026-08",
    periodDays: 31,
    kwhConsumed: 31888,
    kvahConsumed: 32080,
    billAmount: 329630,
    recordedMaxDemandKva: 104,
    billedDemandKva: 150,
  },
];

interface BillDeskAnalysisViewProps {
  initialBills?: MonthlyBillRecord[];
  contractDemandKva?: number;
  demandChargeRate?: number;
  onProceedToSurvey?: (result: BillDeskAnalysisResult, bills: MonthlyBillRecord[]) => void;
  surveyId?: string;
}

export function BillDeskAnalysisView({
  initialBills = [],
  contractDemandKva = 150,
  demandChargeRate = DEFAULT_DEMAND_CHARGE_RATE,
  onProceedToSurvey,
  surveyId,
}: BillDeskAnalysisViewProps) {
  const router = useRouter();

  const [entryMode, setEntryMode] = useState<"detailed" | "quick">("detailed");
  const [bills, setBills] = useState<MonthlyBillRecord[]>(
    initialBills.length > 0 ? initialBills : AIET_SAMPLE_BILLS
  );
  const [contractDemand, setContractDemand] = useState<number>(contractDemandKva);
  const [ratePerKva, setRatePerKva] = useState<number>(demandChargeRate);
  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number>(2); // Default to AIET preset (₹3-4L)

  // Handle Loading AIET Sample Bills
  const handleLoadAietSample = () => {
    setBills(AIET_SAMPLE_BILLS);
    setContractDemand(150);
    setRatePerKva(430);
    setEntryMode("detailed");
  };

  // Add Empty Bill Row
  const handleAddBill = () => {
    const nextMonthNum = bills.length + 1;
    const newMonth = `2026-${nextMonthNum.toString().padStart(2, "0")}`;
    setBills([
      ...bills,
      {
        month: newMonth,
        periodDays: 30,
        kwhConsumed: 30000,
        kvahConsumed: 30200,
        billAmount: 330000,
        recordedMaxDemandKva: 100,
        billedDemandKva: contractDemand,
      },
    ]);
  };

  // Remove Bill Row
  const handleRemoveBill = (idx: number) => {
    setBills(bills.filter((_, i) => i !== idx));
  };

  // Update Bill Row
  const handleBillChange = (idx: number, field: keyof MonthlyBillRecord, val: any) => {
    setBills(
      bills.map((b, i) => (i === idx ? { ...b, [field]: Number(val) || val } : b))
    );
  };

  // Run Bill-First Desk Analysis Engine
  const analysis: BillDeskAnalysisResult = useMemo(() => {
    if (entryMode === "quick") {
      const preset = AVERAGE_BILL_PRESETS[selectedPresetIdx] || AVERAGE_BILL_PRESETS[2];
      const syntheticBills: MonthlyBillRecord[] = [
        {
          month: "Average Month",
          periodDays: 30,
          kwhConsumed: preset.avgKwh,
          billAmount: Math.round((preset.minBill + preset.maxBill) / 2),
          recordedMaxDemandKva: preset.peakKw,
          billedDemandKva: Math.round(preset.peakKw * 1.25),
        },
      ];
      return analyzeElectricityBills({
        bills: syntheticBills,
        contractDemandKva: Math.round(preset.peakKw * 1.25),
        demandChargeRatePerKva: ratePerKva,
      });
    }

    return analyzeElectricityBills({
      bills,
      contractDemandKva: contractDemand,
      demandChargeRatePerKva: ratePerKva,
    });
  }, [entryMode, bills, selectedPresetIdx, contractDemand, ratePerKva]);

  // Handle Proceed to Stage 2
  const handleProceed = () => {
    if (onProceedToSurvey) {
      onProceedToSurvey(analysis, bills);
    } else if (surveyId) {
      router.push(`/survey/${surveyId}/site-info`);
    } else {
      router.push("/survey/srv-17101710202601/site-info");
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 font-sans">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-brand-navy to-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                Stage 1 • Desk Analysis
              </span>
              <span className="text-xs text-slate-400 font-medium">Pre-Survey Feasibility</span>
            </div>
            <h1 className="text-xl md:text-2xl font-black mt-1 tracking-tight">
              Electricity Bill-First Sizing & Feasibility Engine
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Start with audited DISCOM electricity bills to compute real daily kWh consumption,
              continuous average load, recorded peak spikes, and unused demand penalty waste before setting
              foot on site.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLoadAietSample}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Load AIET Lucknow Sample (6 Bills)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mode Switcher & Sizing Assumptions */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => setEntryMode("detailed")}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              entryMode === "detailed"
                ? "bg-white text-slate-900 font-bold shadow-xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Mode A: Detailed Monthly Bills ({bills.length} Recorded)
          </button>
          <button
            type="button"
            onClick={() => setEntryMode("quick")}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              entryMode === "quick"
                ? "bg-white text-slate-900 font-bold shadow-xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Mode B: Quick Average Bill Brackets
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Contract Demand:</span>
            <input
              type="number"
              value={contractDemand}
              onChange={(e) => setContractDemand(Number(e.target.value) || 0)}
              className="w-20 px-2 py-1 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono font-bold text-xs"
            />
            <span className="text-slate-400">kVA</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Demand Rate:</span>
            <input
              type="number"
              value={ratePerKva}
              onChange={(e) => setRatePerKva(Number(e.target.value) || 0)}
              className="w-16 px-2 py-1 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono font-bold text-xs"
            />
            <span className="text-slate-400">₹/kVA</span>
          </div>
        </div>
      </div>

      {/* Bill Input Table (Detailed Mode) */}
      {entryMode === "detailed" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-blue-600" />
                Monthly Electricity Bills Input Table
              </h3>
              <p className="text-xs text-slate-500">
                Enter historical bill units, period days, recorded peak demand, and current bill amount.
              </p>
            </div>

            <button
              type="button"
              onClick={handleAddBill}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Bill Month</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                  <th className="py-2.5 px-3">Month</th>
                  <th className="py-2.5 px-3">Days</th>
                  <th className="py-2.5 px-3">Energy (kWh)</th>
                  <th className="py-2.5 px-3">Bill Amount (₹)</th>
                  <th className="py-2.5 px-3">Recorded Peak (kVA)</th>
                  <th className="py-2.5 px-3">Billed Demand (kVA)</th>
                  <th className="py-2.5 px-3">Avg Daily (kWh/d)</th>
                  <th className="py-2.5 px-3">Avg Load (kW)</th>
                  <th className="py-2.5 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {bills.map((b, idx) => {
                  const days = b.periodDays && b.periodDays > 0 ? b.periodDays : 30;
                  const dailyUnits = Math.round((b.kwhConsumed || 0) / days);
                  const loadKw = (dailyUnits / 24).toFixed(1);

                  return (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2 px-3 font-sans">
                        <input
                          type="text"
                          value={b.month}
                          onChange={(e) => handleBillChange(idx, "month", e.target.value)}
                          className="w-24 px-1.5 py-1 bg-white border border-slate-200 rounded font-semibold text-slate-900"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step="0.1"
                          value={b.periodDays || 30}
                          onChange={(e) => handleBillChange(idx, "periodDays", e.target.value)}
                          className="w-14 px-1.5 py-1 bg-white border border-slate-200 rounded text-slate-800"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={b.kwhConsumed || 0}
                          onChange={(e) => handleBillChange(idx, "kwhConsumed", e.target.value)}
                          className="w-24 px-1.5 py-1 bg-white border border-slate-200 rounded text-slate-900 font-bold"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={b.billAmount || 0}
                          onChange={(e) => handleBillChange(idx, "billAmount", e.target.value)}
                          className="w-28 px-1.5 py-1 bg-white border border-slate-200 rounded text-slate-900 font-bold"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={b.recordedMaxDemandKva || 0}
                          onChange={(e) => handleBillChange(idx, "recordedMaxDemandKva", e.target.value)}
                          className="w-18 px-1.5 py-1 bg-white border border-slate-200 rounded text-amber-700 font-bold"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={b.billedDemandKva || contractDemand}
                          onChange={(e) => handleBillChange(idx, "billedDemandKva", e.target.value)}
                          className="w-18 px-1.5 py-1 bg-white border border-slate-200 rounded text-slate-700"
                        />
                      </td>
                      <td className="py-2 px-3 text-slate-700 font-bold">{dailyUnits.toLocaleString()}</td>
                      <td className="py-2 px-3 text-blue-700 font-bold">{loadKw} kW</td>
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveBill(idx)}
                          disabled={bills.length <= 1}
                          className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30 transition-colors"
                          title="Remove Month"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quick Presets Picker (Quick Mode) */}
      {entryMode === "quick" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Calculator className="w-4 h-4 text-blue-600" />
              Select Average Monthly Bill Bracket (Approx Consumption Guide)
            </h3>
            <p className="text-xs text-slate-500">
              Select the facility's typical monthly DISCOM bill to instantly look up calibrated daily
              units, average running load, and indicative BESS/Solar capacities.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {AVERAGE_BILL_PRESETS.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedPresetIdx(idx)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  selectedPresetIdx === idx
                    ? "bg-blue-50/80 border-blue-400 shadow-xs ring-1 ring-blue-300"
                    : "bg-white border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900">{p.label}</span>
                  {selectedPresetIdx === idx && (
                    <CheckCircle2 className="w-4 h-4 text-blue-600" />
                  )}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] font-mono">
                  <div>
                    <span className="text-slate-400 block text-[9px] uppercase font-sans">
                      Daily Units
                    </span>
                    <span className="font-bold text-slate-800">{p.dailyKwh} kWh/d</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9px] uppercase font-sans">
                      Avg Load
                    </span>
                    <span className="font-bold text-blue-700">{p.avgKw} kW</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9px] uppercase font-sans">
                      Peak Spike
                    </span>
                    <span className="font-bold text-amber-700">{p.peakKw} kW</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9px] uppercase font-sans">
                      BESS / Solar
                    </span>
                    <span className="font-bold text-emerald-700">
                      {p.bessKwh}kWh / {p.solarKwp}kWp
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Analysis Results: 4 Primary KPI Hero Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Card 1: Daily Units & Avg Load */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Daily Consumption</span>
            <Zap className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900">
            {analysis.avgDailyKwh.toLocaleString()}{" "}
            <span className="text-xs font-sans font-medium text-slate-500">kWh/day</span>
          </div>
          <div className="text-xs text-blue-700 font-bold pt-1 border-t border-slate-100 flex items-center justify-between">
            <span>Avg Facility Load:</span>
            <span className="font-mono">{analysis.avgLoadKw} kW</span>
          </div>
          <div className="text-[10px] text-slate-400">
            Daytime: ~{analysis.estDaytimeLoadKw} kW | Night Base: ~{analysis.estNightBaseLoadKw} kW
          </div>
        </div>

        {/* Card 2: Peak Demand vs Contract */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Recorded Peak Demand</span>
            <TrendingDown className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black font-mono text-amber-600">
            {formatKva(analysis.recordedPeakDemandKva)}
          </div>
          <div className="text-xs text-slate-600 font-semibold pt-1 border-t border-slate-100 flex items-center justify-between">
            <span>Billed Contract Demand:</span>
            <span className="font-mono">{analysis.contractDemandKva} kVA</span>
          </div>
          <div className="text-[10px] text-slate-400">
            Billed demand utilization:{" "}
            {analysis.contractDemandKva > 0
              ? `${Math.round((analysis.recordedPeakDemandKva / analysis.contractDemandKva) * 100)}%`
              : "100%"}
          </div>
        </div>

        {/* Card 3: Unused Demand Penalty Waste */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Unused Demand Waste</span>
            <AlertCircle className="w-4 h-4 text-red-500" />
          </div>
          <div className="text-2xl font-black font-mono text-red-600">
            ₹{analysis.monthlyUnusedDemandSpend.toLocaleString("en-IN")}{" "}
            <span className="text-xs font-sans font-medium text-slate-500">/mo</span>
          </div>
          <div className="text-xs text-red-700 font-semibold pt-1 border-t border-slate-100 flex items-center justify-between">
            <span>Annual Wasted Spend:</span>
            <span className="font-mono">₹{(analysis.annualUnusedDemandWaste / 100000).toFixed(2)} L/yr</span>
          </div>
          <div className="text-[10px] text-slate-400">
            Paying for {analysis.avgUnusedDemandKva} kVA never utilized (@ ₹{ratePerKva}/kVA)
          </div>
        </div>

        {/* Card 4: Effective All-In Tariff */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Blended Tariff Cost</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black font-mono text-emerald-700">
            ₹{analysis.avgBlendedTariffPerKwh}{" "}
            <span className="text-xs font-sans font-medium text-slate-500">/kWh</span>
          </div>
          <div className="text-xs text-slate-700 font-semibold pt-1 border-t border-slate-100 flex items-center justify-between">
            <span>Avg Monthly Spend:</span>
            <span className="font-mono font-bold">₹{(analysis.avgMonthlySpend / 100000).toFixed(2)} Lakhs</span>
          </div>
          <div className="text-[10px] text-slate-400">
            Includes demand charges + energy tariff + statutory duties
          </div>
        </div>
      </div>

      {/* Indicative Sizing Recommendations (Solar & BESS) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Bill-Derived Indicative Sizing Envelope</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Based on the facility's {analysis.avgDailyKwh.toLocaleString()} kWh/day consumption and{" "}
              {analysis.recordedPeakDemandKva} kVA peak demand profile.
            </p>
          </div>
          <span className="text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            Target Envelope
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Solar Recommendation Card */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-50/50 via-white to-amber-50/20 border border-amber-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Sun className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Recommended Solar Capacity</h4>
                  <span className="text-[10px] text-slate-500">Sized to daytime consumption</span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xl font-black font-mono text-amber-700">
                  {analysis.indicativeSizing.solarRecommendedKwp} kWp
                </span>
                <span className="text-[10px] text-slate-400 block">
                  Range: {analysis.indicativeSizing.solarMinKwp}–{analysis.indicativeSizing.solarMaxKwp} kWp
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 bg-white rounded-xl border border-amber-100">
                <span className="text-[10px] font-sans font-semibold text-slate-500 block uppercase">
                  Daily Solar Yield
                </span>
                <span className="font-bold text-slate-800 text-sm">
                  ~{analysis.indicativeSizing.solarEstDailyGenKwh.toLocaleString()} kWh/d
                </span>
                <span className="text-[9px] text-slate-400 block font-sans mt-0.5">
                  Offsets ~75% of daytime demand
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-amber-100">
                <span className="text-[10px] font-sans font-semibold text-slate-500 block uppercase">
                  Roof Space Required
                </span>
                <span className="font-bold text-slate-800 text-sm">
                  ~{analysis.indicativeSizing.solarRoofAreaReqSqFt.toLocaleString()} sq.ft
                </span>
                <span className="text-[9px] text-slate-400 block font-sans mt-0.5">
                  RCC roof or industrial sheds
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-amber-100 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-600 font-sans">Est. Direct Solar Savings:</span>
              <span className="text-emerald-700 font-mono">
                +₹{(analysis.indicativeSizing.estAnnualSolarSavings / 100000).toFixed(2)} Lakhs/yr
              </span>
            </div>
          </div>

          {/* BESS Recommendation Card */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-blue-50/50 via-white to-blue-50/20 border border-blue-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Battery className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Recommended BESS Configuration</h4>
                  <span className="text-[10px] text-slate-500">Peak shaving + critical backup</span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xl font-black font-mono text-blue-700">
                  {analysis.indicativeSizing.bessRecommendedKwh} kWh
                </span>
                <span className="text-[10px] text-slate-400 block">
                  PCS: {analysis.indicativeSizing.bessPcsKw} kW bidirectional
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 bg-white rounded-xl border border-blue-100">
                <span className="text-[10px] font-sans font-semibold text-slate-500 block uppercase">
                  Demand Shaving Target
                </span>
                <span className="font-bold text-slate-800 text-sm">
                  {Math.max(0, analysis.recordedPeakDemandKva - analysis.estDaytimeLoadKw)} kVA
                </span>
                <span className="text-[9px] text-slate-400 block font-sans mt-0.5">
                  Eliminates peak tariff penalties
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-blue-100">
                <span className="text-[10px] font-sans font-semibold text-slate-500 block uppercase">
                  Critical Autonomy
                </span>
                <span className="font-bold text-slate-800 text-sm">
                  {analysis.indicativeSizing.bessDeliveredBackupHours.toFixed(1)} Hours
                </span>
                <span className="text-[9px] text-slate-400 block font-sans mt-0.5">
                  Zero-flicker UPS protection
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-blue-100 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-600 font-sans">Est. Demand & Tariff Savings:</span>
              <span className="text-emerald-700 font-mono">
                +₹{(analysis.indicativeSizing.estAnnualDemandSavings / 100000).toFixed(2)} Lakhs/yr
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Auto-Generated Stage 2 Site Survey Checklist */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600" />
              <span>Targeted On-Site Survey Checklist (Auto-Generated)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              The surveyor no longer needs to count individual light bulbs or appliances. Focus on these
              5 targeted physical validation points.
            </p>
          </div>
          <span className="text-[11px] font-bold text-slate-500">
            5 Targeted Physical Checks
          </span>
        </div>

        <div className="space-y-3">
          {analysis.checklist.map((item, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 flex items-start gap-3 transition-colors"
            >
              <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-800 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900">{item.title}</h4>
                  <span className="text-[10px] font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {item.targetMetric}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{item.guidance}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Action Navigation Footer */}
      <div className="p-5 bg-white rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Ready to Validate On-Site?
          </h4>
          <p className="text-xs text-slate-500">
            Pre-populate the site survey with the bill analysis metrics and proceed to physical validation.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleProceed}
            className="w-full sm:w-auto px-6 py-2.5 bg-brand-brightblue hover:bg-brand-blue text-white font-bold text-xs rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Proceed to Stage 2: Targeted Site Survey</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
