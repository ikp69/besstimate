"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import type { BillAnalysisResult, BillEntry } from "@/lib/types";
import {
  analyzeElectricityBills,
  AVERAGE_BILL_PRESETS,
  DEFAULT_DEMAND_CHARGE_RATE,
  type MonthlyBillRecord,
} from "@/lib/shared/bill-analyzer";
import { computeAutoPopulation } from "@/lib/shared/bill-auto-populate";
import { formatInrLakhs, formatKw } from "@/lib/formatters";
import { useAutosaveStatus } from "../layout";
import {
  PageHeader,
  WhyThisMatters,
} from "@/components/besstimate";
import {
  MonthlyInsightsTable,
  LoadProfileTable,
  KeyObservations,
} from "@/components/bill-analysis";
import {
  FileText,
  Zap,
  TrendingDown,
  Sun,
  Battery,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Plus,
  Trash2,
  DollarSign,
} from "lucide-react";

export default function BillAnalysisStep() {
  const pathname = usePathname();
  const router = useRouter();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData, updateSurveySections, isMounted } = useSurveys();
  const record = getSurvey(surveyId);
  const { notifySaving, notifySaved, notifyError } = useAutosaveStatus();

  // 404 Guard
  if (isMounted && !record) {
    return (
      <div className="max-w-md mx-auto my-12 bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 font-black text-xl flex items-center justify-center mx-auto border border-red-100">
          404
        </div>
        <h2 className="text-xl font-bold text-slate-900">Survey Not Found</h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          The requested survey ID <code className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded font-mono font-semibold">{surveyId}</code> does not exist or has been removed.
        </p>
        <div className="pt-2">
          <a
            href="/"
            className="inline-block w-full py-2.5 px-4 bg-brand-navy hover:bg-brand-navy/90 text-white font-bold text-xs rounded-xl shadow-sm transition-colors"
          >
            ← Return to Portal
          </a>
        </div>
      </div>
    );
  }

  // Convert existing BillEntry[] to MonthlyBillRecord[]
  const existingBills: MonthlyBillRecord[] = (record?.bills || []).map((b: any) => ({
    month: b.billMonth || "",
    periodDays: b.periodDays && Number(b.periodDays) > 0 ? Number(b.periodDays) : 30,
    kwhConsumed: Number(b.kwhConsumed) || 0,
    kvahConsumed: b.kvahConsumed != null ? Number(b.kvahConsumed) : undefined,
    billAmount: Number(b.billAmount) || 0,
    recordedMaxDemandKva: Number(b.maxDemandKva) || 0,
    billedDemandKva: b.billedDemandKva != null ? Number(b.billedDemandKva) : Number(b.maxDemandKva) || 0,
  }));

  const [entryMode, setEntryMode] = useState<"detailed" | "quick">(
    record?.billAnalysis?.analysisMode === "quick" ? "quick" : "detailed"
  );
  const [bills, setBills] = useState<MonthlyBillRecord[]>(
    existingBills.length > 0 ? existingBills : []
  );
  const [contractDemand, setContractDemand] = useState<number>(
    record?.billAnalysis?.contractDemandKva || record?.electrical?.contractDemandKva || 0
  );
  const [ratePerKva, setRatePerKva] = useState<number>(
    record?.billAnalysis?.demandChargeRatePerKva || DEFAULT_DEMAND_CHARGE_RATE
  );
  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number>(2);

  // Track user edits so we don't overwrite dirty user edits during typing
  const hasUserEditedRef = useRef(false);
  const lastSurveyIdRef = useRef<string>(surveyId);

  // Synchronize state when record loads from API / database or changes
  useEffect(() => {
    if (!record) return;

    if (lastSurveyIdRef.current !== surveyId) {
      lastSurveyIdRef.current = surveyId;
      hasUserEditedRef.current = false;
    }

    const serverBills = record.bills || [];
    const serverCd =
      record.billAnalysis?.contractDemandKva ||
      record.electrical?.contractDemandKva ||
      0;
    const serverRate =
      record.billAnalysis?.demandChargeRatePerKva ||
      DEFAULT_DEMAND_CHARGE_RATE;
    const serverMode = record.billAnalysis?.analysisMode || "detailed";

    // Synchronize if:
    // 1) The user hasn't made local edits yet
    // 2) OR local bills is empty while survey record has bills
    // 3) OR local contractDemand is 0 while survey record has contractDemand
    const shouldSyncBills = !hasUserEditedRef.current || (bills.length === 0 && serverBills.length > 0);
    const shouldSyncCd = !hasUserEditedRef.current || (contractDemand === 0 && serverCd > 0);
    const shouldSyncRate = !hasUserEditedRef.current || (ratePerKva === DEFAULT_DEMAND_CHARGE_RATE && serverRate > 0 && serverRate !== DEFAULT_DEMAND_CHARGE_RATE);

    if (shouldSyncBills && serverBills.length > 0) {
      const mappedBills: MonthlyBillRecord[] = serverBills.map((b: any) => ({
        month: b.billMonth || "",
        periodDays: b.periodDays && Number(b.periodDays) > 0 ? Number(b.periodDays) : 30,
        kwhConsumed: Number(b.kwhConsumed) || 0,
        kvahConsumed: b.kvahConsumed != null ? Number(b.kvahConsumed) : undefined,
        billAmount: Number(b.billAmount) || 0,
        recordedMaxDemandKva: Number(b.maxDemandKva) || 0,
        billedDemandKva: b.billedDemandKva != null ? Number(b.billedDemandKva) : Number(b.maxDemandKva) || 0,
      }));
      setBills(mappedBills);
    }

    if (shouldSyncCd && serverCd > 0) {
      setContractDemand(Number(serverCd));
    }

    if (shouldSyncRate && serverRate > 0) {
      setRatePerKva(Number(serverRate));
    }

    if (!hasUserEditedRef.current && serverMode) {
      setEntryMode(serverMode as any);
    }
  }, [record, surveyId]);

  // Add/Remove/Update Bills
  const handleAddBill = useCallback(() => {
    hasUserEditedRef.current = true;
    const nextMonthNum = bills.length + 1;
    const newMonth = `2026-${nextMonthNum.toString().padStart(2, "0")}`;
    setBills((prev) => [
      ...prev,
      {
        month: newMonth,
        periodDays: 30,
        kwhConsumed: 30000,
        billAmount: 330000,
        recordedMaxDemandKva: 100,
        billedDemandKva: contractDemand,
      },
    ]);
  }, [contractDemand]);

  const handleRemoveBill = useCallback((idx: number) => {
    hasUserEditedRef.current = true;
    setBills((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const handleBillChange = useCallback((idx: number, field: keyof MonthlyBillRecord, val: any) => {
    hasUserEditedRef.current = true;
    setBills((prev) =>
      prev.map((b, i) => (i === idx ? { ...b, [field]: Number(val) || val } : b))
    );
  }, []);

  // Run Analysis
  const analysis = useMemo(() => {
    // Require Contract Demand for analysis
    if (!contractDemand || contractDemand === 0) {
      return {
        billCount: 0,
        totalKwh: 0,
        totalBillSpend: 0,
        avgMonthlyKwh: 0,
        avgMonthlySpend: 0,
        avgBlendedTariffPerKwh: 0,
        avgDailyKwh: 0,
        avgLoadKw: 0,
        estDaytimeLoadKw: 0,
        estNightBaseLoadKw: 0,
        recordedPeakDemandKva: 0,
        contractDemandKva: 0,
        avgBilledDemandKva: 0,
        avgUnusedDemandKva: 0,
        monthlyUnusedDemandSpend: 0,
        annualUnusedDemandWaste: 0,
        indicativeSizing: {
          solarMinKwp: 0,
          solarRecommendedKwp: 0,
          solarMaxKwp: 0,
          solarEstDailyGenKwh: 0,
          solarEstAnnualGenKwh: 0,
          solarRoofAreaReqSqFt: 0,
          bessMinKwh: 0,
          bessRecommendedKwh: 0,
          bessMaxKwh: 0,
          bessPcsKw: 0,
          bessDeliveredBackupHours: 0,
          estAnnualSolarSavings: 0,
          estAnnualDemandSavings: 0,
          estAnnualTotalSavings: 0,
        },
      };
    }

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

  // Accept & Auto-Fill Survey
  const handleAcceptAndProceed = useCallback(() => {
    notifySaving();
    try {
      // 1. Save bill analysis results
      const billAnalysisResult: BillAnalysisResult = {
        id: record.billAnalysis?.id || `ba-${surveyId}`,
        surveyId,
        analysisMode: entryMode,
        billCount: analysis.billCount,
        totalKwh: analysis.totalKwh,
        totalBillSpend: analysis.totalBillSpend,
        avgMonthlyKwh: analysis.avgMonthlyKwh,
        avgMonthlySpend: analysis.avgMonthlySpend,
        avgBlendedTariffPerKwh: analysis.avgBlendedTariffPerKwh,
        avgDailyKwh: analysis.avgDailyKwh,
        avgLoadKw: analysis.avgLoadKw,
        estDaytimeLoadKw: analysis.estDaytimeLoadKw,
        estNightBaseLoadKw: analysis.estNightBaseLoadKw,
        recordedPeakDemandKva: analysis.recordedPeakDemandKva,
        contractDemandKva: contractDemand,  // Use user-provided contract demand
        avgBilledDemandKva: analysis.avgBilledDemandKva,
        avgUnusedDemandKva: analysis.avgUnusedDemandKva,
        monthlyUnusedDemandSpend: analysis.monthlyUnusedDemandSpend,
        annualUnusedDemandWaste: analysis.annualUnusedDemandWaste,
        demandChargeRatePerKva: ratePerKva,  // Store the rate used
        solarMinKwp: analysis.indicativeSizing.solarMinKwp,
        solarRecommendedKwp: analysis.indicativeSizing.solarRecommendedKwp,
        solarMaxKwp: analysis.indicativeSizing.solarMaxKwp,
        solarEstDailyGenKwh: analysis.indicativeSizing.solarEstDailyGenKwh,
        solarEstAnnualGenKwh: analysis.indicativeSizing.solarEstAnnualGenKwh,
        solarRoofAreaReqSqFt: analysis.indicativeSizing.solarRoofAreaReqSqFt,
        bessMinKwh: analysis.indicativeSizing.bessMinKwh,
        bessRecommendedKwh: analysis.indicativeSizing.bessRecommendedKwh,
        bessMaxKwh: analysis.indicativeSizing.bessMaxKwh,
        bessPcsKw: analysis.indicativeSizing.bessPcsKw,
        bessDeliveredBackupHours: analysis.indicativeSizing.bessDeliveredBackupHours,
        estAnnualSolarSavings: analysis.indicativeSizing.estAnnualSolarSavings,
        estAnnualDemandSavings: analysis.indicativeSizing.estAnnualDemandSavings,
        estAnnualTotalSavings: analysis.indicativeSizing.estAnnualTotalSavings,
        autoPopulatedFields: {
          contractDemandKva: true,
          sanctionedLoadKw: true,
          connectionType: false,
          energyChargePerKwh: true,
          demandChargePerKva: true,
          recommendedBackupHours: true,
        },
      };

      // 2. Compute auto-population
      const autoPopulation = computeAutoPopulation(billAnalysisResult);

      // 3. Update all affected sections atomically
      updateSurveySections(surveyId, {
        billAnalysis: billAnalysisResult,
        electrical: {
          ...record.electrical,
          ...autoPopulation.electrical,
        },
        tariff: {
          ...record.tariff,
          ...autoPopulation.tariff,
        },
        backupReq: {
          ...record.backupReq,
          ...autoPopulation.backupReq,
        },
        bills: bills.map((b, idx) => ({
          id: `bill-${surveyId}-${idx + 1}`,
          surveyId,
          billMonth: b.month,
          periodDays: b.periodDays,
          kwhConsumed: b.kwhConsumed,
          kvahConsumed: b.kvahConsumed,
          billAmount: b.billAmount,
          maxDemandKva: b.recordedMaxDemandKva,
          billedDemandKva: b.billedDemandKva,
        })) as BillEntry[],
      });

      notifySaved();
      
      // Navigate to next step (electrical) - auto-populated fields from bill analysis
      router.push(`/survey/${surveyId}/electrical`);
    } catch (error) {
      console.error("Failed to save bill analysis:", error);
      notifyError();
    }
  }, [surveyId, record, bills, entryMode, analysis, contractDemand, ratePerKva, updateSurveySections, notifySaving, notifySaved, notifyError, router]);

  // Auto-save bill analysis when data changes (triggered by layout's "Save & Next" or user edit)
  useEffect(() => {
    // Only auto-save if user made edits and we have valid data
    if (!hasUserEditedRef.current || !contractDemand || contractDemand === 0 || analysis.billCount === 0) {
      return;
    }

    const timeoutId = setTimeout(() => {
      notifySaving();
      try {
        const billAnalysisResult: BillAnalysisResult = {
          id: record.billAnalysis?.id || `ba-${surveyId}`,
          surveyId,
          analysisMode: entryMode,
          billCount: analysis.billCount,
          totalKwh: analysis.totalKwh,
          totalBillSpend: analysis.totalBillSpend,
          avgMonthlyKwh: analysis.avgMonthlyKwh,
          avgMonthlySpend: analysis.avgMonthlySpend,
          avgBlendedTariffPerKwh: analysis.avgBlendedTariffPerKwh,
          avgDailyKwh: analysis.avgDailyKwh,
          avgLoadKw: analysis.avgLoadKw,
          estDaytimeLoadKw: analysis.estDaytimeLoadKw,
          estNightBaseLoadKw: analysis.estNightBaseLoadKw,
          recordedPeakDemandKva: analysis.recordedPeakDemandKva,
          contractDemandKva: contractDemand,
          avgBilledDemandKva: analysis.avgBilledDemandKva,
          avgUnusedDemandKva: analysis.avgUnusedDemandKva,
          monthlyUnusedDemandSpend: analysis.monthlyUnusedDemandSpend,
          annualUnusedDemandWaste: analysis.annualUnusedDemandWaste,
          demandChargeRatePerKva: ratePerKva,
          solarMinKwp: analysis.indicativeSizing.solarMinKwp,
          solarRecommendedKwp: analysis.indicativeSizing.solarRecommendedKwp,
          solarMaxKwp: analysis.indicativeSizing.solarMaxKwp,
          solarEstDailyGenKwh: analysis.indicativeSizing.solarEstDailyGenKwh,
          solarEstAnnualGenKwh: analysis.indicativeSizing.solarEstAnnualGenKwh,
          solarRoofAreaReqSqFt: analysis.indicativeSizing.solarRoofAreaReqSqFt,
          bessMinKwh: analysis.indicativeSizing.bessMinKwh,
          bessRecommendedKwh: analysis.indicativeSizing.bessRecommendedKwh,
          bessMaxKwh: analysis.indicativeSizing.bessMaxKwh,
          bessPcsKw: analysis.indicativeSizing.bessPcsKw,
          bessDeliveredBackupHours: analysis.indicativeSizing.bessDeliveredBackupHours,
          estAnnualSolarSavings: analysis.indicativeSizing.estAnnualSolarSavings,
          estAnnualDemandSavings: analysis.indicativeSizing.estAnnualDemandSavings,
          estAnnualTotalSavings: analysis.indicativeSizing.estAnnualTotalSavings,
          autoPopulatedFields: {
            contractDemandKva: true,
            sanctionedLoadKw: true,
            connectionType: false,
            energyChargePerKwh: true,
            demandChargePerKva: true,
            recommendedBackupHours: true,
          },
        };

        const autoPopulation = computeAutoPopulation(billAnalysisResult);

        updateSurveySections(surveyId, {
          billAnalysis: billAnalysisResult,
          electrical: {
            ...record.electrical,
            ...autoPopulation.electrical,
          },
          tariff: {
            ...record.tariff,
            ...autoPopulation.tariff,
          },
          backupReq: {
            ...record.backupReq,
            ...autoPopulation.backupReq,
          },
          bills: bills.map((b, idx) => ({
            id: `bill-${surveyId}-${idx + 1}`,
            surveyId,
            billMonth: b.month,
            periodDays: b.periodDays,
            kwhConsumed: b.kwhConsumed,
            kvahConsumed: b.kvahConsumed,
            billAmount: b.billAmount,
            maxDemandKva: b.recordedMaxDemandKva,
            billedDemandKva: b.billedDemandKva,
          })) as BillEntry[],
        });

        notifySaved();
      } catch (error) {
        console.error("Failed to auto-save bill analysis:", error);
        notifyError();
      }
    }, 1000); // Debounce: save 1 second after last change

    return () => clearTimeout(timeoutId);
  }, [bills, contractDemand, ratePerKva, entryMode, analysis, surveyId, record, updateSurveySections, notifySaving, notifySaved, notifyError]);

  return (
    <div className="space-y-5">
      <PageHeader
        icon="⚡"
        title="Electricity Bill Analysis"
        description="Analyze historical electricity bills to derive baseline consumption, peak demand patterns, and indicative BESS/Solar sizing."
      />

      <WhyThisMatters>
        Starting with audited DISCOM bills provides regulatory-grade proof of consumption and auto-fills 40% of downstream survey fields. 
        This desk analysis happens before site visit, giving instant feasibility verdict and ballpark ROI estimates.
      </WhyThisMatters>

      {/* Contract Demand & Demand Charge Inputs (REQUIRED for Analysis) */}
      <div className="bg-white rounded-xl border-2 border-blue-200 p-5 shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <span className="text-base">📋</span>
            Contract Demand & Billing Parameters
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Required for accurate bill analysis calculations. Find these on page 1 of your HT electricity bill.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              Contract Demand <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <input
                type="number"
                min="0"
                step="1"
                value={contractDemand || ""}
                onChange={(e) => {
                  hasUserEditedRef.current = true;
                  setContractDemand(e.target.value === "" ? 0 : parseFloat(e.target.value));
                }}
                className={`w-full px-3 py-2 pr-12 border rounded-lg text-sm font-bold transition-colors ${
                  !contractDemand || contractDemand === 0
                    ? "border-red-300 bg-red-50 text-slate-900 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                    : "border-slate-300 bg-white text-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                }`}
                placeholder="e.g. 200"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                kVA
              </span>
            </div>
            {(!contractDemand || contractDemand === 0) && (
              <p className="text-xs text-red-600 font-medium">
                ⚠️ Contract Demand is required for bill analysis calculations
              </p>
            )}
            <p className="text-[10px] text-slate-500 leading-relaxed">
              💡 This is the sanctioned maximum demand in kVA stated on your HT electricity bill. 
              It's the primary driver for BESS peak shaving calculations.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              Demand Charge Rate (Optional)
            </label>
            <div className="relative">
              <input
                type="number"
                min="0"
                step="1"
                value={ratePerKva || ""}
                onChange={(e) => {
                  hasUserEditedRef.current = true;
                  setRatePerKva(e.target.value === "" ? DEFAULT_DEMAND_CHARGE_RATE : parseFloat(e.target.value));
                }}
                className="w-full px-3 py-2 pr-16 border border-slate-300 rounded-lg text-sm font-bold bg-white text-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                placeholder={`Default: ${DEFAULT_DEMAND_CHARGE_RATE}`}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                ₹/kVA
              </span>
            </div>
            <p className="text-[10px] text-slate-500 leading-relaxed">
              💡 Monthly demand charge rate from your tariff schedule. Used to calculate unused demand waste.
              Leave blank to use default rate.
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              hasUserEditedRef.current = true;
              setEntryMode("detailed");
            }}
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
            onClick={() => {
              hasUserEditedRef.current = true;
              setEntryMode("quick");
            }}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              entryMode === "quick"
                ? "bg-white text-slate-900 font-bold shadow-xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Mode B: Quick Estimate Brackets
          </button>
        </div>
      </div>

      {/* Detailed Bills Table */}
      {entryMode === "detailed" && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-blue-600" />
                Monthly Electricity Bills
              </h3>
              <p className="text-xs text-slate-500">Enter 6-12 months of historical bills</p>
            </div>

            <button
              type="button"
              onClick={handleAddBill}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Month
            </button>
          </div>

          {bills.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm font-medium">No bills entered yet</p>
              <p className="text-xs mt-1">Click "Add Month" to begin</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                    <th className="py-2.5 px-3">Month</th>
                    <th className="py-2.5 px-3">Days</th>
                    <th className="py-2.5 px-3">Energy (kWh)</th>
                    <th className="py-2.5 px-3">Bill Amount (₹)</th>
                    <th className="py-2.5 px-3">Peak (kVA)</th>
                    <th className="py-2.5 px-3">Daily kWh</th>
                    <th className="py-2.5 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                  {bills.map((b, idx) => {
                    const days = b.periodDays && b.periodDays > 0 ? b.periodDays : 30;
                    const dailyUnits = Math.round((b.kwhConsumed || 0) / days);

                    return (
                      <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2 px-3 font-sans">
                          <input
                            type="text"
                            value={b.month}
                            onChange={(e) => handleBillChange(idx, "month", e.target.value)}
                            className="w-24 px-1.5 py-1 bg-white border border-slate-200 rounded font-semibold text-slate-900 text-xs"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="0.1"
                            value={b.periodDays || 30}
                            onChange={(e) => handleBillChange(idx, "periodDays", e.target.value)}
                            className="w-16 px-1.5 py-1 bg-white border border-slate-200 rounded text-slate-800 text-xs"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            value={b.kwhConsumed || 0}
                            onChange={(e) => handleBillChange(idx, "kwhConsumed", e.target.value)}
                            className="w-24 px-1.5 py-1 bg-white border border-slate-200 rounded text-slate-900 font-bold text-xs"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            value={b.billAmount || 0}
                            onChange={(e) => handleBillChange(idx, "billAmount", e.target.value)}
                            className="w-28 px-1.5 py-1 bg-white border border-slate-200 rounded text-slate-900 font-bold text-xs"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            value={b.recordedMaxDemandKva || 0}
                            onChange={(e) => handleBillChange(idx, "recordedMaxDemandKva", e.target.value)}
                            className="w-20 px-1.5 py-1 bg-white border border-slate-200 rounded text-amber-700 font-bold text-xs"
                          />
                        </td>
                        <td className="py-2 px-3 text-slate-700 font-bold">{dailyUnits.toLocaleString()}</td>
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
          )}
        </div>
      )}

      {/* Quick Brackets Mode */}
      {entryMode === "quick" && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-blue-600" />
              Quick Estimate Brackets
            </h3>
            <p className="text-xs text-slate-500">Select typical monthly bill range</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {AVERAGE_BILL_PRESETS.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  hasUserEditedRef.current = true;
                  setSelectedPresetIdx(idx);
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  selectedPresetIdx === idx
                    ? "bg-blue-50 border-blue-400 shadow-xs ring-1 ring-blue-300"
                    : "bg-white border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900">{p.label}</span>
                  {selectedPresetIdx === idx && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
                </div>
                <div className="mt-2 text-[10px] font-mono text-slate-600">
                  Daily: {p.dailyKwh} kWh/d • Peak: {p.peakKw} kW
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Analysis Results: 4 KPI Cards */}
      {analysis.billCount > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Daily Consumption</div>
              <div className="text-2xl font-black font-mono text-slate-900">
                {analysis.avgDailyKwh.toLocaleString()}
                <span className="text-xs font-sans font-medium text-slate-500 ml-1">kWh/d</span>
              </div>
              <div className="text-xs text-blue-700 font-bold mt-1">Avg Load: {formatKw(analysis.avgLoadKw)}</div>
            </div>

            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Peak Demand</div>
              <div className="text-2xl font-black font-mono text-amber-600">
                {Math.round(analysis.recordedPeakDemandKva)} kVA
              </div>
              <div className="text-xs text-slate-600 font-semibold mt-1">
                Contract: {analysis.contractDemandKva} kVA
              </div>
            </div>

            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Unused Demand Waste</div>
              <div className="text-2xl font-black font-mono text-red-600">
                {formatInrLakhs(analysis.monthlyUnusedDemandSpend)}
                <span className="text-xs font-sans font-medium text-slate-500 ml-1">/mo</span>
              </div>
              <div className="text-xs text-red-700 font-semibold mt-1">
                Annual: {formatInrLakhs(analysis.annualUnusedDemandWaste)}/yr
              </div>
            </div>

            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Blended Tariff</div>
              <div className="text-2xl font-black font-mono text-emerald-700">
                ₹{analysis.avgBlendedTariffPerKwh}
                <span className="text-xs font-sans font-medium text-slate-500 ml-1">/kWh</span>
              </div>
              <div className="text-xs text-slate-700 font-semibold mt-1">
                Monthly: {formatInrLakhs(analysis.avgMonthlySpend)}
              </div>
            </div>
          </div>

          {/* NEW: Enhanced Bill Analysis Components */}
          {bills.length > 0 && contractDemand > 0 && (
            <>
              {/* Month-on-Month Insights */}
              <MonthlyInsightsTable 
                bills={bills} 
                contractDemandKva={contractDemand} 
              />

              {/* Load Profile Analysis */}
              <LoadProfileTable 
                bills={bills} 
                contractDemandKva={contractDemand} 
              />

              {/* Key Observations & Estimates */}
              <KeyObservations 
                bills={bills} 
                contractDemandKva={contractDemand}
                demandChargeRate={ratePerKva}
              />
            </>
          )}

          {/* Sizing Recommendations */}
          <div className="bg-gradient-to-br from-blue-50 via-white to-emerald-50 rounded-2xl border-2 border-blue-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-500" />
                  Indicative Sizing Envelope
                </h3>
                <p className="text-xs text-slate-600 mt-1">Pre-sized from bill analysis (verified on-site in following steps)</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Solar Card */}
              <div className="p-4 rounded-xl bg-white border border-amber-200 space-y-3">
                <div className="flex items-center gap-2">
                  <Sun className="w-5 h-5 text-amber-600" />
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Solar Recommendation</h4>
                    <p className="text-[10px] text-slate-500">Daytime consumption offset</p>
                  </div>
                </div>
                <div className="text-2xl font-black font-mono text-amber-700">
                  {analysis.indicativeSizing.solarRecommendedKwp} kWp
                </div>
                <div className="text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Daily Generation:</span>
                    <span className="font-bold">{analysis.indicativeSizing.solarEstDailyGenKwh} kWh/d</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Est. Savings:</span>
                    <span className="font-bold text-emerald-700">
                      {formatInrLakhs(analysis.indicativeSizing.estAnnualSolarSavings)}/yr
                    </span>
                  </div>
                </div>
              </div>

              {/* BESS Card */}
              <div className="p-4 rounded-xl bg-white border border-blue-200 space-y-3">
                <div className="flex items-center gap-2">
                  <Battery className="w-5 h-5 text-blue-600" />
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">BESS Recommendation</h4>
                    <p className="text-[10px] text-slate-500">Peak shaving + backup</p>
                  </div>
                </div>
                <div className="text-2xl font-black font-mono text-blue-700">
                  {analysis.indicativeSizing.bessRecommendedKwh} kWh
                </div>
                <div className="text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600">PCS Power:</span>
                    <span className="font-bold">{analysis.indicativeSizing.bessPcsKw} kW</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Est. Savings:</span>
                    <span className="font-bold text-emerald-700">
                      {formatInrLakhs(analysis.indicativeSizing.estAnnualDemandSavings)}/yr
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Total Savings */}
            <div className="mt-4 p-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider opacity-90">Combined Annual Savings Potential</div>
                  <div className="text-3xl font-black font-mono mt-1">
                    {formatInrLakhs(analysis.indicativeSizing.estAnnualTotalSavings)}/year
                  </div>
                </div>
                <DollarSign className="w-12 h-12 opacity-20" />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
