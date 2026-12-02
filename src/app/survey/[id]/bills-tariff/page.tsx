"use client";

import { useState, useCallback, useMemo } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useSurveys } from "@/lib/survey-context";
import type { BillEntry, TodSlab } from "@/lib/types";
import { AppIcon } from "@/components/Icon";
import { PageHeader, SectionCard, FormField, ConfirmationModal } from "@/components/besstimate";
import { StateTariffPresetPicker } from "@/components/besstimate/StateTariffPresetPicker";
import { formatInrLakhs, formatKva } from "@/lib/formatters";
import { analyzeElectricityBills } from "@/lib/shared/bill-analyzer";
import { Zap, Sun, Battery, Sparkles, AlertCircle, ArrowRight } from "lucide-react";
import { useAutosaveStatus } from "../layout";
import { isFieldAutoPopulated, getAutoPopulationMessage } from "@/lib/shared/bill-auto-populate";

/**
 * Auto-Population Badge Component
 * Displays when a field was pre-filled from bill analysis
 */
function AutoPopBadge({ show, fieldKey }: { show: boolean; fieldKey: "energyChargePerKwh" | "demandChargePerKva" }) {
  if (!show) return null;
  
  return (
    <div className="flex items-center gap-1.5 mt-1.5 px-2 py-1 bg-blue-50 border border-blue-200 rounded-md text-[10px] text-blue-800">
      <span className="font-semibold">🔄</span>
      <span className="font-medium">{getAutoPopulationMessage(fieldKey)}</span>
    </div>
  );
}

