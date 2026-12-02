"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import { DEFAULT_ASSUMPTIONS, ASSUMPTION_LABELS, type Assumptions } from "@/lib/assumptions";
import { useReportData } from "@/lib/shared";
import {
  Sliders,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Save,
  Info,
  Clock,
  Sparkles,
} from "lucide-react";

export default function AssumptionsPage() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[3] || "srv-001";
  const { updateSurveyData } = useSurveys();

  const {
    loading,
    targetRecord: record,
    finalActiveAssumptions: activeAssumptions,
  } = useReportData(surveyId);

  // Controlled form state for live interactive edits
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [auditLog, setAuditLog] = useState<any[]>([]);

  // Initialize form data when report data loads
  useEffect(() => {
    if (activeAssumptions && Object.keys(activeAssumptions).length > 0) {
      setFormData((prev) => {
        // Only hydrate if user hasn't made uncommitted changes
        if (!isDirty || Object.keys(prev).length === 0) {
          return {
            ...DEFAULT_ASSUMPTIONS,
            ...activeAssumptions,
            eolSoHPercent: activeAssumptions.eolSoHPercent ?? DEFAULT_ASSUMPTIONS.eolSoHPercent,
            reserveMarginPercent: activeAssumptions.reserveMarginPercent ?? activeAssumptions.ageingReserveMargin ?? DEFAULT_ASSUMPTIONS.reserveMarginPercent,
            installedCostPerKwh: activeAssumptions.installedCostPerKwh ?? DEFAULT_ASSUMPTIONS.installedCostPerKwh,
            installedCostPerKw: activeAssumptions.installedCostPerKw ?? DEFAULT_ASSUMPTIONS.installedCostPerKw,
            omPercent: activeAssumptions.omPercent ?? DEFAULT_ASSUMPTIONS.omPercent ?? 0,
          };
        }
        return prev;
      });
    }
  }, [activeAssumptions, isDirty]);

  if (loading && (!record || !record.survey?.institutionName)) {
    return (
      <div className="space-y-6 font-sans">
        <div className="bg-white rounded-2xl border border-slate-200 p-12 shadow-sm text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-brand-brightblue mb-3" />
          <p className="text-xs font-semibold text-slate-600">Loading engineering assumptions and financial parameters...</p>
        </div>
      </div>
    );
  }

  const handleFieldChange = (key: keyof Assumptions, rawVal: string) => {
    const numVal = parseFloat(rawVal);
    const val = isNaN(numVal) ? (rawVal === "" ? "" : rawVal) : numVal;
    const oldVal = (formData[key] ?? activeAssumptions[key])?.toString() || "null";

    setFormData((prev) => ({
      ...prev,
      [key]: val,
    }));
    setIsDirty(true);

    setAuditLog((prev) => [
      {
        key,
        oldVal,
        newVal: rawVal || "null",
        user: record?.survey?.surveyorName || "Lead Electrical Engineer",
        time: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
  };

  const handleSaveAssumptions = async () => {
    try {
      setSaving(true);
      setFeedbackMsg(null);

      // Clean payload with numeric conversions
      const payload: Record<string, any> = { ...formData };
      payload.omPercent = 0; // Solid-state BESS has zero routine O&M
      payload.ageingReserveMargin = payload.reserveMarginPercent;

      const res = await fetch("/api/surveys/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          survey_id: surveyId,
          decision: record?.review?.decision || "APPROVE",
          comments: record?.review?.comments || "Assumptions updated via Assumptions Panel",
          assumptions_override: payload,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to persist assumptions.");
      }

      // Update local storage context as well
      updateSurveyData(surveyId, "assumptions", payload);
      setIsDirty(false);

      setFeedbackMsg({
        type: "success",
        text: "Engineering assumptions successfully saved! Live recalculations and sizing architecture have been authoritatively updated.",
      });
    } catch (err: any) {
      setFeedbackMsg({
        type: "error",
        text: err.message || "Failed to save assumptions.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    const standard: Record<string, any> = {
      ...DEFAULT_ASSUMPTIONS,
    };

    setFormData(standard);
    setIsDirty(true);

    setAuditLog((prev) => [
      {
        key: "ALL_PARAMETERS",
        oldVal: "Custom Overrides",
        newVal: "Lith-On Catalog Benchmarks (₹8,851/kWh, ₹12,320/kW, 80% EOL, 10% Margin)",
        user: record?.survey?.surveyorName || "Lead Electrical Engineer",
        time: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
  };

  const technicalKeys: (keyof Assumptions)[] = [
    "dodPercent",
    "roundTripEfficiency",
    "eolSoHPercent",
    "reserveMarginPercent",
    "growthMargin",
    "dailyCycles",
    "peakDurationHours",
    "specificFuelConsumption",
    "annualOperatingDays",
  ];

  const commercialKeys: (keyof Assumptions)[] = [
    "installedCostPerKwh",
    "installedCostPerKw",
    "omPercent",
    "greenPaybackThreshold",
    "amberPaybackThreshold",
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner & Control Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Sliders className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
                <span>Site-Specific Engineering Assumptions & Commercial Parameters</span>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                    Unsaved Changes
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Modifying parameters recalibrates system derating, financial payback, and BESS capacity for{" "}
                <strong className="text-slate-800 font-semibold">{record?.survey?.institutionName || "Azad Degree College"}</strong>.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
            title="Reset to Lith-On standard benchmarks (₹8,851/kWh Storage, ₹12,320/kW PCS, 80% EOL, 10% Reserve)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Lith-On Standards</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAssumptions}
            disabled={saving || !isDirty}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer"
          >
            {saving ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Saving Parameters...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Apply & Save to Project</span>
              </>
            )}
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div
          className={`p-4 rounded-xl text-xs font-semibold flex items-center gap-2.5 ${
            feedbackMsg.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          {feedbackMsg.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{feedbackMsg.text}</span>
        </div>
      )}

      {/* Inputs Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Battery & System Parameters */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span className="text-blue-600">⚡</span> Battery & Technical Performance Parameters
            </h3>
            <span className="text-[10px] text-slate-400 font-mono">Derating & Runtime</span>
          </div>

          <div className="space-y-3">
            {technicalKeys.map((key) => {
              const meta = ASSUMPTION_LABELS[key] || { label: key, unit: "", description: "" };
              const currentVal = formData[key] !== undefined ? formData[key] : (activeAssumptions[key] ?? "");

              return (
                <div
                  key={key}
                  className="flex items-center justify-between p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-white transition-all shadow-2xs"
                >
                  <div className="pr-4">
                    <label className="text-xs font-bold text-slate-800 block">{meta.label}</label>
                    <span className="text-[11px] text-slate-500 block mt-0.5">{meta.description}</span>
                  </div>
                  <div className="relative w-44 min-w-[170px] shrink-0">
                    <input
                      type="number"
                      step="any"
                      className="w-full px-3 py-1.5 text-xs font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 pr-16 shadow-2xs"
                      value={currentVal}
                      onChange={(e) => handleFieldChange(key, e.target.value)}
                    />
                    {meta.unit && (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 border border-slate-200 text-slate-600 pointer-events-none">
                        {meta.unit}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Commercial Pricing & Thresholds */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span className="text-emerald-600">💰</span> Lith-On Commercial Pricing & Financial Thresholds
            </h3>
            <span className="text-[10px] text-slate-400 font-mono">CAPEX & Payback</span>
          </div>

          <div className="space-y-3">
            {commercialKeys.map((key) => {
              const meta = ASSUMPTION_LABELS[key] || { label: key, unit: "", description: "" };
              const currentVal = formData[key] !== undefined ? formData[key] : (activeAssumptions[key] ?? "");

              return (
                <div
                  key={key}
                  className="flex items-center justify-between p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-white transition-all shadow-2xs"
                >
                  <div className="pr-4">
                    <label className="text-xs font-bold text-slate-800 block">{meta.label}</label>
                    <span className="text-[11px] text-slate-500 block mt-0.5">{meta.description}</span>
                  </div>
                  <div className="relative w-44 min-w-[170px] shrink-0">
                    <input
                      type="number"
                      step="any"
                      className="w-full px-3 py-1.5 text-xs font-mono font-bold text-slate-900 placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 pr-16 shadow-2xs"
                      value={currentVal}
                      placeholder="Set value"
                      onChange={(e) => handleFieldChange(key, e.target.value)}
                    />
                    {meta.unit && (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 border border-slate-200 text-slate-600 pointer-events-none">
                        {meta.unit}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Standard Lith-On commercial catalog: <strong>₹8,851 / kWh</strong> Storage, <strong>₹12,320 / kW</strong> PCS, and <strong>0% O&M</strong> for solid-state BESS. Click <em>"Reset to Lith-On Standards"</em> to apply catalog benchmarks across the project.
            </p>
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <span>📋</span> Engineering Audit Log ({auditLog.length} Parameter Changes)
          </h3>
          <span className="text-[11px] text-slate-500 font-medium">Session audit history</span>
        </div>
        {auditLog.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400 bg-slate-50/50">
            No parameter modifications made yet in this session.
          </div>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {auditLog.map((log, idx) => (
              <div key={idx} className="p-2.5 bg-slate-50 rounded-lg text-xs flex items-center justify-between font-mono border border-slate-200">
                <span className="text-blue-700 font-bold">{log.key}</span>
                <span className="text-slate-600">
                  <span className="text-slate-400 line-through mr-1">{log.oldVal}</span> → <span className="text-emerald-700 font-bold">{log.newVal}</span>
                </span>
                <span className="text-slate-500 text-[10px]">{log.user} @ {log.time}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
