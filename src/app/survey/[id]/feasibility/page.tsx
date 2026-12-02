"use client";

import { useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import { PageHeader, SectionCard, FormField } from "@/components/besstimate";
import { useAutosaveStatus } from "../layout";

export default function FeasibilitySafetyStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData } = useSurveys();
  const record = getSurvey(surveyId);
  const { triggerSave } = useAutosaveStatus();

  const feasibility = record.feasibility || {};
  const setFeasibility = useCallback(
    (newFeas: any) => {
      updateSurveyData(surveyId, "feasibility", newFeas);
      triggerSave();
    },
    [surveyId, updateSurveyData, triggerSave]
  );

  const [unit, setUnit] = useState<"m" | "ft" | "in" | "cm">("m");

  const toUnitMult = unit === "ft" ? 3.28084 : unit === "in" ? 39.3701 : unit === "cm" ? 100 : 1;
  const toMetersMult = unit === "ft" ? 0.3048 : unit === "in" ? 0.0254 : unit === "cm" ? 0.01 : 1;

  const formatVal = (valM?: number) => {
    if (valM === undefined || valM === null || isNaN(valM)) return "";
    const converted = valM * toUnitMult;
    return parseFloat(converted.toFixed(2));
  };

  const handleValChange = (field: string, inputVal: string) => {
    const parsed = parseFloat(inputVal);
    if (isNaN(parsed)) {
      setFeasibility({ ...feasibility, [field]: undefined });
    } else {
      const meters = parsed * toMetersMult;
      setFeasibility({ ...feasibility, [field]: parseFloat(meters.toFixed(3)) });
    }
  };

  const areaM2 = (feasibility.areaLengthM || 0) * (feasibility.areaWidthM || 0);
  const areaSqFt = areaM2 * 10.7639;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <PageHeader
        iconName="feasibility"
        title="Feasibility & Safety Assessment"
        description="Physical layout, space availability, truck/crane logistics, temperature, flood, and fire risk assessment."
        whyItMatters="Containerized BESS solutions require adequate physical footprint, clearance for ventilation, heavy equipment vehicle access, and strict compliance with NFPA 855 / Indian IS standards for fire safety."
      />

      {/* KPI / Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900 shadow-sm">
          <div className="text-xs font-medium text-surface-500 uppercase tracking-wide">Available Area</div>
          <div className="text-2xl font-bold text-brand-600 dark:text-brand-400 mt-1">
            {areaM2.toFixed(1)} <span className="text-xs font-normal text-surface-500">m²</span>
          </div>
          <div className="text-[11px] text-surface-400 mt-1">~{areaSqFt.toFixed(0)} sq. ft.</div>
        </div>

        <div className="p-4 rounded-xl border border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900 shadow-sm">
          <div className="text-xs font-medium text-surface-500 uppercase tracking-wide">Dist. to Incomer</div>
          <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
            {feasibility.distanceToPanelM || 0} <span className="text-xs font-normal text-surface-500">m</span>
          </div>
          <div className="text-[11px] text-surface-400 mt-1">Cable run length</div>
        </div>

        <div className="p-4 rounded-xl border border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900 shadow-sm">
          <div className="text-xs font-medium text-surface-500 uppercase tracking-wide">Logistics Access</div>
          <div className={`text-xl font-bold mt-1.5 ${feasibility.truckAccess && feasibility.craneAccess ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
            {feasibility.truckAccess && feasibility.craneAccess ? "Pass" : feasibility.truckAccess ? "Truck Only" : "Restricted"}
          </div>
          <div className="text-[11px] text-surface-400 mt-1">Truck & crane access</div>
        </div>

        <div className="p-4 rounded-xl border border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900 shadow-sm">
          <div className="text-xs font-medium text-surface-500 uppercase tracking-wide">Flood Risk</div>
          <div className={`text-xl font-bold mt-1.5 capitalize ${feasibility.floodRisk === "high" ? "text-rose-600" : feasibility.floodRisk === "medium" ? "text-amber-600" : "text-emerald-600"}`}>
            {feasibility.floodRisk || "None"}
          </div>
          <div className="text-[11px] text-surface-400 mt-1">Ground level safety</div>
        </div>
      </div>

      {/* Available Space */}
      <SectionCard
        title="Physical Space & Cable Distances"
        description="Specify available land dimensions and proximity to main electrical distribution panel"
        action={
          <div className="flex items-center gap-1 bg-surface-100 dark:bg-surface-800 p-1 rounded-xl border border-surface-200 dark:border-surface-700">
            <span className="text-[10px] font-bold text-surface-500 px-1.5 uppercase">Unit:</span>
            {(["m", "ft", "in", "cm"] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold transition-all ${
                  unit === u
                    ? "bg-brand-500 text-white shadow-sm"
                    : "text-surface-600 dark:text-surface-400 hover:text-surface-900"
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label={`Area Length (${unit})`} required hint="Continuous length available for BESS enclosure">
              <div className="relative">
                <input
                  type="number"
                  step="any"
                  className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 pr-12"
                  value={formatVal(feasibility.areaLengthM)}
                  onChange={(e) => handleValChange("areaLengthM", e.target.value)}
                  placeholder="0"
                />
                <span className="absolute right-3 top-2.5 text-xs text-surface-400 font-mono font-semibold">{unit}</span>
              </div>
            </FormField>

            <FormField label={`Area Width (${unit})`} required hint="Continuous width available for BESS enclosure">
              <div className="relative">
                <input
                  type="number"
                  step="any"
                  className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 pr-12"
                  value={formatVal(feasibility.areaWidthM)}
                  onChange={(e) => handleValChange("areaWidthM", e.target.value)}
                  placeholder="0"
                />
                <span className="absolute right-3 top-2.5 text-xs text-surface-400 font-mono font-semibold">{unit}</span>
              </div>
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label={`Distance to Main Panel (${unit})`}>
              <div className="relative">
                <input
                  type="number"
                  step="any"
                  className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 pr-12"
                  value={formatVal(feasibility.distanceToPanelM)}
                  onChange={(e) => handleValChange("distanceToPanelM", e.target.value)}
                  placeholder="0"
                />
                <span className="absolute right-3 top-2.5 text-xs text-surface-400 font-mono font-semibold">{unit}</span>
              </div>
            </FormField>

            <FormField label={`Distance to Transformer (${unit})`}>
              <div className="relative">
                <input
                  type="number"
                  step="any"
                  className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 pr-12"
                  value={formatVal(feasibility.distanceToTransformerM)}
                  onChange={(e) => handleValChange("distanceToTransformerM", e.target.value)}
                  placeholder="0"
                />
                <span className="absolute right-3 top-2.5 text-xs text-surface-400 font-mono font-semibold">{unit}</span>
              </div>
            </FormField>
          </div>
        </div>
      </SectionCard>

      {/* Access & Environment */}
      <SectionCard title="Logistics Access & Ambient Temperature" description="Assess heavy vehicle transport routes and site climate extremes">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-center justify-between p-3.5 bg-surface-50 dark:bg-surface-800/40 rounded-xl border border-surface-200 dark:border-surface-700">
            <div>
              <span className="text-xs font-semibold text-surface-900 dark:text-surface-100">Heavy Truck Access</span>
              <p className="text-[11px] text-surface-400">Road width ≥ 4m for container trailer</p>
            </div>
            <input
              type="checkbox"
              className="w-5 h-5 accent-brand-500 rounded cursor-pointer"
              checked={feasibility.truckAccess || false}
              onChange={(e) => setFeasibility({ ...feasibility, truckAccess: e.target.checked })}
            />
          </div>

          <div className="flex items-center justify-between p-3.5 bg-surface-50 dark:bg-surface-800/40 rounded-xl border border-surface-200 dark:border-surface-700">
            <div>
              <span className="text-xs font-semibold text-surface-900 dark:text-surface-100">Mobile Crane Access</span>
              <p className="text-[11px] text-surface-400">Clearance for crane offloading</p>
            </div>
            <input
              type="checkbox"
              className="w-5 h-5 accent-brand-500 rounded cursor-pointer"
              checked={feasibility.craneAccess || false}
              onChange={(e) => setFeasibility({ ...feasibility, craneAccess: e.target.checked })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <FormField label="Maximum Summer Ambient Temp (°C)">
            <input
              type="number"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800"
              value={feasibility.ambientTempMaxC ?? ""}
              placeholder="e.g. 45"
              onChange={(e) => setFeasibility({ ...feasibility, ambientTempMaxC: e.target.value === "" ? ("" as any) : parseFloat(e.target.value) })}
            />
          </FormField>
          <FormField label="Minimum Winter Ambient Temp (°C)">
            <input
              type="number"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800"
              value={feasibility.ambientTempMinC ?? ""}
              placeholder="e.g. 5"
              onChange={(e) => setFeasibility({ ...feasibility, ambientTempMinC: e.target.value === "" ? ("" as any) : parseFloat(e.target.value) })}
            />
          </FormField>
        </div>
      </SectionCard>

      {/* Safety & Risk */}
      <SectionCard title="Environmental Risks & Fire Protection" description="Evaluate site flood history and nearby fire hazards">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField label="Ground Flood Risk Level">
            <select
              className="w-full px-3 py-2 text-xs rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800"
              value={feasibility.floodRisk || "none"}
              onChange={(e) => setFeasibility({ ...feasibility, floodRisk: e.target.value as any })}
            >
              <option value="none">None — High ground</option>
              <option value="low">Low — Minor puddle runoff</option>
              <option value="medium">Medium — Periodic waterlogging</option>
              <option value="high">High — History of severe flooding</option>
            </select>
          </FormField>

          <div className="flex items-center justify-between p-3.5 bg-surface-50 dark:bg-surface-800/40 rounded-xl border border-surface-200 dark:border-surface-700 self-end">
            <span className="text-xs font-semibold text-surface-900 dark:text-surface-100">Water Ingress / Seepage Risk</span>
            <input
              type="checkbox"
              className="w-5 h-5 accent-rose-500 rounded cursor-pointer"
              checked={feasibility.waterIngressRisk || false}
              onChange={(e) => setFeasibility({ ...feasibility, waterIngressRisk: e.target.checked })}
            />
          </div>
        </div>

        <div className="space-y-2 pt-4 border-t border-surface-200 dark:border-surface-800 mt-4">
          <div className="flex items-center justify-between p-3 bg-surface-50 dark:bg-surface-800/40 rounded-lg text-xs">
            <span className="font-semibold text-surface-900 dark:text-surface-100">Fire Detection Sensors Nearby</span>
            <input
              type="checkbox"
              className="w-4 h-4 accent-brand-500 cursor-pointer"
              checked={feasibility.fireDetection || false}
              onChange={(e) => setFeasibility({ ...feasibility, fireDetection: e.target.checked })}
            />
          </div>
          <div className="flex items-center justify-between p-3 bg-surface-50 dark:bg-surface-800/40 rounded-lg text-xs">
            <span className="font-semibold text-surface-900 dark:text-surface-100">Fire Hydrant / Suppression Line Available</span>
            <input
              type="checkbox"
              className="w-4 h-4 accent-brand-500 cursor-pointer"
              checked={feasibility.fireSuppression || false}
              onChange={(e) => setFeasibility({ ...feasibility, fireSuppression: e.target.checked })}
            />
          </div>
          <div className="flex items-center justify-between p-3 bg-surface-50 dark:bg-surface-800/40 rounded-lg text-xs">
            <span className="font-semibold text-surface-900 dark:text-surface-100">Combustible Materials Stored Nearby</span>
            <input
              type="checkbox"
              className="w-4 h-4 accent-rose-500 cursor-pointer"
              checked={feasibility.combustiblesNearby || false}
              onChange={(e) => setFeasibility({ ...feasibility, combustiblesNearby: e.target.checked })}
            />
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
