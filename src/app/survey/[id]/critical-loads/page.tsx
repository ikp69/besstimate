"use client";

import { useState, useCallback, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import type { CriticalLoadItem } from "@/lib/types";
import { AppIcon } from "@/components/Icon";
import { PageHeader, SectionCard, ConfirmationModal } from "@/components/besstimate";
import { useAutosaveStatus } from "../layout";
import { isFieldAutoPopulated, getAutoPopulationMessage } from "@/lib/shared/bill-auto-populate";
import { checkCriticalLoadVsBillPeak } from "@/lib/shared";

/**
 * Auto-Population Badge Component
 * Displays when a field was pre-filled from bill analysis
 */
function AutoPopBadge({ show }: { show: boolean }) {
  if (!show) return null;
  
  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-50 border border-blue-200 rounded-lg text-[11px] text-blue-800">
      <span className="font-semibold">🔄</span>
      <span className="font-medium">{getAutoPopulationMessage("recommendedBackupHours")}</span>
    </div>
  );
}

const DEFAULT_CRITICAL_EQUIPMENT: { name: string; kw: number }[] = [
  { name: "Emergency Lighting", kw: 5 },
  { name: "Fire Alarm & Detection System", kw: 2 },
  { name: "Security CCTV & Access Control", kw: 3 },
  { name: "Water Pumps (Domestic)", kw: 7.5 },
  { name: "Lift / Elevator (if any)", kw: 15 },
  { name: "Server Room / IT Infrastructure", kw: 12 },
  { name: "PA / Communication System", kw: 1 },
  { name: "Medical / First Aid Room", kw: 3 },
];