export default function BillsTariffStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData } = useSurveys();
  const record = getSurvey(surveyId);
  const { triggerSave } = useAutosaveStatus();

  const bills: BillEntry[] = record.bills || [];
  const tariff = record.tariff || {
    id: "tariff-1",
    surveyId,
    energyChargePerKwh: 0,
    demandChargePerKvaMonth: 0,
    pfThreshold: 0.9,
    todEnabled: false,
    todSlabs: [],
  };

  // Auto-population detection from bill analysis (for badge display)
  const recordBillAnalysis = record?.billAnalysis;
  const showEnergyChargeBadge = isFieldAutoPopulated(recordBillAnalysis, "energyChargePerKwh");
  const showDemandChargeBadge = isFieldAutoPopulated(recordBillAnalysis, "demandChargePerKva");

  const [billToDelete, setBillToDelete] = useState<string | null>(null);

  const setBills = useCallback(
    (newBills: BillEntry[]) => {
      updateSurveyData(surveyId, "bills", newBills);
      triggerSave();
    },
    [surveyId, updateSurveyData, triggerSave]
  );

  const setTariff = useCallback(
    (newTariff: any) => {
      updateSurveyData(surveyId, "tariff", newTariff);
      triggerSave();
    },
    [surveyId, updateSurveyData, triggerSave]
  );

  const contractDemandKva = record.electrical?.contractDemandKva || 400;

  const baseEnergyRate = Number(tariff.energyChargePerKwh) || 0;
  const todEnabled = tariff.todEnabled ?? (Array.isArray(tariff.todSlabs) && tariff.todSlabs.length > 0 && tariff.todSlabs.some((s: any) => Number(s.ratePerKwh) > 0));

  const defaultTemplateSlabs: TodSlab[] = [
    { name: "Night Off-Peak Concessional", startHour: 22, endHour: 6, ratePerKwh: "" as any },
    { name: "Day Normal", startHour: 6, endHour: 18, ratePerKwh: baseEnergyRate > 0 ? baseEnergyRate : ("" as any) },
    { name: "Evening Peak Surcharge", startHour: 18, endHour: 22, ratePerKwh: "" as any },
  ];

  const currentTodSlabs: TodSlab[] = (tariff.todSlabs && tariff.todSlabs.length > 0)
    ? tariff.todSlabs
    : defaultTemplateSlabs;

  // Base rate change only updates the base energy rate; manual bill rates are preserved!
  const handleBaseRateChange = (valStr: string) => {
    const newBase = valStr === "" ? ("" as any) : parseFloat(valStr);
    setTariff({
      ...tariff,
      energyChargePerKwh: newBase,
    });
  };

  const handleToggleTod = (enabled: boolean) => {
    if (enabled && (!tariff.todSlabs || tariff.todSlabs.length === 0)) {
      setTariff({
        ...tariff,
        todEnabled: true,
        todSlabs: defaultTemplateSlabs,
      });
    } else {
      setTariff({
        ...tariff,
        todEnabled: enabled,
      });
    }
  };

  const handleSlabChange = (index: number, field: keyof TodSlab, valStr: string) => {
    const updated = currentTodSlabs.map((s, idx) => {
      if (idx !== index) return s;
      if (field === "name") {
        return { ...s, name: valStr };
      }
      const numVal = valStr === "" ? ("" as any) : parseFloat(valStr);
      return { ...s, [field]: numVal };
    });

    setTariff({
      ...tariff,
      todEnabled: true,
      todSlabs: updated,
    });
  };

  const handleAddTodSlab = () => {
    const lastSlab = currentTodSlabs[currentTodSlabs.length - 1];
    const newStartHour = lastSlab ? (lastSlab.endHour % 24) : 0;
    const newEndHour = (newStartHour + 2) % 24;
    
    setTariff({
      ...tariff,
      todEnabled: true,
      todSlabs: [
        ...currentTodSlabs,
        {
          name: `Slab ${currentTodSlabs.length + 1}`,
          startHour: newStartHour,
          endHour: newEndHour,
          ratePerKwh: baseEnergyRate > 0 ? baseEnergyRate : ("" as any),
        },
      ],
    });
  };

  const handleRemoveTodSlab = (index: number) => {
    if (currentTodSlabs.length <= 1) return; // Keep at least 1 slab
    setTariff({
      ...tariff,
      todSlabs: currentTodSlabs.filter((_, idx) => idx !== index),
    });
  };

  // Optional convenience helper: fills typical DISCOM benchmark of ±12% (within 10-15% bill range)
  const handleApplyBillBenchmark = () => {
    const base = Number(tariff.energyChargePerKwh) || 0;
    if (base <= 0) return;
    const updated = currentTodSlabs.map((s, idx) => {
      if (idx === 0) return { ...s, ratePerKwh: Math.round(base * 0.88 * 100) / 100 }; // -12% rebate
      if (idx === 1) return { ...s, ratePerKwh: Math.round(base * 1.00 * 100) / 100 }; // Base
      if (idx === 2) return { ...s, ratePerKwh: Math.round(base * 1.12 * 100) / 100 }; // +12% peak
      return s;
    });
    setTariff({
      ...tariff,
      todEnabled: true,
      todSlabs: updated,
    });
  };

  const addBill = () => {
    let targetMonth: string;
    const validMonths = bills
      .map((b) => b.billMonth)
      .filter((m) => Boolean(m && m.includes("-")));

    if (validMonths.length > 0) {
      // Find the earliest month currently recorded to step backward in time (acquiring historical billing data)
      validMonths.sort((a, b) => a.localeCompare(b));
      const earliestMonth = validMonths[0];
      const [year, month] = earliestMonth.split("-").map(Number);
      let prevYear = year;
      let prevMonth = month - 1;
      if (prevMonth <= 0) {
        prevMonth = 12;
        prevYear = year - 1;
      }
      targetMonth = `${prevYear}-${prevMonth.toString().padStart(2, "0")}`;
    } else {
      const now = new Date();
      targetMonth = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, "0")}`;
    }

    setBills([
      ...bills,
      {
        id: `bill-${Date.now()}`,
        surveyId,
        billMonth: targetMonth,
        kwhConsumed: 0,
        maxDemandKva: 0,
        billAmount: 0,
        excessDemandSurchargePerKva: 750,
      },
    ]);
  };

  const confirmDeleteBill = () => {
    if (billToDelete) {
      setBills(bills.filter((b) => b.id !== billToDelete));
      setBillToDelete(null);
    }
  };

  // Calculate annual metrics from bills
  const totalAnnualKwh = bills.reduce((sum, b) => sum + (b.kwhConsumed || 0), 0);
  const avgMonthlyKwh = bills.length > 0 ? Math.round(totalAnnualKwh / bills.length) : 0;
  const maxRecordedDemandKva = bills.reduce((max, b) => Math.max(max, b.maxDemandKva || 0), 0);
  const totalAnnualSpend = bills.reduce((sum, b) => sum + (b.billAmount || 0), 0);
  const avgBlendedTariff = totalAnnualKwh > 0 ? (totalAnnualSpend / totalAnnualKwh).toFixed(2) : "0.00";

  const totalExcessSurcharges = bills.reduce((sum, b) => {
    if (b.maxDemandKva && b.maxDemandKva > contractDemandKva) {
      const excessKva = b.maxDemandKva - contractDemandKva;
      const rate = b.excessDemandSurchargePerKva || 750;
      return sum + excessKva * rate;
    }
    return sum;
  }, 0);

  const excessMonthsCount = bills.filter((b) => b.maxDemandKva && b.maxDemandKva > contractDemandKva).length;

  // Bill-First Engineering Analysis (derived from DISCOM bill analyzer engine)
  const billAnalysis = useMemo(() => {
    return analyzeElectricityBills({
      bills: bills.map((b) => ({
        month: b.billMonth,
        periodDays: 30,
        kwhConsumed: b.kwhConsumed || 0,
        billAmount: b.billAmount || 0,
        recordedMaxDemandKva: b.maxDemandKva || 0,
        billedDemandKva: contractDemandKva,
      })),
      contractDemandKva,
      demandChargeRatePerKva: Number(tariff.demandChargePerKvaMonth) || 430,
    });
  }, [bills, contractDemandKva, tariff.demandChargePerKvaMonth]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <PageHeader
        iconName="bills-tariff"
        title="Electricity Bills & Tariff Structure"
        description="Monthly billing history, peak demand charges, and utility Time-of-Day (ToD) tariff structure."
        whyItMatters="Accurate monthly bills unlock peak shaving savings estimates and Time-of-Day arbitrage potential, which form the primary financial business case for BESS investment."
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Avg Monthly Use</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {avgMonthlyKwh.toLocaleString()} <span className="text-xs font-medium text-slate-500">kWh</span>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Max Peak Demand</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">
            {formatKva(maxRecordedDemandKva)}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Annual Spend</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {formatInrLakhs(totalAnnualSpend)}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Effective Cost</div>
          <div className="text-2xl font-bold text-brand-brightblue mt-1">
            ₹{avgBlendedTariff} <span className="text-xs font-medium text-slate-500">/kWh</span>
          </div>
        </div>
      </div>

      {/* Bill-First Daily Load Profile & Sizing Breakdown Card */}
      {bills.length > 0 && (
        <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-emerald-50/60 border border-blue-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-blue-200/60 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Bill-First Daily Load Profile & Pre-Sizing Insights
                </h3>
                <p className="text-[11px] text-slate-600">
                  Calculated directly from {bills.length} recorded DISCOM bills using the Stage 1 bill desk energy analysis method.
                </p>
              </div>
            </div>

            <Link
              href="/survey/bill-analyzer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-blue-300 hover:bg-blue-50 text-blue-800 rounded-xl text-xs font-bold transition-colors shadow-2xs self-start sm:self-auto cursor-pointer"
            >
              <span>Full Stage 1 Desk Audit</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-white/90 rounded-xl border border-blue-100 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Daily Consumption</span>
              <div className="text-lg font-black font-mono text-slate-900">
                {billAnalysis.avgDailyKwh.toLocaleString()}{" "}
                <span className="text-[10px] font-sans font-normal text-slate-500">kWh/day</span>
              </div>
              <span className="text-[10px] text-blue-700 font-bold block">
                Avg Load: {billAnalysis.avgLoadKw} kW
              </span>
            </div>

            <div className="p-3 bg-white/90 rounded-xl border border-blue-100 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Day vs Night Baseline</span>
              <div className="text-lg font-black font-mono text-slate-800">
                ~{billAnalysis.estDaytimeLoadKw} kW{" "}
                <span className="text-[10px] font-sans font-normal text-slate-500">Daytime</span>
              </div>
              <span className="text-[10px] text-slate-500 block">
                Night Base: ~{billAnalysis.estNightBaseLoadKw} kW
              </span>
            </div>

            <div className="p-3 bg-white/90 rounded-xl border border-blue-100 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Unused Contract Waste</span>
              <div className="text-lg font-black font-mono text-red-600">
                ₹{billAnalysis.monthlyUnusedDemandSpend.toLocaleString("en-IN")}{" "}
                <span className="text-[10px] font-sans font-normal text-slate-500">/mo</span>
              </div>
              <span className="text-[10px] text-red-700 font-semibold block">
                {billAnalysis.avgUnusedDemandKva} kVA unutilized capacity
              </span>
            </div>

            <div className="p-3 bg-white/90 rounded-xl border border-blue-100 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Indicative Sizing Target</span>
              <div className="text-lg font-black font-mono text-emerald-700">
                {billAnalysis.indicativeSizing.solarRecommendedKwp} kWp PV
              </div>
              <span className="text-[10px] text-slate-700 font-bold block">
                BESS: {billAnalysis.indicativeSizing.bessRecommendedKwh} kWh ({billAnalysis.indicativeSizing.bessPcsKw} kW)
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Monthly Billing History */}
      <SectionCard
        title={`Monthly Billing History (${bills.length} Months Entered)`}
        description="Enter monthly billing history from utility invoices to model seasonal variation"
        action={
          <button
            type="button"
            onClick={addBill}
            className="text-xs font-bold px-3.5 py-2 rounded-xl bg-brand-navy hover:bg-brand-darkblue text-white transition-all shadow-sm flex items-center gap-1.5"
          >
            <AppIcon name="plus" className="w-3.5 h-3.5 text-white" />
            Add Month
          </button>
        }
      >
        {totalExcessSurcharges > 0 && (
          <div className="mb-4 p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AppIcon name="alert-triangle" className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <div className="text-xs font-bold text-amber-950">
                  Excess Demand Penalty Surcharges Incurred ({excessMonthsCount} Month{excessMonthsCount > 1 ? "s" : ""} Exceeded Contract Limit)
                </div>
                <div className="text-xs text-amber-900 mt-0.5">
                  Total extra surcharges billed: <strong className="font-mono font-bold text-rose-700 text-sm">₹{totalExcessSurcharges.toLocaleString()}</strong>. BESS peak shaving will eliminate these penalties.
                </div>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">Contract Demand</span>
              <span className="text-sm font-bold font-mono text-slate-900">{contractDemandKva} kVA</span>
            </div>
          </div>
        )}

        {bills.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-xs">
            No monthly bills added yet. Click "+ Add Month" above to start building billing history.
          </div>
        ) : (
          <div className="space-y-3">
            {bills.map((bill, idx) => {
              const isExcess = Boolean(bill.maxDemandKva && bill.maxDemandKva > contractDemandKva);
              const excessKva = isExcess ? (bill.maxDemandKva || 0) - contractDemandKva : 0;
              const surchargeRate = bill.excessDemandSurchargePerKva ?? 750;
              const penaltyBilled = excessKva * surchargeRate;

              return (
                <div
                  key={bill.id}
                  className={`p-4 rounded-xl border bg-white ${
                    isExcess
                      ? "border-amber-400 border-l-4 border-l-amber-500 shadow-xs"
                      : "border-slate-200 shadow-xs"
                  } space-y-3 hover:border-brand-brightblue/40 transition-colors`}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-600">Month:</span>
                      <input
                        type="month"
                        className="font-bold text-sm text-brand-navy bg-transparent focus:outline-none cursor-pointer"
                        value={bill.billMonth}
                        onChange={(e) =>
                          setBills(bills.map((b, i) => (i === idx ? { ...b, billMonth: e.target.value } : b)))
                        }
                      />
                    </div>
                    <button
                      onClick={() => setBillToDelete(bill.id)}
                      className="text-xs text-rose-600 hover:text-rose-800 font-semibold px-2 py-1 rounded hover:bg-rose-50 transition-colors"
                    >
                      Delete
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <FormField label="Consumption (kWh)">
                      <div className="relative">
                        <input
                          type="number"
                          className="w-full px-3 py-1.5 text-xs font-mono font-bold text-slate-900 rounded-lg border border-slate-300 bg-white pr-10 focus:outline-none focus:border-brand-brightblue"
                          value={bill.kwhConsumed ?? ""}
                          onChange={(e) =>
                            setBills(
                              bills.map((b, i) =>
                                i === idx ? { ...b, kwhConsumed: e.target.value === "" ? ("" as any) : parseFloat(e.target.value) } : b
                              )
                            )
                          }
                        />
                        <span className="absolute right-2.5 top-2 text-[10px] text-slate-500 font-semibold">kWh</span>
                      </div>
                    </FormField>

                    <FormField label="Max Demand (kVA)">
                      <div className="relative">
                        <input
                          type="number"
                          className={`w-full px-3 py-1.5 text-xs font-mono font-bold ${
                            isExcess ? "text-rose-600" : "text-amber-600"
                          } rounded-lg border border-slate-300 bg-white pr-10 focus:outline-none focus:border-brand-brightblue`}
                          value={bill.maxDemandKva ?? ""}
                          onChange={(e) =>
                            setBills(
                              bills.map((b, i) =>
                                i === idx ? { ...b, maxDemandKva: e.target.value === "" ? ("" as any) : parseFloat(e.target.value) } : b
                              )
                            )
                          }
                        />
                        <span className="absolute right-2.5 top-2 text-[10px] text-slate-500 font-semibold">kVA</span>
                      </div>
                    </FormField>

                    <FormField label="Bill Amount (₹)">
                      <div className="relative">
                        <input
                          type="number"
                          className="w-full px-3 py-1.5 text-xs font-mono font-bold text-emerald-700 rounded-lg border border-slate-300 bg-white pr-8 focus:outline-none focus:border-brand-brightblue"
                          value={bill.billAmount ?? ""}
                          onChange={(e) =>
                            setBills(
                              bills.map((b, i) =>
                                i === idx ? { ...b, billAmount: e.target.value === "" ? ("" as any) : parseFloat(e.target.value) } : b
                              )
                            )
                          }
                        />
                        <span className="absolute right-2.5 top-2 text-[10px] text-slate-500 font-semibold">₹</span>
                      </div>
                    </FormField>

                    <FormField label="Demand Surcharge (₹/kVA)">
                      <div className="relative">
                        <input
                          type="number"
                          className="w-full px-3 py-1.5 text-xs font-mono font-bold text-slate-900 rounded-lg border border-slate-300 bg-white pr-14 focus:outline-none focus:border-brand-brightblue"
                          placeholder="750"
                          value={bill.excessDemandSurchargePerKva ?? ""}
                          onChange={(e) =>
                            setBills(
                              bills.map((b, i) =>
                                i === idx
                                  ? {
                                      ...b,
                                      excessDemandSurchargePerKva:
                                        e.target.value === "" ? ("" as any) : parseFloat(e.target.value),
                                    }
                                  : b
                              )
                            )
                          }
                        />
                        <span className="absolute right-2.5 top-2 text-[10px] text-slate-500 font-semibold">₹/kVA</span>
                      </div>
                    </FormField>
                  </div>

                  {isExcess && (
                    <div className="mt-2.5 p-3 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] uppercase tracking-wide shrink-0">
                          ⚠️ CONTRACT DEMAND EXCEEDED
                        </span>
                        <span className="text-slate-800 font-medium">
                          Demand ({bill.maxDemandKva} kVA) exceeds contract limit ({contractDemandKva} kVA) by{" "}
                          <strong className="font-bold text-rose-600">+{excessKva} kVA</strong>
                        </span>
                      </div>
                      <div className="font-bold font-mono text-rose-700 text-sm">
                        +₹{penaltyBilled.toLocaleString()} Penalty Billed
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Official State SERC & DISCOM Tariff Presets */}
      <StateTariffPresetPicker
        currentTariff={tariff}
        onApplyPreset={(updated) => {
          setTariff({
            ...tariff,
            ...updated,
          });
        }}
      />

      {/* Tariff Configuration */}
      <SectionCard
        title="Utility Tariff Structure"
        description="Review or customize baseline demand charges and Time-of-Day (ToD) electricity pricing slabs"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormField label="Base Energy Charge (₹/kWh)" required hint="Required for BESS financial arbitrage and payback calculation">
            <div className="relative">
              <input
                type="number"
                step="0.1"
                className="w-full px-3 py-2 text-sm font-mono font-bold text-slate-900 rounded-lg border border-slate-300 bg-white pr-16 focus:outline-none focus:border-brand-brightblue"
                value={tariff.energyChargePerKwh ?? ""}
                onChange={(e) => handleBaseRateChange(e.target.value)}
              />
              <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-semibold">₹/kWh</span>
            </div>
            <AutoPopBadge show={showEnergyChargeBadge} fieldKey="energyChargePerKwh" />
          </FormField>

          <FormField label="Demand Charge (₹/kVA/Month)">
            <div className="relative">
              <input
                type="number"
                className="w-full px-3 py-2 text-sm font-mono font-bold text-amber-600 rounded-lg border border-slate-300 bg-white pr-20 focus:outline-none focus:border-amber-500"
                value={tariff.demandChargePerKvaMonth ?? ""}
                onChange={(e) => setTariff({ ...tariff, demandChargePerKvaMonth: e.target.value === "" ? ("" as any) : parseFloat(e.target.value) })}
              />
              <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-semibold">₹/kVA/mo</span>
            </div>
            <AutoPopBadge show={showDemandChargeBadge} fieldKey="demandChargePerKva" />
          </FormField>

          <FormField label="Solar Export Feed-in Tariff (₹/kWh)" hint="DISCOM feed-in tariff for surplus rooftop solar export">
            <div className="relative">
              <input
                type="number"
                step="0.05"
                className="w-full px-3 py-2 text-sm font-mono font-bold text-blue-700 rounded-lg border border-slate-300 bg-white pr-16 focus:outline-none focus:border-brand-brightblue"
                placeholder="e.g. 3.75"
                value={tariff.exportRatePerKwh ?? record.solar?.exportRatePerKwh ?? ""}
                onChange={(e) => setTariff({ ...tariff, exportRatePerKwh: e.target.value === "" ? ("" as any) : parseFloat(e.target.value) })}
              />
              <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-semibold">₹/kWh</span>
            </div>
          </FormField>
        </div>

        {/* Optional ToD Slabs Section */}
        <div className="space-y-4 pt-4 border-t border-slate-200 mt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center gap-3">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={todEnabled}
                  onChange={(e) => handleToggleTod(e.target.checked)}
                />
                <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-brightblue"></div>
              </label>
              <div>
                <div className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                  <span>Time-of-Day (ToD) Tariff Slabs</span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      todEnabled
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {todEnabled ? "Active (From Bill)" : "Optional: Flat Tariff"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Enable only if consumer's electricity bill has dedicated peak / off-peak tariff surcharges.
                </p>
              </div>
            </div>

            {todEnabled && (
              <button
                type="button"
                onClick={handleApplyBillBenchmark}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white hover:bg-slate-100 text-slate-700 transition-colors border border-slate-300 shadow-2xs"
                title="Populate standard 12% DISCOM benchmark: Night = Base × 0.88, Peak = Base × 1.12"
              >
                <span>⚡</span>
                <span>Apply Typical ±12% Guide</span>
              </button>
            )}
          </div>

          {!todEnabled ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
              <div className="space-y-1">
                <div className="font-bold text-slate-700 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                  <span>Flat Tariff Mode Active</span>
                </div>
                <p className="text-[11px] text-slate-500 max-w-xl">
                  No ToD rate slabs applied. BESS financial models will calculate savings from demand charge shaving and flat energy replacement, assuming zero ToD arbitrage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleTod(true)}
                className="px-3 py-1.5 text-xs font-bold rounded-lg bg-white border border-slate-300 hover:border-brand-brightblue text-slate-700 hover:text-brand-brightblue shadow-2xs transition-colors shrink-0 self-start sm:self-auto"
              >
                + Enable ToD Slabs
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-[11px] text-slate-500">
                  Enter rates <strong>manually directly from the client's electricity bill</strong>. DISCOM peak surcharges and off-peak rebates typically vary by <strong>10% to 15%</strong> from the base rate.
                </p>
                <button
                  type="button"
                  onClick={handleAddTodSlab}
                  className="px-3 py-1.5 text-xs font-bold rounded-lg bg-brand-brightblue hover:bg-brand-navy text-white transition-all shadow-xs flex items-center gap-1.5 shrink-0"
                >
                  <span>+</span>
                  <span>Add Time Slot</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {currentTodSlabs.map((slab: TodSlab, i: number) => {
                  const slabRate = Number(slab.ratePerKwh) || 0;
                  const hasDiff = baseEnergyRate > 0 && slabRate > 0;
                  const pctDiff = hasDiff ? ((slabRate - baseEnergyRate) / baseEnergyRate) * 100 : 0;
                  const absPctDiff = Math.abs(pctDiff);
                  const isDiscount = hasDiff && slabRate < baseEnergyRate;
                  const isSurcharge = hasDiff && slabRate > baseEnergyRate;
                  const isSame = hasDiff && Math.abs(slabRate - baseEnergyRate) < 0.01;
                  const isStandardRange = absPctDiff >= 10 && absPctDiff <= 15;
                  const isHighVariance = absPctDiff > 15;
                  const isLowVariance = absPctDiff > 0 && absPctDiff < 10;

                  return (
                    <div
                      key={i}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3 shadow-xs hover:border-brand-brightblue/40 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <input
                          type="text"
                          className="text-xs font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-brand-brightblue focus:outline-none flex-1"
                          value={slab.name}
                          onChange={(e) => handleSlabChange(i, "name", e.target.value)}
                        />
                        {currentTodSlabs.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTodSlab(i)}
                            className="text-[10px] text-rose-600 hover:text-rose-800 font-semibold px-2 py-0.5 rounded hover:bg-rose-50 transition-colors shrink-0"
                            title="Remove this time slot"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      
                      <div className="flex items-center justify-end gap-2">
                        {isSame ? (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 shrink-0 whitespace-nowrap">
                            Base Rate (1.0×)
                          </span>
                        ) : isStandardRange ? (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0 whitespace-nowrap">
                            {isDiscount ? `-${Math.round(absPctDiff)}% Off-Peak` : `+${Math.round(absPctDiff)}% Peak`} (10–15% Bill Range)
                          </span>
                        ) : isHighVariance ? (
                          <span
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-300 shrink-0 whitespace-nowrap"
                            title="Differs by more than 15% from base energy rate"
                          >
                            ⚠️ {isDiscount ? `-${Math.round(absPctDiff)}%` : `+${Math.round(absPctDiff)}%`} (&gt;15% Bill Variance)
                          </span>
                        ) : isLowVariance ? (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 shrink-0 whitespace-nowrap">
                            {isDiscount ? `-${Math.round(absPctDiff)}%` : `+${Math.round(absPctDiff)}%`} (&lt;10% variance)
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-200 shrink-0 whitespace-nowrap">
                            Enter From Bill
                          </span>
                        )}
                      </div>

                      {/* Hours Row */}
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <label className="text-[10px] font-semibold text-slate-500 uppercase block mb-1">
                            Start Hour
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min="0"
                              max="23"
                              className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-slate-800 rounded-lg border border-slate-300 bg-slate-50/50 pr-7 focus:outline-none focus:border-brand-brightblue focus:bg-white"
                              value={slab.startHour ?? ""}
                              onChange={(e) => handleSlabChange(i, "startHour", e.target.value)}
                            />
                            <span className="absolute right-2 top-1.5 text-[10px] text-slate-400 font-mono font-semibold">:00</span>
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] font-semibold text-slate-500 uppercase block mb-1">
                            End Hour
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min="0"
                              max="24"
                              className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-slate-800 rounded-lg border border-slate-300 bg-slate-50/50 pr-7 focus:outline-none focus:border-brand-brightblue focus:bg-white"
                              value={slab.endHour ?? ""}
                              onChange={(e) => handleSlabChange(i, "endHour", e.target.value)}
                            />
                            <span className="absolute right-2 top-1.5 text-[10px] text-slate-400 font-mono font-semibold">:00</span>
                          </div>
                        </div>
                      </div>

                      {/* Rate per kWh */}
                      <div>
                        <label className="text-[10px] font-semibold text-slate-500 uppercase block mb-1">
                          Rate (₹/kWh) from Bill
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            placeholder="Enter rate from bill"
                            className={`w-full px-3 py-1.5 text-sm font-mono font-bold ${
                              isDiscount ? "text-emerald-700" : isSurcharge ? "text-rose-700" : "text-slate-900"
                            } rounded-lg border border-slate-300 bg-white pr-14 focus:outline-none focus:border-brand-brightblue`}
                            value={slab.ratePerKwh ?? ""}
                            onChange={(e) => handleSlabChange(i, "ratePerKwh", e.target.value)}
                          />
                          <span className="absolute right-2.5 top-2 text-[10px] text-slate-500 font-semibold">₹/kWh</span>
                        </div>
                        {isHighVariance && (
                          <p className="text-[10px] text-amber-700 font-medium mt-1 leading-tight">
                            ⚠️ Varies by {Math.round(absPctDiff)}% from base (typical bill variance is 10–15%). Verify bill line items.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </SectionCard>

      <ConfirmationModal
        isOpen={!!billToDelete}
        title="Delete Monthly Bill"
        message="Are you sure you want to delete this bill record? This will update annual consumption and peak demand calculations."
        confirmText="Delete Bill"
        confirmVariant="danger"
        onConfirm={confirmDeleteBill}
        onCancel={() => setBillToDelete(null)}
      />
    </div>
  );
}
