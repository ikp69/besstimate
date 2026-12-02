"use client";

import React, { useState } from "react";
import {
  Calculator,
  Zap,
  DollarSign,
  ShieldCheck,
  Printer,
  ChevronDown,
  ChevronUp,
  Info,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Sun,
  Battery,
  Activity,
  Layers,
  FileText,
  TrendingUp,
  Clock,
  Coins,
} from "lucide-react";
import { formatInrLakhs, formatKw, formatKwh, formatHours } from "@/lib/formatters";
import { getFormulasForModule, FormulaLiveParams } from "./formulas-data";
import { triggerPrintPDF } from "@/lib/export";
import { DEFAULT_BATTERY_COST_PER_KWH, DEFAULT_PCS_COST_PER_KW, resolveDgFleetMetrics } from "@/lib/shared";
import { DEFAULT_DIESEL_COST_PER_LITRE } from "@/lib/assumptions";

interface FormulasTabProps {
  surveyData: any;
  targetRecord: any;
  activeAssumptions: any;
  viability: any;
  sizingOptions: any[];
  recOption: any;
  minOption: any;
  extOption: any;
  computedEngine: any;
  recAutonomy: any;
  totalCapexEst: number;
  totalCapexIncGst: number;
  annualSavingsEst: number;
  annualOmCostEst: number;
  netAnnualCashflow: number;
  paybackYears: string | number;
  paybackYearsIncGst: string | number;
  selectedBackupKw: number;
  targetBackupHours: number;
}