export default function CriticalLoadsStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData } = useSurveys();
  const record = getSurvey(surveyId);
  const { triggerSave } = useAutosaveStatus();

  const criticalItems: CriticalLoadItem[] = record.criticalLoads || [];
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);

  // Auto-population detection from bill analysis
  const billAnalysis = record?.billAnalysis;
  const showBackupHoursBadge = isFieldAutoPopulated(billAnalysis, "recommendedBackupHours");

  const dgSets = record.dgSets || [];
  const outage = record.outage || {};
  const maxDgRunHours = dgSets.length > 0 ? Math.max(0, ...dgSets.map((d) => d.avgRunHoursDay || 0)) : 0;
  const effectiveDurationMins = maxDgRunHours > 0 ? Math.round(maxDgRunHours * 60) : (outage.avgDurationMinutes ?? 0);
  const outageHours = effectiveDurationMins > 0 ? Math.round((effectiveDurationMins / 60) * 10) / 10 : 3;

  const backupHours = record.backupReq?.requiredBackupHours ?? outageHours;

  const setCriticalItems = useCallback(
    (newItems: CriticalLoadItem[]) => {
      updateSurveyData(surveyId, "criticalLoads", newItems);
      const activeKw = newItems.filter((i) => i.selected).reduce((sum, i) => sum + (Number(i.kw) || 0), 0);
      const roundedKw = Math.round(activeKw * 10) / 10;
      updateSurveyData(surveyId, "backupReq", {
        ...record.backupReq,
        totalCriticalKw: roundedKw,
        totalCriticalKwh: Math.round(roundedKw * backupHours * 10) / 10,
      });
      triggerSave();
    },
    [surveyId, updateSurveyData, triggerSave, record.backupReq, backupHours]
  );

  const selectedKw = criticalItems
    .filter((i) => i.selected)
    .reduce((sum, i) => sum + i.kw, 0);

  const peakCheck = checkCriticalLoadVsBillPeak(selectedKw, record);

  const setBackupHours = useCallback(
    (h: number) => {
      updateSurveyData(surveyId, "backupReq", {
        ...record.backupReq,
        requiredBackupHours: h,
        totalCriticalKw: selectedKw,
        totalCriticalKwh: selectedKw * h,
      });
      triggerSave();
    },
    [surveyId, updateSurveyData, record.backupReq, selectedKw, triggerSave]
  );

  const totalKwh = selectedKw * backupHours;

  const loadInventoryCriticals = (record.loads || []).filter((l) => l.isCritical);

  const handlePopulateDefaults = useCallback(() => {
    const standardItems: CriticalLoadItem[] = [];
    const inventoryItems: CriticalLoadItem[] = [];

    DEFAULT_CRITICAL_EQUIPMENT.forEach((eq, idx) => {
      const alreadyExists = criticalItems.some((c) =>
        c.customName?.toLowerCase().includes(eq.name.toLowerCase().split(" ")[0])
      );
      if (!alreadyExists) {
        standardItems.push({
          id: `cl-def-${Date.now()}-${idx}`,
          surveyId,
          customName: eq.name,
          kw: eq.kw,
          selected: idx < 4,
        });
      }
    });

    loadInventoryCriticals.forEach((load, idx) => {
      if (!criticalItems.some((c) => c.loadItemId === load.id)) {
        inventoryItems.push({
          id: `cl-load-${Date.now()}-${idx}`,
          surveyId,
          loadItemId: load.id,
          customName: load.equipmentName,
          kw: Math.round(load.quantity * load.ratedKw * (load.utilizationFactor ?? 1.0) * 10) / 10,
          selected: true,
        });
      }
    });

    const existingStandard = criticalItems.filter((c) =>
      DEFAULT_CRITICAL_EQUIPMENT.some((eq) =>
        c.customName?.toLowerCase().includes(eq.name.toLowerCase().split(" ")[0])
      )
    );
    const existingRest = criticalItems.filter(
      (c) =>
        !DEFAULT_CRITICAL_EQUIPMENT.some((eq) =>
          c.customName?.toLowerCase().includes(eq.name.toLowerCase().split(" ")[0])
        )
    );

    const mergedStandard = [...existingStandard, ...standardItems];
    mergedStandard.sort((a, b) => {
      const idxA = DEFAULT_CRITICAL_EQUIPMENT.findIndex((eq) =>
        a.customName?.toLowerCase().includes(eq.name.toLowerCase().split(" ")[0])
      );
      const idxB = DEFAULT_CRITICAL_EQUIPMENT.findIndex((eq) =>
        b.customName?.toLowerCase().includes(eq.name.toLowerCase().split(" ")[0])
      );
      return (idxA >= 0 ? idxA : 99) - (idxB >= 0 ? idxB : 99);
    });

    if (standardItems.length > 0 || inventoryItems.length > 0) {
      setCriticalItems([...mergedStandard, ...existingRest, ...inventoryItems]);
    }
  }, [criticalItems, loadInventoryCriticals, surveyId, setCriticalItems]);

  useEffect(() => {
    handlePopulateDefaults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasMissingDefaults =
    loadInventoryCriticals.some((load) => !criticalItems.some((c) => c.loadItemId === load.id)) ||
    DEFAULT_CRITICAL_EQUIPMENT.some((eq) => !criticalItems.some((c) => c.customName?.toLowerCase().includes(eq.name.toLowerCase().split(" ")[0])));

  const handleAddCustom = () => {
    const newItem: CriticalLoadItem = {
      id: `cl-custom-${Date.now()}`,
      surveyId,
      customName: "Custom Critical Equipment",
      kw: 5,
      selected: true,
    };
    setCriticalItems([newItem, ...criticalItems]);
  };

  const confirmDeleteItem = () => {
    if (itemToDelete) {
      setCriticalItems(criticalItems.filter((i) => i.id !== itemToDelete));
      setItemToDelete(null);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <PageHeader
        iconName="critical-loads"
        title="Critical Loads & Backup Requirement"
        description="Select essential equipment that MUST stay powered during grid outages to define BESS energy storage capacity."
        whyItMatters="Battery storage capacity (kWh) is directly calculated from your selected critical load (kW) multiplied by your required backup autonomy duration (hours)."
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className={`p-4 rounded-xl border shadow-sm transition-all ${
          peakCheck.isExceeded
            ? "border-amber-300 bg-amber-50/50 dark:border-amber-700/60 dark:bg-amber-950/30"
            : "border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900"
        }`}>
          <div className="flex items-center justify-between">
            <div className={`text-xs font-semibold uppercase tracking-wide ${
              peakCheck.isExceeded ? "text-amber-800 dark:text-amber-300" : "text-surface-500"
            }`}>
              Critical Active Power
            </div>
            {peakCheck.isExceeded ? (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200">
                ⚠️ Exceeds Bill Peak
              </span>
            ) : peakCheck.billPeakInfo.isAvailable && selectedKw > 0 ? (
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                ✓ Within Bill Peak
              </span>
            ) : null}
          </div>
          <div className={`text-2xl font-bold mt-1 ${
            peakCheck.isExceeded ? "text-amber-700 dark:text-amber-300" : "text-rose-600 dark:text-rose-400"
          }`}>
            {selectedKw.toFixed(1)} <span className="text-xs font-normal text-surface-500">kW</span>
          </div>
          <div className={`text-[11px] mt-1 ${
            peakCheck.isExceeded ? "text-amber-700 dark:text-amber-400 font-medium" : "text-surface-400"
          }`}>
            {peakCheck.isExceeded
              ? `Exceeds Bill Peak (${peakCheck.peakDemandKw} kW) by ${peakCheck.overshootKw} kW (${peakCheck.ratioPercent}%)`
              : peakCheck.billPeakInfo.isAvailable && selectedKw > 0
                ? `Sum of checked equipment • Bill Peak: ${peakCheck.peakDemandKw} kW (${peakCheck.ratioPercent}%)`
                : "Sum of all checked critical equipment"}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900 shadow-sm">
          <div className="text-xs font-medium text-surface-500 uppercase tracking-wide">Backup Autonomy</div>
          <div className="text-2xl font-bold text-brand-600 dark:text-brand-400 mt-1">
            {backupHours} <span className="text-xs font-normal text-surface-500">Hours</span>
          </div>
          <div className="text-[11px] text-surface-400 mt-1">Required continuous duration</div>
        </div>

        <div className="p-4 rounded-xl border border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900 shadow-sm">
          <div className="text-xs font-medium text-surface-500 uppercase tracking-wide">Required Storage Energy</div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {totalKwh.toFixed(0)} <span className="text-xs font-normal text-surface-500">kWh</span>
          </div>
          <div className="text-[11px] text-surface-400 mt-1">Minimum usable BESS capacity</div>
        </div>
      </div>

      {/* Bill Peak Demand Validation Banner */}
      {peakCheck.isExceeded ? (
        <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800/80 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 shadow-xs flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/60 border border-amber-300 dark:border-amber-700 flex items-center justify-center shrink-0 mt-0.5 text-amber-700 dark:text-amber-300 font-bold text-base">
            ⚠️
          </div>
          <div className="flex-1 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-sm text-amber-950 dark:text-amber-100">
                Critical Load Exceeds Electricity Bill Peak Demand
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 dark:bg-amber-900/80 text-amber-950 dark:text-amber-200 font-mono">
                +{peakCheck.overshootKw} kW Overshoot ({peakCheck.ratioPercent}% of Bill Peak)
              </span>
            </div>
            <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
              Selected critical equipment draw is <strong>{selectedKw.toFixed(1)} kW</strong>, which exceeds the facility's historical peak load (<strong>{peakCheck.peakDemandKw} kW</strong> from {peakCheck.billPeakInfo.sourceLabel}).
            </p>
            <p className="text-amber-700 dark:text-amber-400 text-[11px] leading-relaxed">
              In real-world facilities, emergency circuits backed up by BESS during blackouts cannot draw more power than the total facility peak recorded by utility meters. Please uncheck non-essential equipment (e.g. main chillers or heavy motors) or adjust ratings to keep critical load within <strong>{peakCheck.peakDemandKw} kW</strong>.
            </p>
          </div>
        </div>
      ) : peakCheck.billPeakInfo.isAvailable && selectedKw > 0 ? (
        <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/60 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>
              <strong>Bill Peak Sanity Check:</strong> Critical load ({selectedKw.toFixed(1)} kW) is safely within recorded bill peak ({peakCheck.peakDemandKw} kW, {peakCheck.ratioPercent}% of {peakCheck.billPeakInfo.sourceLabel}).
            </span>
          </div>
          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider px-2 py-0.5 bg-emerald-100 dark:bg-emerald-900/60 rounded-md">
            Plausible
          </span>
        </div>
      ) : null}

      {/* Backup Duration Selector */}
      <SectionCard
        title="Required Backup Duration *"
        description="Select how many continuous hours of backup power BESS should guarantee during grid failure (Required)"
        action={
          <div className="flex items-center gap-1.5 text-xs text-brand-600 dark:text-brand-400 bg-brand-500/10 px-2.5 py-1 rounded-lg border border-brand-500/20 font-medium">
            <AppIcon name="zap" className="w-3.5 h-3.5 text-brand-500" />
            <span>Synced with Electrical Outage ({outageHours} hrs)</span>
          </div>
        }
      >
        <div className="space-y-3">
          {showBackupHoursBadge && <AutoPopBadge show={true} />}
          
          <div className="grid grid-cols-3 sm:grid-cols-7 gap-2.5">
            {Array.from(new Set([1, 2, 3, 4, 6, 8, outageHours])).sort((a, b) => a - b).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setBackupHours(h)}
                className={`py-3 px-2 rounded-xl font-bold text-xs sm:text-sm border transition-all flex flex-col items-center justify-center gap-0.5 ${
                  backupHours === h
                    ? "bg-brand-500 text-white border-brand-500 shadow-md shadow-brand-500/20"
                    : "bg-white dark:bg-surface-800 text-surface-700 dark:text-surface-300 border-surface-200 dark:border-surface-700 hover:border-brand-500/50"
                }`}
              >
                <span>{h} {h === 1 ? "Hour" : "Hours"}</span>
                {h === outageHours && (
                  <span className={`text-[9px] font-medium px-1 rounded ${backupHours === h ? "bg-white/20 text-white" : "bg-brand-500/10 text-brand-600 dark:text-brand-400"}`}>
                    Survey Default
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </SectionCard>

      {/* Critical Load Checklist */}
      <SectionCard
        title={`Critical Equipment Checklist * (${criticalItems.filter(i => i.selected).length} Selected)`}
        description="Select at least 1 essential equipment item that MUST stay powered during grid outages (Required)"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddCustom}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white transition-all shadow-sm flex items-center gap-1.5"
            >
              <AppIcon name="plus" className="w-3.5 h-3.5 text-white" />
              Custom Row
            </button>
          </div>
        }
      >
        {criticalItems.length === 0 ? (
          <div className="text-center py-10 space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-center justify-center text-rose-500 shadow-sm">
              <AppIcon name="critical-loads" className="w-6 h-6 text-rose-500" />
            </div>
            <div>
              <p className="text-sm font-bold text-surface-900 dark:text-surface-100">No Critical Equipment Configured</p>
              <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 max-w-sm mx-auto">
                Populate standard critical equipment defaults and items marked critical in your Load Inventory.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePopulateDefaults}
              className="text-xs font-bold px-4 py-2.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white inline-flex items-center gap-1.5 shadow-md shadow-brand-500/20"
            >
              <AppIcon name="plus" className="w-4 h-4 text-white" />
              Load Standard Defaults & Inventory Items
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {hasMissingDefaults && (
              <button
                type="button"
                onClick={handlePopulateDefaults}
                className="w-full py-2.5 border-2 border-dashed border-surface-200 dark:border-surface-700 rounded-xl text-xs text-surface-600 dark:text-surface-400 hover:text-brand-600 dark:hover:text-brand-400 hover:border-brand-500/40 transition-all font-medium mb-3"
              >
                + Add Missing Defaults from Load Inventory & Standard List
              </button>
            )}

            <div className="space-y-2">
              {criticalItems.map((item, idx) => (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${item.selected
                    ? "bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50"
                    : "bg-surface-50 dark:bg-surface-800/40 border-surface-200 dark:border-surface-700"
                    }`}
                >
                  <div
                    className="flex items-center gap-3 flex-1 cursor-pointer"
                    onClick={() =>
                      setCriticalItems(
                        criticalItems.map((c, i) => (i === idx ? { ...c, selected: !c.selected } : c))
                      )
                    }
                  >
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center font-bold text-xs transition-colors ${item.selected
                        ? "bg-rose-500 text-white"
                        : "bg-white dark:bg-surface-700 border border-surface-300 dark:border-surface-600"
                        }`}
                    >
                      {item.selected ? "✓" : ""}
                    </div>
                    <input
                      type="text"
                      className="bg-transparent font-semibold text-sm text-surface-900 dark:text-surface-100 focus:outline-none flex-1 min-w-0"
                      value={item.customName || `Equipment ${idx + 1}`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setCriticalItems(
                          criticalItems.map((c, i) => (i === idx ? { ...c, customName: e.target.value } : c))
                        )
                      }
                    />
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="relative">
                      <input
                        type="number"
                        step="0.5"
                        className="w-24 px-3 py-1.5 text-xs font-mono font-bold text-right rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 pr-8"
                        value={item.kw ?? ""}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          setCriticalItems(
                            criticalItems.map((c, i) =>
                              i === idx ? { ...c, kw: e.target.value === "" ? ("" as any) : parseFloat(e.target.value) } : c
                            )
                          )
                        }
                      />
                      <span className="absolute right-2.5 top-2 text-[10px] text-surface-400 font-semibold">kW</span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setItemToDelete(item.id);
                      }}
                      className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionCard>

      <ConfirmationModal
        isOpen={!!itemToDelete}
        title="Delete Critical Equipment"
        message="Are you sure you want to remove this equipment from the critical load list ? This will update the required battery storage calculation."
        confirmText="Delete Row"
        confirmVariant="danger"
        onConfirm={confirmDeleteItem}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
}
