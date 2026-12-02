"use client";

import React, { useState, useEffect } from "react";
import {
  Sliders,
  Save,
  RotateCcw,
  History,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Sun,
  ShieldCheck,
  Calendar,
  Info,
  Clock,
  RefreshCw,
  X,
  FileText,
  TrendingUp,
} from "lucide-react";
import type { Assumptions } from "@/lib/assumptions";
import { formatInrLakhs } from "@/lib/formatters";

interface ActiveAssumptionData {
  id: number;
  versionCode: string;
  isActive: boolean;
  assumptions: Assumptions;
  createdBy: number;
  createdByName?: string;
  createdAt: string;
}

interface AssumptionHistoryItem {
  id: number;
  versionCode: string;
  isActive: boolean;
  assumptions: Assumptions;
  createdBy: number;
  createdByName: string;
  createdAt: string;
}

export function AdminAssumptionsManager() {
  const [loading, setLoading] = useState(true);
  const [activeData, setActiveData] = useState<ActiveAssumptionData | null>(null);
  const [history, setHistory] = useState<AssumptionHistoryItem[]>([]);
  const [defaults, setDefaults] = useState<Assumptions | null>(null);
  const [labels, setLabels] = useState<Record<string, { label: string; unit: string; description: string }>>({});

  // Form edit state
  const [formValues, setFormValues] = useState<Assumptions | null>(null);
  const [dirty, setDirty] = useState(false);

  // Save Modal state
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [versionCodeInput, setVersionCodeInput] = useState("");
  const [recalculateSurveys, setRecalculateSurveys] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // History Drawer state
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [activatingVersionId, setActivatingVersionId] = useState<number | null>(null);

  // Notification state
  const [notification, setNotification] = useState<{ type: "success" | "error" | "info"; message: string } | null>(null);

  // Fetch initial data
  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/assumptions");
      if (!res.ok) {
        throw new Error("Failed to load assumption versions from server.");
      }
      const data = await res.json();
      if (data.success) {
        setActiveData(data.active);
        setHistory(data.history || []);
        setDefaults(data.defaults);
        setLabels(data.labels || {});
        setFormValues(data.active.assumptions);
        setDirty(false);
      }
    } catch (err: any) {
      console.error("Error loading assumptions:", err);
      setNotification({ type: "error", message: err.message || "Could not retrieve assumptions." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleInputChange = (key: keyof Assumptions, value: any) => {
    if (!formValues) return;
    const num = value === "" || value === null ? null : Number(value);
    setFormValues((prev) => (prev ? { ...prev, [key]: num } : null));
    setDirty(true);
  };

  const handleStringChange = (key: keyof Assumptions, value: string) => {
    if (!formValues) return;
    setFormValues((prev) => (prev ? { ...prev, [key]: value } : null));
    setDirty(true);
  };

  const handleResetToDefaults = () => {
    if (defaults) {
      setFormValues(defaults);
      setDirty(true);
      setNotification({ type: "info", message: "Form reset to baseline defaults. Click 'Save as New Version' to apply." });
    }
  };

  const openSaveModal = () => {
    // Generate suggested version code based on current date and rate
    const d = new Date();
    const month = d.toLocaleString("en-US", { month: "short" }).toUpperCase();
    const year = d.getFullYear();
    const rateK = formValues?.installedCostPerKwh ? Math.round(formValues.installedCostPerKwh / 1000) : 9;
    setVersionCodeInput(`COMMERCIAL-${year}-${month}-${rateK}K`);
    setIsSaveModalOpen(true);
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formValues || !versionCodeInput.trim()) return;

    try {
      setIsSubmitting(true);
      const res = await fetch("/api/admin/assumptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionCode: versionCodeInput.trim(),
          assumptions: formValues,
          recalculateSurveys,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save new assumption version.");
      }

      setIsSaveModalOpen(false);
      setNotification({
        type: "success",
        message: data.message || "Assumption version successfully activated and saved!",
      });
      await loadData();
    } catch (err: any) {
      console.error("Save assumption error:", err);
      setNotification({ type: "error", message: err.message || "Error saving assumptions." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActivateHistoryVersion = async (versionId: number, code: string) => {
    if (!confirm(`Switch active system assumptions to '${code}'? All new calculations will use this version.`)) {
      return;
    }

    try {
      setActivatingVersionId(versionId);
      const res = await fetch("/api/admin/assumptions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionId,
          recalculateSurveys: true,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to activate selected version.");
      }

      setNotification({
        type: "success",
        message: data.message || `Switched to ${code}!`,
      });
      await loadData();
      setIsHistoryOpen(false);
    } catch (err: any) {
      console.error("Activate version error:", err);
      setNotification({ type: "error", message: err.message || "Error activating version." });
    } finally {
      setActivatingVersionId(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center shadow-xs">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-blue-600 mb-3" />
        <p className="text-xs font-semibold text-slate-600">Loading active assumption models & version ledger...</p>
      </div>
    );
  }

  if (!formValues) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-rose-200 text-center">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
        <p className="text-sm font-bold text-slate-800">Failed to load system assumptions.</p>
        <button
          onClick={loadData}
          className="mt-3 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between text-xs font-semibold shadow-sm transition-all ${
            notification.type === "success"
              ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
              : notification.type === "info"
              ? "bg-blue-50 text-blue-900 border border-blue-200"
              : "bg-rose-50 text-rose-900 border border-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : notification.type === "info" ? (
              <Info className="w-4 h-4 text-blue-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="p-1 hover:bg-black/5 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header Banner & Active Status Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
              Active System Benchmark
            </span>
            <span className="text-xs font-mono font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
              {activeData?.versionCode}
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            System Sizing, Financial & Engineering Assumptions
          </h2>
          <p className="text-xs text-slate-500 max-w-2xl">
            Configure live turnkey equipment rates, battery degradation curves, and viability gates. All changes can be saved as new versions and immediately recomputed across client survey reports.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setIsHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition-all cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span>Version History ({history.length})</span>
          </button>

          <button
            type="button"
            onClick={handleResetToDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition-all cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={openSaveModal}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer ${
              dirty
                ? "bg-blue-600 hover:bg-blue-700 text-white ring-2 ring-blue-500/20 animate-pulse"
                : "bg-blue-600 hover:bg-blue-700 text-white"
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save as New Version & Activate</span>
          </button>
        </div>
      </div>

      {/* Quick Summary Metric Badges */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-500/10 to-teal-500/5 border border-emerald-500/20">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
            Storage Installed Rate
          </span>
          <div className="text-xl font-extrabold text-emerald-950 font-mono mt-0.5">
            ₹{Number(formValues.installedCostPerKwh || 0).toLocaleString("en-IN")}{" "}
            <span className="text-xs font-normal text-emerald-700">/ kWh</span>
          </div>
          <span className="text-[11px] text-emerald-700 font-medium mt-1 block">
            Turnkey container & pack baseline
          </span>
        </div>

        <div className="p-4 rounded-xl bg-gradient-to-br from-blue-500/10 to-indigo-500/5 border border-blue-500/20">
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">
            PCS Inverter Rate
          </span>
          <div className="text-xl font-extrabold text-blue-950 font-mono mt-0.5">
            ₹{Number(formValues.installedCostPerKw || 0).toLocaleString("en-IN")}{" "}
            <span className="text-xs font-normal text-blue-700">/ kW</span>
          </div>
          <span className="text-[11px] text-blue-700 font-medium mt-1 block">
            Bi-directional converter + switchgear
          </span>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Battery DoD / RTE / EOL
          </span>
          <div className="text-xl font-extrabold text-slate-900 font-mono mt-0.5">
            {formValues.dodPercent}% / {formValues.roundTripEfficiency}% / {formValues.eolSoHPercent}%
          </div>
          <span className="text-[11px] text-slate-500 font-medium mt-1 block">
            DoD / Round-Trip / Warranted SoH
          </span>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Payback Viability Thresholds
          </span>
          <div className="text-xl font-extrabold text-slate-900 font-mono mt-0.5">
            &le; {formValues.greenPaybackThreshold}y <span className="text-xs text-emerald-700 font-bold">(Green)</span> / &le; {formValues.amberPaybackThreshold}y <span className="text-xs text-amber-700 font-bold">(Amber)</span>
          </div>
          <span className="text-[11px] text-slate-500 font-medium mt-1 block">
            O&amp;M: {formValues.omPercent}% / GST: {formValues.gstRatePercent}%
          </span>
        </div>
      </div>

      {/* Grid of 4 Edit Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Commercial & Turnkey Pricing Benchmarks */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Commercial &amp; Pricing Benchmarks</h3>
              <p className="text-xs text-slate-500">Live turnkey costs, O&amp;M, GST, and economic viability gates</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Installed Storage Cost (₹/kWh)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">₹</span>
                <input
                  type="number"
                  step="100"
                  value={formValues.installedCostPerKwh ?? ""}
                  onChange={(e) => handleInputChange("installedCostPerKwh", e.target.value)}
                  className="w-full pl-7 pr-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 bg-emerald-50/20"
                />
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                Containerized LFP battery pack (Template benchmark: ₹8,851/kWh storage, ₹12,320/kW PCS).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                PCS Inverter Cost (₹/kW)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">₹</span>
                <input
                  type="number"
                  step="100"
                  value={formValues.installedCostPerKw ?? ""}
                  onChange={(e) => handleInputChange("installedCostPerKw", e.target.value)}
                  className="w-full pl-7 pr-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                Bi-directional grid-forming inverter &amp; protection skid.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Fixed EMS Setup Cost (₹)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">₹</span>
                <input
                  type="number"
                  step="10000"
                  value={formValues.fixedEmsCost ?? ""}
                  onChange={(e) => handleInputChange("fixedEmsCost", e.target.value)}
                  className="w-full pl-7 pr-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                One-time fixed Energy Management System fee for setup (Default: ₹13,50,000 pre-GST).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Solar PV Benchmark (₹/Wp)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">₹</span>
                <input
                  type="number"
                  step="0.1"
                  value={formValues.solarCostPerWp ?? ""}
                  onChange={(e) => handleInputChange("solarCostPerWp", e.target.value)}
                  className="w-full pl-7 pr-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                Benchmark rate per Wp (Default: ₹13.50/Wp pre-GST, 630Wp @ ₹8,505).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Annual O&amp;M Cost (%)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.1"
                  value={formValues.omPercent ?? ""}
                  onChange={(e) => handleInputChange("omPercent", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">%</span>
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                Annual maintenance percentage of turnkey CAPEX (Default: 0% — BESS has zero routine O&amp;M).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                GST Tax Rate (%)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="1"
                  value={formValues.gstRatePercent ?? ""}
                  onChange={(e) => handleInputChange("gstRatePercent", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">%</span>
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                Standard Indian Goods and Services Tax (Default: 18%).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Green Payback Ceiling (Years)
              </label>
              <input
                type="number"
                step="0.5"
                value={formValues.greenPaybackThreshold ?? ""}
                onChange={(e) => handleInputChange("greenPaybackThreshold", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Simple payback &le; this number yields Green verdict (Default: 5.0y).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Amber Payback Ceiling (Years)
              </label>
              <input
                type="number"
                step="0.5"
                value={formValues.amberPaybackThreshold ?? ""}
                onChange={(e) => handleInputChange("amberPaybackThreshold", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Simple payback &le; this yields Amber; greater yields Red (Default: 8.0y).
              </p>
            </div>
          </div>
        </div>

        {/* Card 2: Battery Technical & Degradation Parameters */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="p-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Battery Physical &amp; Degradation Parameters</h3>
              <p className="text-xs text-slate-500">DoD, Round-Trip Efficiency, EOL SoH, and Reserve Margin</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Depth of Discharge (DoD %)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="1"
                  min="50"
                  max="100"
                  value={formValues.dodPercent ?? ""}
                  onChange={(e) => handleInputChange("dodPercent", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">%</span>
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                Lith-On LFP safe operating discharge window (Default: 90%).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Round-Trip Efficiency (RTE %)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.5"
                  min="50"
                  max="100"
                  value={formValues.roundTripEfficiency ?? ""}
                  onChange={(e) => handleInputChange("roundTripEfficiency", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">%</span>
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                AC-to-AC round-trip efficiency (Default: 92%).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                EOL State of Health (SoH %)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="1"
                  min="50"
                  max="100"
                  value={formValues.eolSoHPercent ?? ""}
                  onChange={(e) => handleInputChange("eolSoHPercent", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">%</span>
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                Warranted residual capacity at Year 10 (Default: 80%).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Reserve Safety Margin (%)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="50"
                  value={formValues.reserveMarginPercent ?? ""}
                  onChange={(e) => handleInputChange("reserveMarginPercent", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">%</span>
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">
                Engineering buffer for Recommended package (Default: 10%).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Daily Operating Cycles
              </label>
              <input
                type="number"
                step="0.1"
                min="0.5"
                max="3.0"
                value={formValues.dailyCycles ?? ""}
                onChange={(e) => handleInputChange("dailyCycles", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Max cycles per day (1.0 = single peak shave; 1.5 = solar + peak).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                DC Auxiliary Standby (kW)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formValues.auxiliaryStandbyKw ?? ""}
                onChange={(e) => handleInputChange("auxiliaryStandbyKw", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                HVAC/BMS auxiliary power during outage (Default: 0.328 kW).
              </p>
            </div>
          </div>
        </div>

        {/* Card 3: Solar & Operational Parameters */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700 border border-amber-100">
              <Sun className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Solar &amp; Operational Dispatch Parameters</h3>
              <p className="text-xs text-slate-500">Solar yields, peak shaving duration, and diesel parameters</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Solar Yield Hours (h/day)
              </label>
              <input
                type="number"
                step="0.1"
                value={formValues.solarYieldHours ?? ""}
                onChange={(e) => handleInputChange("solarYieldHours", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Effective daily peak sun hours for India (Default: 4.5h).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Solar Export Fraction
              </label>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1.0"
                value={formValues.exportFraction ?? ""}
                onChange={(e) => handleInputChange("exportFraction", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Fraction of solar output available for storage (Default: 0.30).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Solar System Derating
              </label>
              <input
                type="number"
                step="0.01"
                min="0.5"
                max="1.0"
                value={formValues.solarSystemDerating ?? ""}
                onChange={(e) => handleInputChange("solarSystemDerating", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                DC-to-AC solar balance of system factor (Default: 0.82).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Peak Shaving Duration (Hours)
              </label>
              <input
                type="number"
                step="0.5"
                value={formValues.peakDurationHours ?? ""}
                onChange={(e) => handleInputChange("peakDurationHours", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Target duration of evening peak demand window (Default: 2.0h).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Specific Fuel Consumption (L/kWh)
              </label>
              <input
                type="number"
                step="0.01"
                value={formValues.specificFuelConsumption ?? ""}
                onChange={(e) => handleInputChange("specificFuelConsumption", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                DG diesel consumption efficiency (Default: 0.25 L/kWh).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Annual Operating Days
              </label>
              <input
                type="number"
                step="5"
                min="200"
                max="365"
                value={formValues.annualOperatingDays ?? ""}
                onChange={(e) => handleInputChange("annualOperatingDays", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Facility billable commercial days per year (Default: 300).
              </p>
            </div>
          </div>
        </div>

        {/* Card 4: Feasibility Thresholds & Data Confidence */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Feasibility Gating &amp; Audit Thresholds</h3>
              <p className="text-xs text-slate-500">Physical installation constraints and data sufficiency gates</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Min BESS Area (m²)
              </label>
              <input
                type="number"
                step="1"
                value={formValues.minBessAreaSqm ?? ""}
                onChange={(e) => handleInputChange("minBessAreaSqm", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Minimum space required to pass G-SPACE gate (Default: 6 m²).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Max Cable Run (m)
              </label>
              <input
                type="number"
                step="5"
                value={formValues.maxCableRunM ?? ""}
                onChange={(e) => handleInputChange("maxCableRunM", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Hard limit for cable length to main panel (Default: 100m).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Warn Cable Run (m)
              </label>
              <input
                type="number"
                step="5"
                value={formValues.warnCableRunM ?? ""}
                onChange={(e) => handleInputChange("warnCableRunM", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Soft limit triggering engineering review warning (Default: 50m).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                Min Readings for High Confidence
              </label>
              <input
                type="number"
                step="1"
                value={formValues.minReadingsWarning ?? ""}
                onChange={(e) => handleInputChange("minReadingsWarning", e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              <p className="text-[10px] text-slate-500 leading-tight">
                Interval meter readings threshold (Default: 10).
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Save Modal */}
      {isSaveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
                  <Save className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Save &amp; Activate Assumptions</h3>
              </div>
              <button
                onClick={() => setIsSaveModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="space-y-4 pt-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 block">
                  Version Identifier Code <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={versionCodeInput}
                  onChange={(e) => setVersionCodeInput(e.target.value)}
                  placeholder="e.g. COMMERCIAL-2026-OCT-18K"
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold text-slate-900 border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 uppercase"
                />
                <p className="text-[11px] text-slate-500">
                  Unique identifier code recorded in calculation ledger audit trails.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-blue-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-blue-900">
                  <Info className="w-3.5 h-3.5 text-blue-600" />
                  <span>Key Summary of Values to Activate</span>
                </div>
                <div className="font-mono text-[11px] text-blue-900 pt-1 space-y-0.5">
                  <div>Storage Rate: <strong>₹{Number(formValues.installedCostPerKwh || 0).toLocaleString("en-IN")}/kWh</strong></div>
                  <div>Inverter Rate: <strong>₹{Number(formValues.installedCostPerKw || 0).toLocaleString("en-IN")}/kW</strong></div>
                  <div>DoD: <strong>{formValues.dodPercent}%</strong> | RTE: <strong>{formValues.roundTripEfficiency}%</strong> | EOL: <strong>{formValues.eolSoHPercent}%</strong></div>
                </div>
              </div>

              <div className="flex items-start gap-2 pt-1">
                <input
                  type="checkbox"
                  id="recalcCheck"
                  checked={recalculateSurveys}
                  onChange={(e) => setRecalculateSurveys(e.target.checked)}
                  className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <label htmlFor="recalcCheck" className="text-xs text-slate-700 leading-tight cursor-pointer">
                  <strong>Automatically recalculate all submitted surveys</strong>
                  <span className="block text-[11px] text-slate-500 mt-0.5">
                    Recomputes sizing, CAPEX, and payback for existing surveys so their client reports immediately reflect the new rate.
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !versionCodeInput.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-all disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving &amp; Recalculating...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Activate Version</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Version History Drawer / Modal */}
      {isHistoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[85vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Assumption Version Ledger</h3>
                  <p className="text-xs text-slate-500">Audit trail of previously activated commercial &amp; technical models</p>
                </div>
              </div>
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto py-4 space-y-3 flex-1">
              {history.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-8">No historical versions recorded yet.</p>
              ) : (
                history.map((ver) => (
                  <div
                    key={ver.id}
                    className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      ver.isActive
                        ? "bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-300"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">{ver.versionCode}</span>
                        {ver.isActive && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Currently Active
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                        <span>Created by <strong>{ver.createdByName}</strong></span>
                        <span>•</span>
                        <span>{new Date(ver.createdAt).toLocaleDateString()}</span>
                      </div>
                      <div className="font-mono text-xs text-slate-700 flex items-center gap-3 pt-1">
                        <span>Storage: <strong>₹{Number(ver.assumptions?.installedCostPerKwh || 0).toLocaleString("en-IN")}/kWh</strong></span>
                        <span>PCS: <strong>₹{Number(ver.assumptions?.installedCostPerKw || 0).toLocaleString("en-IN")}/kW</strong></span>
                        <span>DoD: <strong>{ver.assumptions?.dodPercent}%</strong></span>
                      </div>
                    </div>

                    {!ver.isActive && (
                      <button
                        type="button"
                        disabled={activatingVersionId === ver.id}
                        onClick={() => handleActivateHistoryVersion(ver.id, ver.versionCode)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white shadow-xs transition-all cursor-pointer self-start sm:self-auto shrink-0 disabled:opacity-50"
                      >
                        {activatingVersionId === ver.id ? "Activating..." : "Rollback to This"}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 text-right shrink-0">
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Close Ledger
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