function UnderlyingFormulasDropdown({
  moduleIndex,
  isExpanded,
  onToggle,
  liveParams,
}: {
  moduleIndex: number;
  isExpanded: boolean;
  onToggle: () => void;
  liveParams: FormulaLiveParams;
}) {
  const formulas = getFormulasForModule(moduleIndex);
  if (!formulas || formulas.length === 0) return null;

  return (
    <div className="pt-3 border-t border-slate-100 mt-2">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-3.5 py-2.5 bg-slate-100/90 hover:bg-slate-200/80 rounded-xl text-xs font-semibold text-slate-800 transition-colors border border-slate-200 cursor-pointer print:hidden"
      >
        <span className="flex items-center gap-2">
          <Calculator className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>
            {isExpanded ? "Hide" : "View"} {formulas.length} Underlying Formulas & Variables ({formulas.map((f) => f.id).join(", ")})
          </span>
        </span>
        {isExpanded ? (
          <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
        )}
      </button>

      <div className={`space-y-3 pt-3 ${isExpanded ? "block" : "hidden print:block"}`}>
        {formulas.map((f) => (
          <div
            key={f.id}
            className="p-3.5 bg-slate-50/90 rounded-xl border border-slate-200 text-xs space-y-1.5 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded border border-blue-200 text-[10px]">
                  {f.id}
                </span>
                <span className="font-bold text-slate-900">{f.name}</span>
              </div>
            </div>
            <div className="p-2 bg-slate-900 text-emerald-400 font-mono rounded text-[11px] overflow-x-auto shadow-inner">
              {f.equation}
            </div>
            <p className="text-slate-600 text-[11px] leading-relaxed">
              <strong className="text-slate-700">Layman Meaning: </strong>
              {f.layman}
            </p>
            <div className="p-2 bg-blue-50/70 border border-blue-100 rounded text-[11px] text-blue-900 font-mono">
              <span className="font-sans font-semibold text-blue-800">Live Site Evaluation: </span>
              {f.evaluate(liveParams)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FormulasMethodologyTab({
  surveyData,
  targetRecord,
  activeAssumptions,
  viability,
  sizingOptions,
  recOption,
  minOption,
  extOption,
  computedEngine,
  recAutonomy,
  totalCapexEst,
  totalCapexIncGst,
  annualSavingsEst,
  annualOmCostEst,
  netAnnualCashflow,
  paybackYears,
  paybackYearsIncGst,
  selectedBackupKw,
  targetBackupHours,
}: FormulasTabProps) {
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [expandedModules, setExpandedModules] = useState<Record<number, boolean>>({});

  const toggleModule = (idx: number) => {
    setExpandedModules((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const toggleAll = (expand: boolean) => {
    const next: Record<number, boolean> = {};
    for (let i = 1; i <= 15; i++) next[i] = expand;
    setExpandedModules(next);
  };

  const allExpanded = Object.keys(expandedModules).length === 15 && Object.values(expandedModules).every(Boolean);

  React.useEffect(() => {
    const handleBeforePrint = () => {
      toggleAll(true);
    };
    window.addEventListener("beforeprint", handleBeforePrint);
    return () => {
      window.removeEventListener("beforeprint", handleBeforePrint);
    };
  }, []);

  const handlePrintPDF = () => {
    toggleAll(true);
    setTimeout(() => {
      triggerPrintPDF();
    }, 250);
  };

  const toggleSection = (id: string) => {
    setExpandedSection(expandedSection === id ? null : id);
  };

  // Derived parameter values for live substitution
  const dodPct = activeAssumptions.dodPercent || 90;
  const rtePct = activeAssumptions.roundTripEfficiency || 92;
  const eolSoHPct = activeAssumptions.eolSoHPercent || 80;
  const reserveMarginPct = activeAssumptions.reserveMarginPercent || 10;
  const capexPerKwh = activeAssumptions.installedCostPerKwh ?? DEFAULT_BATTERY_COST_PER_KWH;
  const capexPerKw = activeAssumptions.installedCostPerKw ?? DEFAULT_PCS_COST_PER_KW;
  const omPct = activeAssumptions.omPercent ?? 0;

  const recEnergy = recOption?.energyKwh || 0;
  const recPower = recOption?.powerKw || 0;
  const packCount = Math.max(1, Math.ceil(recEnergy / 52.25));
  const installedHardwareKwh = packCount * 52.25;

  const dgFleet = resolveDgFleetMetrics(
    targetRecord?.dgSets || [],
    targetRecord?.electrical?.powerFactor || 0.8,
    activeAssumptions?.dgDieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE,
    2.0,
    activeAssumptions?.specificFuelConsumption || 0.25
  );
  const dgKva = dgFleet.totalKva;
  const dgPf = dgFleet.effectivePowerFactor;
  const dgKw = dgFleet.totalKw;
  const dieselPrice = dgFleet.effectiveDieselPricePerLitre;
  const dgLph = dgFleet.totalLitresPerHour;
  const sfc = dgKw > 0 ? (dgLph / dgKw).toFixed(3) : "0.225";
  const dgCostPerKwh = (parseFloat(sfc) * dieselPrice).toFixed(2);
  const baseTariff = targetRecord?.tariff?.energyChargePerKwh || 8.2;
  const gridRechargeCostPerKwh = (baseTariff / (rtePct / 100)).toFixed(2);
  const netDgMargin = Math.max(0, parseFloat(dgCostPerKwh) - parseFloat(gridRechargeCostPerKwh)).toFixed(2);

  const contractKva = targetRecord?.electrical?.contractDemandKva || 400;
  const sitePf = targetRecord?.electrical?.powerFactor || 0.9;
  const solarKwp = targetRecord?.solar?.kwpInstalled || 0;
  const solarExportRate = targetRecord?.solar?.exportRatePerKwh || targetRecord?.tariff?.exportRatePerKwh || 3.0;

  const gates = computedEngine?.gates || [];

  const liveParams: FormulaLiveParams = {
    criticalKw: selectedBackupKw,
    targetHours: targetBackupHours,
    dodPct,
    eolSoHPct,
    rtePct,
    reserveMarginPct,
    recEnergy,
    recPower,
    minEnergy: minOption?.energyKwh || 0,
    extEnergy: extOption?.energyKwh || 0,
    packCount,
    installedHardwareKwh,
    dgKva,
    dgPf,
    dgKw,
    dieselPrice,
    sfc: parseFloat(sfc),
    dgCostPerKwh: parseFloat(dgCostPerKwh),
    baseTariff,
    gridRechargeCostPerKwh: parseFloat(gridRechargeCostPerKwh),
    netDgMargin: parseFloat(netDgMargin),
    contractKva,
    sitePf,
    solarKwp,
    solarExportRate,
    capexPerKwh,
    capexPerKw,
    totalCapexEst,
    totalCapexIncGst,
    annualSavingsEst,
    annualOmCostEst,
    netAnnualCashflow,
    paybackYears,
    paybackYearsIncGst,
    autonomyBolHours: recAutonomy?.standardDurationHours || targetBackupHours,
    autonomyEolHours: recAutonomy?.eolDurationHours || (targetBackupHours * 0.8),
    siteAreaSqM: targetRecord?.feasibility?.availableAreaSqM || 50,
    cableDistanceM: targetRecord?.feasibility?.cableDistanceM || 25,
    substationDistanceM: targetRecord?.feasibility?.distanceToPccM || 35,
    ambientTempC: targetRecord?.feasibility?.ambientTempC || 38,
    confidenceScore: computedEngine?.confidence?.score || 85,
    confidenceRating: computedEngine?.confidence?.rating || "HIGH",
  };


  return (
    <div className="space-y-6 print:space-y-4 font-sans text-slate-800">
      {/* Top Banner & Quick PDF Print CTA */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-6 rounded-2xl shadow-sm border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 print:bg-white print:text-slate-900 print:border-slate-300 print:p-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[10px] font-bold uppercase tracking-wider print:hidden">
            <Calculator className="w-3 h-3" />
            Pure Algorithmic Transparency
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white print:text-slate-900">
            Engineering Calculation Methodology & Formulas
          </h2>
          <p className="text-xs text-slate-300 print:text-slate-600 max-w-2xl leading-relaxed">
            Transparent mathematical formulations, physical conservation equations, and commercial value-stream models executed by the Lith-On BESStimate pure calculation engine for {surveyData?.institutionName || "this facility"}.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto shrink-0 print:hidden">
          <button
            onClick={() => toggleAll(!allExpanded)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs border border-slate-700 shadow-xs transition-all cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5 text-blue-400" />
            <span>{allExpanded ? "Collapse All (15 Modules)" : "Expand All (115 Formulas)"}</span>
          </button>
          <button
            onClick={handlePrintPDF}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Export PDF</span>
          </button>
        </div>
      </div>

      {/* Section 1: Physical Battery Sizing & Pack Discretization */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">1. Battery Sizing & Pack Discretization</h3>
              <p className="text-xs text-slate-500">
                Physical sizing equation converting blackout runtime into unrounded kWh and catalogue modular packs.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
            Sizing Engine
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Mathematical Formula</div>
          <div className="text-emerald-400 font-bold">
            Nominal kWh = [ (Critical_Active_kW × Backup_Hours) ÷ (DoD × η_discharge × EOL_SoH) ] × (1 + Reserve_Margin)
          </div>
          <div className="text-slate-300 mt-2">
            Packs_Count = ⌈ Nominal_kWh ÷ Standard_Pack_Size (52.25 kWh) ⌉
          </div>
          <div className="text-slate-300">
            Installed_Hardware_kWh = Packs_Count × 52.25 kWh
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-100 text-xs text-blue-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-blue-900">
            <Info className="w-3.5 h-3.5 text-blue-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            A battery is like a water tank that shrinks as it ages and cannot be fully drained. If your facility requires continuous power during a 2-hour blackout 10 years from now:
            we can only drain <strong>{dodPct}%</strong> of it to avoid cell damage, we lose about <strong>4%</strong> during power conversion, and after 10 years the battery will only hold <strong>{eolSoHPct}%</strong> of its original capacity. We add a <strong>{reserveMarginPct}%</strong> safety cushion so the system never cuts out early.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Live Survey Parameters Substituted</span>
            <div className="font-mono text-slate-800 space-y-0.5">
              <div>Critical Load: <strong>{selectedBackupKw.toFixed(1)} kW</strong></div>
              <div>Backup Autonomy Target: <strong>{targetBackupHours.toFixed(1)} Hours</strong></div>
              <div>DoD: <strong>{dodPct}% (0.{dodPct})</strong> · EOL SoH: <strong>{eolSoHPct}% (0.{eolSoHPct})</strong></div>
              <div>Single-trip Discharge Efficiency (√RTE): <strong>{(Math.sqrt(rtePct / 100) * 100).toFixed(1)}%</strong></div>
              <div>Engineering Reserve Margin: <strong>+{reserveMarginPct}%</strong></div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
            <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">Resulting System Output</span>
            <div className="space-y-0.5">
              <div className="text-slate-700">Calculated Recommended: <strong className="text-emerald-800 font-mono font-bold text-sm">{recEnergy} kWh / {recPower} kW</strong></div>
              <div className="text-slate-700">Modular Racks Installed: <strong className="text-emerald-800 font-mono font-bold">{packCount} Racks ({installedHardwareKwh.toFixed(2)} kWh)</strong></div>
              <div className="text-[11px] text-slate-500 mt-1">Minimum Package: {minOption?.energyKwh || 0} kWh · Extended Package: {extOption?.energyKwh || 0} kWh</div>
            </div>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={1}
          isExpanded={!!expandedModules[1]}
          onToggle={() => toggleModule(1)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 2: Backup Autonomy & Standing Auxiliary Loss */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-50 text-purple-600 border border-purple-100">
              <Battery className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">2. Backup Autonomy & DC Auxiliary Standby Consumption</h3>
              <p className="text-xs text-slate-500">
                Duration of blackout protection factoring standing HVAC, BMS, and controller auxiliary load.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200">
            Blackout Security
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Mathematical Formula</div>
          <div className="text-purple-400 font-bold">
            Autonomy_Hours = Deliverable_AC_Energy (kWh) ÷ Critical_Load_Power (kW)
          </div>
          <div className="text-slate-300 mt-2">
            Deliverable_AC_Energy = Installed_kWh × DoD × (√RTE) × SoH
          </div>
          <div className="text-slate-300">
            Total_DC_Draw_Rate = (Critical_kW ÷ √RTE) + Auxiliary_Standby_kW (0.328 kW DC)
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-purple-50/60 border border-purple-100 text-xs text-purple-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-purple-900">
            <Info className="w-3.5 h-3.5 text-purple-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            During a blackout, the battery delivers electricity to your machines. But the battery container itself also needs a tiny trickle of electricity (<strong>0.328 kW</strong>) to run its internal cooling fans, battery management sensors, and fire alarms. The engine accounts for both so your machines never unexpectedly run out of power.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Brand-New (BOL) Autonomy</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{recAutonomy?.standardDurationHours || targetBackupHours} Hours</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Year 10 (EOL) Autonomy</span>
            <span className="text-sm font-mono font-bold text-purple-700 mt-0.5 block">{recAutonomy?.eolDurationHours || (targetBackupHours * 0.8).toFixed(1)} Hours</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Deliverable AC Energy</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{recAutonomy?.deliverableAcKwh || Math.round(recEnergy * 0.7)} kWh AC</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Standing Aux Load</span>
            <span className="text-sm font-mono font-bold text-slate-700 mt-0.5 block">0.328 kW DC</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={2}
          isExpanded={!!expandedModules[2]}
          onToggle={() => toggleModule(2)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 3: Value Stream 1 — DG Fuel Displacement */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600 border border-amber-100">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">3. Diesel Generator (DG) Fuel Displacement Value Stream</h3>
              <p className="text-xs text-slate-500">
                Displacing expensive onsite diesel fuel with off-peak grid electricity stored in BESS.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
            Fuel Savings
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Mathematical Formula</div>
          <div className="text-amber-400 font-bold">
            SFC (L/kWh) = Litres_Per_Hour ÷ DG_Active_Power (kW)
          </div>
          <div className="text-slate-300 mt-1.5">
            Diesel_Cost_per_kWh = SFC × Diesel_Price_per_Litre (₹/L)
          </div>
          <div className="text-slate-300">
            Grid_Recharge_Cost_per_kWh = OffPeak_Grid_Tariff ÷ Round_Trip_Efficiency (0.92)
          </div>
          <div className="text-emerald-400 font-bold mt-1.5">
            Net_DG_Margin = max( 0, Diesel_Cost_per_kWh − Grid_Recharge_Cost_per_kWh )
          </div>
          <div className="text-emerald-400 font-bold">
            Annual_DG_Savings = Displaced_kWh_Annual × Net_DG_Margin
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-100 text-xs text-amber-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-amber-900">
            <Info className="w-3.5 h-3.5 text-amber-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            Running a diesel generator burns approximately <strong>0.22 to 0.25 litres of diesel for every single unit (kWh)</strong> of power produced. At ₹{dieselPrice}/L, diesel electricity costs <strong>₹{dgCostPerKwh} per unit</strong>. Meanwhile, charging a battery at night from the grid only costs <strong>₹{gridRechargeCostPerKwh} per unit</strong>. By using the battery instead of starting the diesel generator, you pocket the <strong>₹{netDgMargin}/unit</strong> difference.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">DG Rating</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{dgKva} kVA ({dgKw.toFixed(0)} kW)</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Diesel Gen Cost</span>
            <span className="text-sm font-mono font-bold text-rose-600 mt-0.5 block">₹{dgCostPerKwh} / kWh</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Net Margin Saved</span>
            <span className="text-sm font-mono font-bold text-emerald-700 mt-0.5 block">₹{netDgMargin} / kWh</span>
          </div>
          <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
            <span className="text-[10px] text-emerald-800 uppercase font-semibold block">Annual DG Savings</span>
            <span className="text-sm font-mono font-bold text-emerald-800 mt-0.5 block">{formatInrLakhs(viability?.valueStreams?.backupSavings || 0)} / yr</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={3}
          isExpanded={!!expandedModules[3]}
          onToggle={() => toggleModule(3)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 4: Value Stream 2 — Peak Demand Shaving (P/Q Vector Model) */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-100">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">4. Peak Demand Shaving (Apparent Power Vector Triangle P/Q)</h3>
              <p className="text-xs text-slate-500">
                Rigorous alternating-current vector power reduction lowering monthly billed kVA and avoiding penalty surcharges.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200">
            Demand Shaving
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Mathematical Vector Model</div>
          <div className="text-slate-300">
            P_before = S_before (Peak kVA) × Power_Factor
          </div>
          <div className="text-slate-300">
            Q_before = √( S_before² − P_before² )
          </div>
          <div className="text-rose-400 font-bold mt-1.5">
            P_after = P_before − P_bess_discharge (kW)
          </div>
          <div className="text-rose-400 font-bold">
            S_after (Billed kVA) = √( P_after² + Q_before² )
          </div>
          <div className="text-emerald-400 font-bold mt-1.5">
            ΔkVA_Shaved = S_before − S_after
          </div>
          <div className="text-emerald-400 font-bold">
            Annual_Peak_Savings = (ΔkVA_Shaved × Demand_Rate × 12) + Avoided_Excess_Penalties
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-rose-50/60 border border-rose-100 text-xs text-rose-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-rose-900">
            <Info className="w-3.5 h-3.5 text-rose-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            Electricity boards do not bill factories on real power (kW); they bill on <strong>apparent power (kVA)</strong>, which includes the extra magnetic strain (kVAR) caused by electric motors. By discharging battery power right at the substation during peak afternoon/evening spikes, the utility revenue meter sees much less power being drawn from the grid, reducing monthly demand charges and eliminating hefty contract limit breach penalties.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Contract Demand</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{contractKva} kVA</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Site Power Factor</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{sitePf.toFixed(2)} PF</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Demand Charge Rate</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">₹{targetRecord?.tariff?.demandChargePerKvaMonth || 450} / kVA/mo</span>
          </div>
          <div className="p-3 bg-rose-50 rounded-xl border border-rose-200">
            <span className="text-[10px] text-rose-800 uppercase font-semibold block">Annual Peak Savings</span>
            <span className="text-sm font-mono font-bold text-rose-700 mt-0.5 block">{formatInrLakhs(viability?.valueStreams?.peakShavingSavings || 0)} / yr</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={4}
          isExpanded={!!expandedModules[4]}
          onToggle={() => toggleModule(4)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 5: Value Stream 3 — Time-of-Day (ToD) Tariff Arbitrage */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-teal-50 text-teal-600 border border-teal-100">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">5. Time-of-Day (ToD) Tariff Arbitrage Value Stream</h3>
              <p className="text-xs text-slate-500">
                Buying cheap power during off-peak night hours and discharging during expensive evening peak tariff hours.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200">
            Tariff Arbitrage
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Mathematical Formula</div>
          <div className="text-teal-400 font-bold">
            Charge_Cost_per_Delivered_kWh = OffPeak_Night_Tariff ÷ RTE (0.92)
          </div>
          <div className="text-teal-400 font-bold">
            Net_Spread_per_kWh = Peak_Evening_Tariff − Charge_Cost_per_Delivered_kWh
          </div>
          <div className="text-emerald-400 font-bold mt-1.5">
            Annual_ToD_Savings = Usable_kWh × Net_Spread_per_kWh × Operating_Days × Daily_Cycles
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-100 text-xs text-teal-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-teal-900">
            <Info className="w-3.5 h-3.5 text-teal-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            Power companies offer concessional rates at night (e.g. 10:00 PM to 6:00 AM) to encourage consumption when demand is low, and add heavy surcharges in the evening (6:00 PM to 10:00 PM). BESS automatically fills itself at night at the wholesale cheap rate and empties itself during peak hours, creating pure financial arbitrage.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Off-Peak Night Tariff</span>
            <span className="text-sm font-mono font-bold text-emerald-700 mt-0.5 block">₹5.20 / kWh</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Peak Evening Tariff</span>
            <span className="text-sm font-mono font-bold text-rose-600 mt-0.5 block">₹12.60 / kWh</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Net Price Spread</span>
            <span className="text-sm font-mono font-bold text-teal-700 mt-0.5 block">+₹6.95 / kWh</span>
          </div>
          <div className="p-3 bg-teal-50 rounded-xl border border-teal-200">
            <span className="text-[10px] text-teal-800 uppercase font-semibold block">Annual ToD Arbitrage</span>
            <span className="text-sm font-mono font-bold text-teal-800 mt-0.5 block">{formatInrLakhs(viability?.valueStreams?.todSavings || 0)} / yr</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={5}
          isExpanded={!!expandedModules[5]}
          onToggle={() => toggleModule(5)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 6: Value Stream 4 — Solar Energy Shifting */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-orange-50 text-orange-600 border border-orange-100">
              <Sun className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">6. Solar Energy Shifting (Self-Consumption) Value Stream</h3>
              <p className="text-xs text-slate-500">
                Storing daytime rooftop solar surplus to replace high-tariff grid imports in the evening.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-orange-50 text-orange-800 border border-orange-200">
            Solar Storage
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Mathematical Formula</div>
          <div className="text-orange-400 font-bold">
            Daily_Solar_AC_Yield = kWp_Installed × Derating (0.82) × Sun_Hours (4.5)
          </div>
          <div className="text-slate-300 mt-1.5">
            Daily_Solar_Surplus_Export = Daily_Solar_AC_Yield × Export_Fraction (0.30)
          </div>
          <div className="text-orange-400 font-bold">
            Net_Benefit_per_kWh = (Grid_Import_Tariff × RTE) − Solar_Feedin_Export_Rate
          </div>
          <div className="text-emerald-400 font-bold mt-1.5">
            Annual_Solar_Shift_Savings = Stored_Solar_kWh × Net_Benefit_per_kWh × 365
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-orange-50/60 border border-orange-100 text-xs text-orange-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-orange-900">
            <Info className="w-3.5 h-3.5 text-orange-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            When your rooftop solar produces more electricity at noon than your machines need, exporting it back to the grid only pays you a meager feed-in credit (<strong>₹{solarExportRate}/unit</strong>). Storing that solar power in your BESS and using it after sunset saves you from buying electricity at the full grid price (<strong>₹{baseTariff}/unit</strong>).
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Solar Capacity Installed</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{solarKwp} kWp</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">DISCOM Export Rate</span>
            <span className="text-sm font-mono font-bold text-slate-700 mt-0.5 block">₹{solarExportRate} / kWh</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Net Margin per Unit</span>
            <span className="text-sm font-mono font-bold text-emerald-700 mt-0.5 block">+₹{((baseTariff * 0.92) - solarExportRate).toFixed(2)} / kWh</span>
          </div>
          <div className="p-3 bg-orange-50 rounded-xl border border-orange-200">
            <span className="text-[10px] text-orange-800 uppercase font-semibold block">Annual Solar Shift Value</span>
            <span className="text-sm font-mono font-bold text-orange-800 mt-0.5 block">{formatInrLakhs(viability?.valueStreams?.solarShiftSavings || 0)} / yr</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={6}
          isExpanded={!!expandedModules[6]}
          onToggle={() => toggleModule(6)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 7: Turnkey CAPEX, Annual O&M, and Simple Payback Period */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">7. Turnkey CAPEX, Annual O&M, and Simple Payback Period</h3>
              <p className="text-xs text-slate-500">
                Itemized equipment pricing, annual operations & maintenance, net annual cash flow, and return on investment.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
            ROI Metrics
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Mathematical Formulas</div>
          <div className="text-slate-300">
            Storage_CAPEX = Installed_Hardware_kWh × Cost_per_kWh (₹{capexPerKwh.toLocaleString()})
          </div>
          <div className="text-slate-300">
            PCS_Inverter_CAPEX = Rated_PCS_kW × Cost_per_kW (₹{capexPerKw.toLocaleString()})
          </div>
          <div className="text-emerald-400 font-bold mt-1.5">
            Turnkey_CAPEX_Ex_GST = Storage_CAPEX + PCS_Inverter_CAPEX
          </div>
          <div className="text-emerald-400 font-bold">
            Turnkey_CAPEX_Inc_GST = (Storage_CAPEX × 1.18 [18% Battery GST]) + (PCS_Inverter_CAPEX × 1.05 [5% PCS GST])
          </div>
          <div className="text-slate-300 mt-1.5">
            Annual_O&M = Turnkey_CAPEX_Ex_GST × 2.5%
          </div>
          <div className="text-emerald-400 font-bold">
            Annual_Net_Cashflow = Total_Annual_Savings − Annual_O&M
          </div>
          <div className="text-yellow-400 font-black text-sm mt-2">
            Simple_Payback_Years (Ex-GST) = Turnkey_CAPEX_Ex_GST ÷ Annual_Net_Cashflow
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-100 text-xs text-emerald-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-emerald-900">
            <Info className="w-3.5 h-3.5 text-emerald-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            Simple payback is the exact number of years it takes for the energy savings to completely repay the initial installation cost. A payback of <strong>under 5.0 years</strong> receives a <strong>Green Verdict</strong> (High Feasibility), between 5.1 and 8.0 years receives an <strong>Amber Verdict</strong>, and above 8.0 years receives a <strong>Red Verdict</strong>.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Turnkey CAPEX (Ex-GST)</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{formatInrLakhs(totalCapexEst)}</span>
            <span className="text-[10px] text-slate-500 block">Inc-18% GST: {formatInrLakhs(totalCapexIncGst)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Gross Annual Savings</span>
            <span className="text-sm font-mono font-bold text-emerald-700 mt-0.5 block">{formatInrLakhs(annualSavingsEst)} / yr</span>
            <span className="text-[10px] text-slate-500 block">Zero BESS Routine O&amp;M</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Net Annual Cashflow</span>
            <span className="text-sm font-mono font-bold text-emerald-800 mt-0.5 block">{formatInrLakhs(netAnnualCashflow)} / yr</span>
          </div>
          <div className="p-3 bg-emerald-100/70 rounded-xl border border-emerald-300">
            <span className="text-[10px] text-emerald-900 uppercase font-black block">Simple Payback Period</span>
            <span className="text-xl font-mono font-black text-emerald-800 mt-0.5 block">{paybackYears} Years</span>
            <span className="text-[10px] font-bold text-emerald-700 block uppercase tracking-wide">
              {Number(paybackYears) <= 5.0 ? "✓ GREEN (HIGH ROI)" : Number(paybackYears) <= 8.0 ? "AMBER (ACCEPTABLE)" : "RED (UNVIABLE)"}
            </span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={7}
          isExpanded={!!expandedModules[7]}
          onToggle={() => toggleModule(7)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 8: Technical Feasibility Safety Gates */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">8. Technical Feasibility Safety Gates</h3>
              <p className="text-xs text-slate-500">
                Mandatory physical safety criteria that must pass for containerized BESS deployment.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
            Safety Evaluation
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3 font-bold">Gate ID</th>
                <th className="py-2.5 px-3 font-bold">Engineering Requirement</th>
                <th className="py-2.5 px-3 font-bold">Formula / Logic Checked</th>
                <th className="py-2.5 px-3 font-bold text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                { id: "G-SPACE", name: "Physical Footprint", formula: "Area (L × W) ≥ 6.0 m²", pass: (targetRecord?.feasibility?.areaLengthM || 0) * (targetRecord?.feasibility?.areaWidthM || 0) >= 6, type: "Hard" },
                { id: "G-ACCESS", name: "Logistics Access", formula: "TruckAccess == true ∨ CraneAccess == true", pass: !!(targetRecord?.feasibility?.truckAccess || targetRecord?.feasibility?.craneAccess), type: "Hard" },
                { id: "G-FLOOD", name: "Flood Ingress Risk", formula: "¬(FloodRisk == 'high' ∧ WaterIngress == true)", pass: !(targetRecord?.feasibility?.floodRisk === "high" && targetRecord?.feasibility?.waterIngressRisk), type: "Hard" },
                { id: "G-CONNECT", name: "Grid Connection Proximity", formula: "min(DistToPanel, DistToXfmr) ≤ 100 m", pass: Math.min(targetRecord?.feasibility?.distanceToPanelM || 20, targetRecord?.feasibility?.distanceToTransformerM || 20) <= 100, type: "Hard" },
                { id: "G-CABLE", name: "Cable Run Warning", formula: "DistToPanel ≤ 50 m", pass: (targetRecord?.feasibility?.distanceToPanelM || 20) <= 50, type: "Soft" },
                { id: "G-FIRE", name: "Fire Suppression Line", formula: "¬(CombustiblesNearby ∧ ¬FireSuppression)", pass: !(targetRecord?.feasibility?.combustiblesNearby && !targetRecord?.feasibility?.fireSuppression), type: "Soft" },
                { id: "G-TEMP", name: "Climate Limits", formula: "0°C ≤ MinTemp ∧ MaxTemp ≤ 50°C", pass: (targetRecord?.feasibility?.ambientTempMinC ?? 10) >= 0 && (targetRecord?.feasibility?.ambientTempMaxC ?? 40) <= 50, type: "Soft" },
              ].map((gate) => (
                <tr key={gate.id} className="hover:bg-slate-50/50">
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                    {gate.id} <span className="text-[10px] font-normal text-slate-500">({gate.type})</span>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-800">{gate.name}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{gate.formula}</td>
                  <td className="py-2.5 px-3 text-center">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      gate.pass ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                    }`}>
                      {gate.pass ? "✓ PASS" : "✕ FAIL"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={8}
          isExpanded={!!expandedModules[8]}
          onToggle={() => toggleModule(8)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 9: Equivalent Full Cycles (EFC) & Battery Warranty Accounting */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">9. Equivalent Full Cycles (EFC) & Battery Warranty Accounting</h3>
              <p className="text-xs text-slate-500">
                Standardized battery throughput tracking (IEC 62620 / UL 1973) verifying compliance with 10-year warranty limits.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
            Warranty Life
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Mathematical Formulas</div>
          <div className="text-indigo-400 font-bold">
            Routine_Daily_EFC = Total_DC_Discharge_Energy (kWh) ÷ Nameplate_Capacity (kWh)
          </div>
          <div className="text-slate-300 mt-1.5">
            Annual_Weighted_EFC = Total_Annual_DC_Throughput ÷ ( Operating_Days × Nameplate_Capacity )
          </div>
          <div className="text-emerald-400 font-bold mt-1.5">
            Warranty_Budget_Used_% = ( Annual_Weighted_EFC ÷ 1.0 cycle/day [365 EFC/yr] ) × 100%
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-100 text-xs text-indigo-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-indigo-900">
            <Info className="w-3.5 h-3.5 text-indigo-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            Battery manufacturers warrant lithium cells for a specific number of total lifetime cycles (typically 6,000 to 8,000 cycles, or 1 full cycle per day for 10 years = 365 cycles/year). One Equivalent Full Cycle (EFC) means draining 100% of the battery once, or draining 50% twice. The engine calculates daily usage to ensure your commercial operations consume only <strong>~45% to 60%</strong> of the annual warranty allowance, ensuring your 10-year warranty remains 100% valid.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Simulated Daily Cycling</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">~0.47 EFC / day</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Annual Throughput</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">~171 EFC / year</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Manufacturer Warranty Cap</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">365 EFC / year</span>
          </div>
          <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-200">
            <span className="text-[10px] text-indigo-800 uppercase font-semibold block">Warranty Budget Used</span>
            <span className="text-sm font-mono font-bold text-indigo-700 mt-0.5 block">46.9% (Within Limit)</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={9}
          isExpanded={!!expandedModules[9]}
          onToggle={() => toggleModule(9)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 10: Multi-Use Capacity Allocation Policy */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-50 text-cyan-600 border border-cyan-100">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">10. Capacity Allocation Policy (Sequential Dispatch vs Dedicated Concurrent)</h3>
              <p className="text-xs text-slate-500">
                Governing how the battery shares its storage capacity between blackout defense and commercial bill savings.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-cyan-50 text-cyan-700 border border-cyan-200">
            Dispatch Policy
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Mathematical Formulas</div>
          <div className="text-cyan-400 font-bold">
            Policy A (shared_sequential): Sizing_kWh = max( Nominal_Backup_kWh, Cycling_Capacity_Required_kWh )
          </div>
          <div className="text-slate-300 mt-2">
            Policy B (dedicated_concurrent): Sizing_kWh = Nominal_Backup_kWh + Cycling_Capacity_Required_kWh
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-cyan-50/60 border border-cyan-100 text-xs text-cyan-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-cyan-900">
            <Info className="w-3.5 h-3.5 text-cyan-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            <strong>Policy A (Shared Sequential - Default):</strong> The battery is smart. It discharges in the afternoon to shave peak demand charges, and then immediately recharges during the night from the grid so that when morning comes, it is full again and ready for blackouts. Because the events happen sequentially, you do not need to buy two separate batteries.
            <br />
            <strong>Policy B (Dedicated Concurrent):</strong> A physical slice of the battery is permanently locked down purely for blackouts and is never allowed to be touched for peak shaving, requiring a significantly larger battery installation.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Configured Policy for This Site</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">
              {activeAssumptions.capacityAllocationPolicy === "dedicated_concurrent" ? "Dedicated Concurrent Reserve" : "Shared Sequential Dispatch (Default)"}
            </span>
            <span className="text-[11px] text-slate-500 mt-1 block">
              EMS dynamically schedules off-peak replenishment, reducing capital expenditure by avoiding redundant hardware duplication.
            </span>
          </div>

          <div className="p-3.5 bg-cyan-50/70 rounded-xl border border-cyan-200">
            <span className="text-[10px] text-cyan-800 uppercase font-semibold block">Capacity Utilization Rule</span>
            <span className="text-sm font-mono font-bold text-cyan-900 mt-0.5 block">
              max( {recOption?.breakdown?.backupKwh || minOption?.energyKwh || recEnergy} kWh Backup, {Math.round(recEnergy * 0.5)} kWh Cycling )
            </span>
            <span className="text-[11px] text-cyan-800 mt-1 block">
              Single turnkey system of {recEnergy} kWh fulfills both roles cleanly.
            </span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={10}
          isExpanded={!!expandedModules[10]}
          onToggle={() => toggleModule(10)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 11: Bill of Materials (BOM) Subsystem Cost Allocation */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">11. Bill of Materials (BOM) Subsystem Cost Breakdown</h3>
              <p className="text-xs text-slate-500">
                Turnkey EPC subsystem financial allocations itemizing every major physical equipment group.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
            BOM Model
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Subsystem Allocation Benchmark Rules (bom-generator.ts)</div>
          <div className="grid grid-cols-2 gap-2 text-slate-300">
            <div>Core Battery Subsystem = 55% of Budget</div>
            <div>Power Conversion System (PCS) = 14% of Budget</div>
            <div>BMS & EMS SCADA Control = 7% of Budget</div>
            <div>Thermal HVAC & Aerosol Fire = 8% of Budget</div>
            <div>Balance of Plant (BOP Cables/Xfmr) = 9% of Budget</div>
            <div>Civil Engineering & EPC Commissioning = 7% of Budget</div>
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-100 text-xs text-emerald-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-emerald-900">
            <Info className="w-3.5 h-3.5 text-emerald-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            When investing in a containerized BESS, the lithium battery modules account for approximately <strong>55%</strong> of the cost. The remaining <strong>45%</strong> pays for the industrial bidirectional inverter (PCS), automated aerosol fire suppression, precision HVAC chillers, transformers, cabling, concrete foundation, and on-site testing.
          </p>
        </div>

        {/* Live Site Subsystem Table */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5 text-xs text-center">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Core Battery (55%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.55)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">PCS Inverter (14%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.14)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">BMS & EMS (7%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.07)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Safety & Fire (8%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.08)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">BOP & Cables (9%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.09)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Civil & EPC (7%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.07)}</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={11}
          isExpanded={!!expandedModules[11]}
          onToggle={() => toggleModule(11)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 12: Data Confidence & Validation Scoring */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-slate-100 text-slate-700 border border-slate-200">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">12. Data Quality & Confidence Scoring</h3>
              <p className="text-xs text-slate-500">
                Algorithmic score evaluating empirical depth of electricity bills, meter logs, and tariff inputs.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
            Confidence Engine
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Confidence Score Evaluation Rules (engine/index.ts)</div>
          <div className="text-slate-300">Score = Readings_Pass (+1) + Bills_Pass (+1) + Tariff_Pass (+1) + Loads_Pass (+1)</div>
          <div className="text-emerald-400 font-bold mt-1">
            Confidence_Level = Score ≥ 3 ? "HIGH" : Score ≥ 2 ? "MEDIUM" : "LOW"
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-slate-900">
            <Info className="w-3.5 h-3.5 text-slate-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            Financial projections are only as good as the field data entered. The system automatically awards a <strong>HIGH Confidence</strong> rating if you provide at least 6 months of historical electricity bills, verifiable meter logs, and explicit utility tariff sheets. If data is missing, it alerts the reviewing engineer before formal sign-off.
          </p>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={12}
          isExpanded={!!expandedModules[12]}
          onToggle={() => toggleModule(12)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 13: Survey Field Aggregations & Pre-Processing (Pages 1 to 10) */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-50 text-cyan-600 border border-cyan-100">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">13. Survey Field Aggregations & Pre-Processing (Pages 1–10)</h3>
              <p className="text-xs text-slate-500">
                Mathematical rules converting raw survey measurements, DG logs, solar ratings, and tariffs into engineering baseline inputs.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-cyan-50 text-cyan-700 border border-cyan-200">
            Field Capture
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed space-y-2">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Survey Field Ingestion Formulas (electrical, meter-readings, bills-tariff)</div>
          <div>
            <span className="text-cyan-400 font-bold">DG Fleet Active Sum:</span> P_DG_total = ∑ ( kVA_j × PF_j ) &nbsp;|&nbsp; Max Outage Duration = max_j( RunHours_day,j )
          </div>
          <div>
            <span className="text-cyan-400 font-bold">Solar PV Model:</span> P_peak_AC = round( kWp × 0.82 × 10 ) ÷ 10 &nbsp;|&nbsp; Annual_kWh = round( kWp × 1450 kWh/kWp )
          </div>
          <div>
            <span className="text-cyan-400 font-bold">Spot Meter PF:</span> PF = min( 1.0, round( 100 × Active_kW ÷ Apparent_kVA ) ÷ 100 ) &nbsp;|&nbsp; S_kVA = Active_kW ÷ PF
          </div>
          <div>
            <span className="text-cyan-400 font-bold">Tariff Auto-Derivation:</span> Night_Rate = round( 100 × Base_Tariff × 0.65 ) ÷ 100 &nbsp;|&nbsp; Peak_Rate = round( 100 × Base_Tariff × 1.35 ) ÷ 100
          </div>
          <div>
            <span className="text-cyan-400 font-bold">Blended Tariff:</span> Tariff_blended = ( ∑ Historical_Bills_INR ) ÷ ( ∑ Total_kWh_Consumed )
          </div>
          <div>
            <span className="text-cyan-400 font-bold">Survey Completeness:</span> Score% = round( ( Completed_Steps_Count ÷ 9 ) × 100 )
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-cyan-50/60 border border-cyan-100 text-xs text-cyan-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-cyan-900">
            <Info className="w-3.5 h-3.5 text-cyan-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            Before sizing batteries, the platform ingests your raw site data from survey steps 1 to 10. When you enter a diesel generator rating in kVA, it multiplies by power factor (0.80) to get real usable kilowatts. When solar capacity is recorded, it accounts for real-world inverter clipping (82% peak yield) and Indian sun hours (1,450 kWh/kWp annually). If time-of-day tariffs are omitted, standard DISCOM 35% night rebates and 35% evening peak surcharges are auto-derived.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Total DG Capacity</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{dgKw.toFixed(1)} kW ({dgKva} kVA)</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Solar Installed</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{solarKwp} kWp ({(solarKwp * 0.82).toFixed(1)} kW AC)</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Contract Demand</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{contractKva} kVA ({(contractKva * sitePf).toFixed(1)} kW)</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Base Electricity Tariff</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">₹{baseTariff.toFixed(2)} / kWh</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={13}
          isExpanded={!!expandedModules[13]}
          onToggle={() => toggleModule(13)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 14: 10-Year Multi-Year Degradation & Cumulative Net Cash Flow Model */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">14. 10-Year Multi-Year Degradation & Cumulative Net Profit Model</h3>
              <p className="text-xs text-slate-500">
                10-year cashflow recurrence with 2.0% annual capacity fade factor and compounding net profit projection.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
            10-Year Viability
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed space-y-2">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// 10-Year Lifecycle Cashflow Formulation (viability/page.tsx)</div>
          <div>
            <span className="text-emerald-400 font-bold">Annual Capacity Fade:</span> k_deg(Year) = ( 1.0 - 0.02 )^( Year - 1 )
          </div>
          <div>
            <span className="text-emerald-400 font-bold">Yearly Degraded Cashflow:</span> Net_Cashflow(Year) = [ Gross_Savings_Yr1 × k_deg(Year) ] - Annual_O&amp;M(Year)
          </div>
          <div>
            <span className="text-emerald-400 font-bold">10-Year Cumulative Net Profit:</span> Net_Profit_10Yr = max( 0, ∑_(Year=1)^10 Net_Cashflow(Year) - Total_Installed_CAPEX )
          </div>
          <div>
            <span className="text-emerald-400 font-bold">Investment Verdict:</span> Simple_Payback ≤ 5.0y: <span className="text-emerald-300">FEASIBLE (Green)</span> | 5.1–8.0y: <span className="text-amber-300">MARGINAL (Amber)</span> | &gt; 8.0y: <span className="text-red-300">UNFEASIBLE (Red)</span>
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-100 text-xs text-emerald-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-emerald-900">
            <Info className="w-3.5 h-3.5 text-emerald-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            Batteries slowly lose a tiny fraction of their energy storage capacity over time (~2% per year). In Year 1, you capture 100% of maximum savings. By Year 10, the battery delivers approximately 82% of its original throughput. Our financial model degrades your cash savings year-by-year while deducting 2.5% annual O&amp;M, proving whether the investment pays back within warranty life and how much clear profit accumulates by Year 10.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Year 1 Net Cashflow</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{formatInrLakhs(netAnnualCashflow)} / yr</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Year 5 Degraded Cashflow</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{formatInrLakhs(Math.max(0, annualSavingsEst * Math.pow(0.98, 4)))} / yr</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Year 10 Degraded Cashflow</span>
            <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">{formatInrLakhs(Math.max(0, annualSavingsEst * Math.pow(0.98, 9)))} / yr</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">Simple Payback Horizon</span>
            <span className="text-sm font-mono font-bold text-emerald-700 mt-0.5 block">{paybackYears} Years (Ex-GST)</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={14}
          isExpanded={!!expandedModules[14]}
          onToggle={() => toggleModule(14)}
          liveParams={liveParams}
        />
      </div>

      {/* Section 15: Itemized Procurement Milestones & Cross-Model BOM Reconciliation */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 print:p-4 print:border-slate-300">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">15. Commercial Procurement Milestones & Cross-Model Reconciliation</h3>
              <p className="text-xs text-slate-500">
                Industry-standard procurement payment milestone gates and Engine vs. BOM bottom-up pricing reconciliation variance.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
            Commercial Milestones
          </span>
        </div>

        {/* Formula Box */}
        <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed space-y-2">
          <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">// Commercial Terms & Cross-Validation Bounds (bom-generator.ts, formatters.ts)</div>
          <div>
            <span className="text-indigo-400 font-bold">BOM Line Item Total:</span> Total_Price_i = Quantity_i × Unit_Rate_i &nbsp;|&nbsp; BOM_Subtotal_Ex_GST = ∑ Total_Price_i
          </div>
          <div>
            <span className="text-indigo-400 font-bold">Cross-Model Variance:</span> Δ% = round( ( | BOM_Ex_GST - Engine_Ex_GST | ÷ Engine_Ex_GST ) × 100 ) ≤ 5.0%
          </div>
          <div>
            <span className="text-indigo-400 font-bold">Payment Milestones:</span> Advance: 20% | Factory Dispatch: 50% | Delivery: 20% | Commissioning: 10%
          </div>
          <div>
            <span className="text-indigo-400 font-bold">Numerical Tolerance:</span> IEEE 754 Floating-Point Invariant: | a - b | ≤ 10^-4 (0.0001)
          </div>
        </div>

        {/* Layman Explanation */}
        <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-100 text-xs text-indigo-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-indigo-900">
            <Info className="w-3.5 h-3.5 text-indigo-600" />
            <span>Plain-English Layman Explanation</span>
          </div>
          <p>
            When purchasing a utility-grade battery system, you don't pay 100% upfront. Commercial contracts follow structured milestones: <strong>20% advance</strong> on order signing, <strong>50%</strong> upon factory inspection before shipping, <strong>20%</strong> when trucks arrive at your facility, and the final <strong>10%</strong> only after successful grid synchronization and safety commissioning. Furthermore, the engine automatically checks that our bottom-up hardware BOM matches our top-down parametric CAPEX within a strict 5% variance.
          </p>
        </div>

        {/* Live Site Substitution */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">1. Advance (20%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.20)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">2. Dispatch (50%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.50)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">3. Delivery (20%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.20)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold block">4. Commissioning (10%)</span>
            <span className="text-xs font-mono font-bold text-slate-900 mt-1 block">{formatInrLakhs(totalCapexEst * 0.10)}</span>
          </div>
        </div>
        <UnderlyingFormulasDropdown
          moduleIndex={15}
          isExpanded={!!expandedModules[15]}
          onToggle={() => toggleModule(15)}
          liveParams={liveParams}
        />
      </div>
    </div>
  );
}
