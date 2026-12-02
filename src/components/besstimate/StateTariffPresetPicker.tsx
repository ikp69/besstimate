"use client";

import React, { useState } from "react";
import {
  Zap,
  Building2,
  Check,
  ChevronDown,
  Info,
  Layers,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Clock,
  TrendingUp,
} from "lucide-react";
import {
  getAllStates,
  getStateTariffs,
  getTariffPreset,
  convertPresetToTariffConfig,
  calculateTodArbitrageSpread,
  type TariffPreset,
} from "@/lib/tariffs";
import type { TariffConfig } from "@/lib/types";

interface StateTariffPresetPickerProps {
  currentTariff?: Partial<TariffConfig>;
  onApplyPreset: (updatedTariff: Partial<TariffConfig>) => void;
  className?: string;
}

export function StateTariffPresetPicker({
  currentTariff,
  onApplyPreset,
  className = "",
}: StateTariffPresetPickerProps) {
  const allStates = getAllStates();
  const [selectedStateId, setSelectedStateId] = useState<string>("uttar-pradesh");

  const stateDef = getStateTariffs(selectedStateId) || allStates[0] ? getStateTariffs(allStates[0].stateId) : undefined;
  const presets = stateDef?.presets || [];

  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    presets[0]?.id || "UPPCL_HV1_A_11KV"
  );
  const activePreset = presets.find((p) => p.id === selectedPresetId) || presets[0];

  const [selectedSeason, setSelectedSeason] = useState<string>(
    activePreset?.defaultSeason || "Winter (Oct-Mar)"
  );
  const [applied, setApplied] = useState(false);

  // When state changes, default to first preset in that state
  const handleStateChange = (newStateId: string) => {
    setSelectedStateId(newStateId);
    const def = getStateTariffs(newStateId);
    if (def && def.presets.length > 0) {
      setSelectedPresetId(def.presets[0].id);
      setSelectedSeason(def.presets[0].defaultSeason);
    }
  };

  const handlePresetSelect = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = presets.find((p) => p.id === presetId);
    if (preset) {
      setSelectedSeason(preset.defaultSeason);
    }
  };

  const arbitrage = activePreset ? calculateTodArbitrageSpread(activePreset, selectedSeason) : null;

  const handleApply = () => {
    if (!activePreset) return;
    const converted = convertPresetToTariffConfig(activePreset, currentTariff, selectedSeason);
    onApplyPreset(converted);
    setApplied(true);
    setTimeout(() => setApplied(false), 3000);
  };

  return (
    <div
      className={`rounded-2xl border border-blue-200/90 bg-gradient-to-br from-blue-50/60 via-white to-indigo-50/40 p-5 sm:p-6 shadow-sm ${className}`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-blue-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold shadow-xs">
              <Zap className="w-3.5 h-3.5" />
            </span>
            <h3 className="text-sm font-bold text-slate-900">
              State Electricity Tariff & Time-of-Day (ToD) Presets
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase">
              Official Orders
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Auto-populate statutory tariff rates and seasonal ToD slabs from State Electricity Regulatory Commissions (SERC).
          </p>
        </div>

        {/* State Dropdown */}
        <div className="flex items-center gap-2 shrink-0">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            State / UT:
          </label>
          <select
            value={selectedStateId}
            onChange={(e) => handleStateChange(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-2xs"
          >
            {allStates.map((s) => (
              <option key={s.stateId} value={s.stateId}>
                {s.stateName} ({s.presetCount} Presets)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Commission & Order Provenance Banner */}
      {stateDef && (
        <div className="my-3.5 px-3.5 py-2 rounded-xl bg-blue-100/60 border border-blue-200/60 flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2 text-blue-900">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="font-semibold">{stateDef.regulatoryCommission}</span>
            <span className="text-blue-400">•</span>
            <span className="text-blue-800">{stateDef.effectiveYear}</span>
          </div>
          <span className="text-[10px] text-blue-700 font-medium truncate max-w-xs hidden md:inline">
            {stateDef.officialGazetteReference}
          </span>
        </div>
      )}

      {/* Preset Selector Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-4">
        {/* Left Column: Preset List */}
        <div className="space-y-2 md:col-span-1 max-h-80 overflow-y-auto pr-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-1">
            Select Category / Tariff Code:
          </span>
          {presets.map((p) => {
            const isSelected = p.id === selectedPresetId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetSelect(p.id)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? "bg-white border-blue-500 shadow-sm ring-2 ring-blue-500/20 text-slate-900"
                    : "bg-white/60 hover:bg-white border-slate-200 text-slate-700"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-xs text-blue-700">{p.categoryCode}</span>
                  <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                    {p.voltageGrade.split(" ")[0]}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900 mt-1 line-clamp-1">{p.title}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{p.shortDescription}</div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-mono font-semibold pt-1.5 border-t border-slate-100">
                  <span className="text-slate-600">₹{p.energyCharge}/{p.billingBasis}</span>
                  <span className="text-slate-500">₹{p.fixedDemandCharge}/mo</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right 2 Columns: Preset Details & Seasonal ToD */}
        {activePreset && (
          <div className="md:col-span-2 bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-col justify-between">
            <div>
              {/* Preset Meta Header */}
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-extrabold uppercase">
                      {activePreset.categoryCode}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{activePreset.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{activePreset.shortDescription}</p>
                </div>

                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Billing Basis</span>
                  <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded inline-block">
                    {activePreset.billingBasis} ({activePreset.voltageGrade})
                  </span>
                </div>
              </div>

              {/* Rate Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-3">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Base Energy Charge</span>
                  <span className="text-base font-extrabold text-slate-900">
                    ₹{activePreset.energyCharge.toFixed(2)}{" "}
                    <span className="text-[10px] font-normal text-slate-500">/ {activePreset.billingBasis}</span>
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Fixed Demand Charge</span>
                  <span className="text-base font-extrabold text-slate-900">
                    ₹{activePreset.fixedDemandCharge}{" "}
                    <span className="text-[10px] font-normal text-slate-500">/ {activePreset.fixedDemandUnit.split("/")[1]}</span>
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-100 col-span-2 sm:col-span-1">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 block flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" /> ToD Arbitrage Delta
                  </span>
                  <span className="text-base font-extrabold text-emerald-900">
                    {arbitrage && arbitrage.deltaPerKwh > 0 ? `₹${arbitrage.deltaPerKwh.toFixed(2)}` : "Flat Rate"}{" "}
                    {arbitrage && arbitrage.spreadPct > 0 && (
                      <span className="text-[10px] font-bold text-emerald-600">(+{arbitrage.spreadPct}%)</span>
                    )}
                  </span>
                </div>
              </div>

              {/* Seasonal ToD Tabs */}
              {activePreset.todApplicable && activePreset.seasonalWindows.length > 0 && (
                <div className="mt-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                      Statutory Time-of-Day Slabs:
                    </span>

                    {/* Season Toggle */}
                    {activePreset.seasonalWindows.length > 1 && (
                      <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[10px]">
                        {activePreset.seasonalWindows.map((sw) => (
                          <button
                            key={sw.seasonName}
                            type="button"
                            onClick={() => setSelectedSeason(sw.seasonName)}
                            className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-colors ${
                              selectedSeason === sw.seasonName
                                ? "bg-white text-blue-700 shadow-2xs font-bold"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {sw.seasonName.split(" ")[0]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Slabs list */}
                  <div className="space-y-1.5">
                    {(
                      activePreset.seasonalWindows.find((w) => w.seasonName === selectedSeason)?.slabs ||
                      activePreset.defaultTodSlabs
                    ).map((slab, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                          <span className="font-semibold text-slate-800">{slab.name}</span>
                          <span className="text-[11px] text-slate-400 font-mono">
                            ({slab.startHour}:00 – {slab.endHour}:00)
                          </span>
                        </div>
                        <span className="font-mono font-bold text-slate-900">
                          ₹{Number(slab.ratePerKwh).toFixed(2)} / kWh
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activePreset.notes && (
                <div className="mt-3 p-2 rounded-lg bg-amber-50/70 border border-amber-200/60 text-[10px] text-amber-900 flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{activePreset.notes}</span>
                </div>
              )}
            </div>

            {/* Apply Button */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-medium">
                {activePreset.orderReference}
              </span>

              <button
                type="button"
                onClick={handleApply}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white transition-all shadow-sm cursor-pointer ${
                  applied ? "bg-emerald-600" : "bg-blue-600 hover:bg-blue-700"
                }`}
              >
                {applied ? (
                  <>
                    <Check className="w-4 h-4" /> Applied to Survey Tariff!
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" /> Apply {activePreset.categoryCode} Preset
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
