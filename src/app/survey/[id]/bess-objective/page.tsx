"use client";

import { useCallback } from "react";
import { usePathname } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import { BESS_OBJECTIVE_LABELS, type BessObjectiveType, type BessObjective } from "@/lib/types";
import { PageHeader, SectionCard } from "@/components/besstimate";
import { useAutosaveStatus } from "../layout";

const OBJECTIVE_DESCRIPTIONS: Record<BessObjectiveType, string> = {
  backup: "Provide seamless power supply to critical campus loads during grid outages.",
  peak_shaving: "Reduce peak kVA demand charges by discharging battery during high load hours.",
  reduce_dg: "Displace expensive diesel generator runtime and cut campus fuel expenditure.",
  solar_storage: "Store excess rooftop solar generation during low-demand hours for evening use.",
  tod_arbitrage: "Charge battery during off-peak low tariff hours and discharge during peak tariff hours.",
  power_quality: "Improve campus power factor and stabilize voltage fluctuations.",
};

export default function BessObjectiveStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData } = useSurveys();
  const record = getSurvey(surveyId);
  const { triggerSave } = useAutosaveStatus();

  const objectives: BessObjective[] = record.objectives || [];

  const setObjectives = useCallback(
    (newObjs: BessObjective[]) => {
      updateSurveyData(surveyId, "objectives", newObjs);
      triggerSave();
    },
    [surveyId, updateSurveyData, triggerSave]
  );

  const toggleObjective = (objType: BessObjectiveType) => {
    const exists = objectives.find((o) => o.objective === objType);
    if (exists) {
      const filtered = objectives.filter((o) => o.objective !== objType);
      const reRanked = filtered.map((o, idx) => ({ ...o, priorityRank: idx + 1 }));
      setObjectives(reRanked);
    } else {
      setObjectives([
        ...objectives,
        {
          id: `obj-${Date.now()}`,
          surveyId,
          objective: objType,
          priorityRank: objectives.length + 1,
        },
      ]);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <PageHeader
        iconName="bess-objective"
        title="BESS Objective & Priorities"
        description="Select primary and secondary goals driving the battery energy storage investment."
        whyItMatters="The selected objectives directly configure the BESS dispatch strategy algorithm in the financial model (e.g. prioritizing backup reserve vs aggressive peak shaving)."
      />

      <SectionCard
        title={`Select & Rank Objectives * (${objectives.length} Selected)`}
        description="Tap cards in order of priority. Select at least 1 objective (Required). First selected item becomes Priority #1."
      >
        <div className="space-y-3">
          {(Object.keys(BESS_OBJECTIVE_LABELS) as BessObjectiveType[]).map((key) => {
            const obj = objectives.find((o) => o.objective === key);
            const isSelected = !!obj;

            return (
              <div
                key={key}
                onClick={() => toggleObjective(key)}
                className={`p-4 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                  isSelected
                    ? "bg-blue-50/70 border-brand-brightblue text-slate-900 shadow-xs"
                    : "bg-white border-slate-200 text-slate-700 hover:border-brand-brightblue/40 hover:bg-slate-50/50"
                }`}
              >
                <div className="flex items-center gap-3.5 flex-1 pr-4">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-colors ${
                      isSelected
                        ? "bg-brand-brightblue text-white shadow-xs"
                        : "bg-slate-100 text-slate-500 border border-slate-200"
                    }`}
                  >
                    {isSelected ? `#${obj.priorityRank}` : "+"}
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-slate-900">
                      {BESS_OBJECTIVE_LABELS[key]}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {OBJECTIVE_DESCRIPTIONS[key]}
                    </p>
                  </div>
                </div>

                {isSelected && (
                  <span className="text-xs text-brand-brightblue font-bold uppercase tracking-wider bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200 shrink-0">
                    Priority #{obj.priorityRank}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
