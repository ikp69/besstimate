"use client";

import React from "react";
import { ApplicationCode, ScenarioFeasibilityStatus } from "@/lib/types";
import {
  ShieldCheck,
  Zap,
  Sun,
  Fuel,
  TrendingUp,
  Clock,
  HelpCircle,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  Building2,
} from "lucide-react";

export interface ApplicationMeta {
  code: ApplicationCode | string;
  name: string;
  shortLabel: string;
  description: string;
  colorClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const APPLICATION_CONFIG: Record<string, ApplicationMeta> = {
  B: {
    code: "B",
    name: "Backup Outage Protection",
    shortLabel: "Backup",
    description: "Uninterrupted power supply for mission-critical campus operations during grid outages.",
    colorClass: "text-emerald-600 bg-emerald-50 border-emerald-200",
    icon: ShieldCheck,
  },
  P: {
    code: "P",
    name: "Peak Demand Shaving",
    shortLabel: "Peak Shave",
    description: "Discharges stored energy to keep maximum instantaneous demand below contracted kVA limits.",
    colorClass: "text-amber-600 bg-amber-50 border-amber-200",
    icon: Zap,
  },
  S: {
    code: "S",
    name: "Solar Self-Consumption",
    shortLabel: "Solar Store",
    description: "Absorbs midday surplus solar generation to eliminate export penalties and avoid clipping.",
    colorClass: "text-blue-600 bg-blue-50 border-blue-200",
    icon: Sun,
  },
  D: {
    code: "D",
    name: "DG Fuel Displacement",
    shortLabel: "DG Offset",
    description: "Replaces high-cost, polluting diesel generator runtime with clean battery energy.",
    colorClass: "text-orange-600 bg-orange-50 border-orange-200",
    icon: Fuel,
  },
  I: {
    code: "I",
    name: "Energy Independence",
    shortLabel: "Independence",
    description: "Maximizes on-site microgrid resilience, minimizing reliance on unstable utility grids.",
    colorClass: "text-purple-600 bg-purple-50 border-purple-200",
    icon: TrendingUp,
  },
  T: {
    code: "T",
    name: "ToD Tariff Arbitrage",
    shortLabel: "Arbitrage",
    description: "Charges during off-peak low tariff slots and discharges during high-peak tariff windows.",
    colorClass: "text-cyan-600 bg-cyan-50 border-cyan-200",
    icon: Clock,
  },
};

const DEFAULT_APP_META: ApplicationMeta = {
  code: "?",
  name: "General Application",
  shortLabel: "App",
  description: "General battery energy storage application.",
  colorClass: "text-slate-600 bg-slate-50 border-slate-200",
  icon: HelpCircle,
};

export interface FeasibilityStatusMeta {
  status: ScenarioFeasibilityStatus;
  label: string;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const FEASIBILITY_CONFIG: Record<ScenarioFeasibilityStatus, FeasibilityStatusMeta> = {
  FEASIBLE: {
    status: "FEASIBLE",
    label: "Feasible",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
    icon: CheckCircle2,
  },
  CONDITIONALLY_FEASIBLE: {
    status: "CONDITIONALLY_FEASIBLE",
    label: "Conditional",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
    icon: AlertTriangle,
  },
  FINANCIALLY_UNATTRACTIVE: {
    status: "FINANCIALLY_UNATTRACTIVE",
    label: "Low ROI",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-300",
    icon: TrendingUp,
  },
  INSUFFICIENT_DATA: {
    status: "INSUFFICIENT_DATA",
    label: "Need Data",
    badgeClass: "bg-slate-100 text-slate-800 border-slate-300",
    icon: Info,
  },
  INFEASIBLE: {
    status: "INFEASIBLE",
    label: "Infeasible",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
    icon: XCircle,
  },
};

/**
 * ScenarioFeasibilityBadge
 * Centralized, accessible badge for canonical scenario feasibility states.
 */
export function ScenarioFeasibilityBadge({
  status,
  className = "",
  showIcon = true,
}: {
  status?: ScenarioFeasibilityStatus | string | null;
  className?: string;
  showIcon?: boolean;
}) {
  const meta =
    status && status in FEASIBILITY_CONFIG
      ? FEASIBILITY_CONFIG[status as ScenarioFeasibilityStatus]
      : FEASIBILITY_CONFIG.INFEASIBLE;

  const IconComponent = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${meta.badgeClass} ${className}`}
      role="status"
      aria-label={`Feasibility Status: ${meta.label}`}
    >
      {showIcon && <IconComponent className="w-3 h-3 shrink-0" />}
      <span>{meta.label}</span>
    </span>
  );
}

/**
 * ApplicationCodeBadge
 * Renders individual canonical application badges (B, P, S, D, I) with full tooltips and accessible text.
 */
export function ApplicationCodeBadge({
  code,
  showLabel = true,
  variant = "code",
  className = "",
}: {
  code: ApplicationCode | string;
  showLabel?: boolean;
  variant?: "code" | "short" | "full";
  className?: string;
}) {
  const meta = APPLICATION_CONFIG[code] || {
    ...DEFAULT_APP_META,
    code,
    name: `Application ${code}`,
  };

  const IconComponent = meta.icon;
  const labelText = variant === "full" ? meta.name : variant === "short" ? meta.shortLabel : meta.code;

  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono font-bold text-[10px] border ${meta.colorClass} ${className}`}
      title={`${meta.code}: ${meta.name} — ${meta.description}`}
      aria-label={`${meta.name} (${meta.code})`}
    >
      <IconComponent className="w-3 h-3 shrink-0" />
      {showLabel && <span>{labelText}</span>}
    </span>
  );
}

/**
 * ApplicationBadgeGroup
 * Container component for multi-application scenario badges.
 */
export function ApplicationBadgeGroup({
  applications = [],
  variant = "code",
  className = "",
}: {
  applications?: (ApplicationCode | string)[];
  variant?: "code" | "short" | "full";
  className?: string;
}) {
  if (!applications || applications.length === 0) {
    return <span className="text-slate-400 text-[10px] font-mono">—</span>;
  }

  return (
    <div
      className={`inline-flex items-center flex-wrap gap-1 bg-white p-1 rounded-lg border border-slate-200 shadow-2xs ${className}`}
      role="group"
      aria-label="Supported Applications"
    >
      {applications.map((code) => (
        <ApplicationCodeBadge key={code} code={code} variant={variant} />
      ))}
    </div>
  );
}

export interface ScenarioCompositionItem {
  key: "bess" | "solar" | "dg" | "backup" | "peak" | "independence" | "arbitrage";
  label: string;
  shortLabel: string;
  detail?: string;
  icon: React.ComponentType<{ className?: string }>;
  colorClassDark: string;
  colorClassLight: string;
}

export interface ScenarioOfferingSummary {
  id: string;
  title: string;
  compositionFormula: string;
  shortFormula: string;
  items: ScenarioCompositionItem[];
  realLifeExample?: string;
  targetAudience?: string;
  powerKw?: number;
  energyKwh?: number;
  durationHours?: number;
  cRate?: number;
  solarShiftKwhPerDay?: number;
  dgDisplacedLitresPerDay?: number;
  criticalLoadKw?: number;
  criticalAutonomyHours?: number;
  peakDemandShavedKw?: number;
  gridImportReductionPct?: number;
}

export function getScenarioOfferingSummary(
  scenarioOrId: any,
  context?: { siteSolarKwp?: number; dgCount?: number; baselineViability?: any }
): ScenarioOfferingSummary {
  const id = typeof scenarioOrId === "string" ? scenarioOrId : (scenarioOrId?.id || "baseline");
  const isBaseline = id === "baseline";
  const sc = typeof scenarioOrId === "object" ? scenarioOrId : null;

  const powerKw = sc?.powerKw ?? context?.baselineViability?.powerKw ?? 125;
  const energyKwh = sc?.energyKwh ?? context?.baselineViability?.energyKwh ?? 261;
  const durationHours = sc?.durationHours ?? context?.baselineViability?.backupDurationHours ?? 2.0;
  const cRate = sc?.cRate ?? Number((powerKw / (energyKwh || 1)).toFixed(2));

  const apps: string[] = sc?.applications || [];
  const hasSolar = apps.includes("S") || (isBaseline && Boolean((context?.siteSolarKwp || 0) > 0));
  const hasDg = apps.includes("D") || (isBaseline && Boolean((context?.dgCount || 0) > 0));
  const hasBackup = apps.includes("B") || isBaseline;
  const hasPeak = apps.includes("P");
  const hasInd = apps.includes("I");

  const items: ScenarioCompositionItem[] = [];

  // 1. BESS Storage (Core asset included in all configurations)
  items.push({
    key: "bess",
    label: "BESS Energy Storage",
    shortLabel: `BESS (${powerKw}kW)`,
    detail: `${powerKw} kW PCS / ${energyKwh} kWh (${durationHours}h)`,
    icon: Zap,
    colorClassDark: "text-blue-300 bg-blue-950/90 border-blue-600/70",
    colorClassLight: "text-blue-800 bg-blue-50 border-blue-200",
  });

  // 2. Solar PV Integration
  if (hasSolar) {
    const shiftUnits = sc?.metrics?.solarShiftKwhPerDay;
    items.push({
      key: "solar",
      label: "Solar PV Integration",
      shortLabel: "Solar PV",
      detail: shiftUnits ? `Banks ~${Math.round(shiftUnits)} kWh/day midday surplus` : "Absorbs solar surplus",
      icon: Sun,
      colorClassDark: "text-amber-300 bg-amber-950/90 border-amber-600/70",
      colorClassLight: "text-amber-800 bg-amber-50 border-amber-200",
    });
  }

  // 3. DG Removal / Fuel Cut
  if (hasDg) {
    const dailyL = sc?.metrics?.dgDisplacedLitresPerDay;
    items.push({
      key: "dg",
      label: "DG Removal & Diesel Cut",
      shortLabel: "DG Removal",
      detail: dailyL ? `Displaces ~${Math.round(dailyL)} L/day diesel` : "Eliminates diesel generator runs",
      icon: Fuel,
      colorClassDark: "text-orange-300 bg-orange-950/90 border-orange-600/70",
      colorClassLight: "text-orange-800 bg-orange-50 border-orange-200",
    });
  }

  // 4. Blackout Outage Backup
  if (hasBackup) {
    const autonomy = sc?.metrics?.criticalAutonomyHours || durationHours;
    items.push({
      key: "backup",
      label: "Blackout Outage Backup",
      shortLabel: "Backup",
      detail: `Guarantees ${autonomy}h critical load continuity`,
      icon: ShieldCheck,
      colorClassDark: "text-emerald-300 bg-emerald-950/90 border-emerald-600/70",
      colorClassLight: "text-emerald-800 bg-emerald-50 border-emerald-200",
    });
  }

  // 5. Peak Demand Shaving
  if (hasPeak) {
    const shaved = sc?.metrics?.peakDemandShavedKw;
    items.push({
      key: "peak",
      label: "Peak Demand Shaving",
      shortLabel: "Peak Shave",
      detail: shaved ? `Shaves ${Math.round(shaved)} kW contract demand` : "Reduces kVA demand penalties",
      icon: TrendingUp,
      colorClassDark: "text-purple-300 bg-purple-950/90 border-purple-600/70",
      colorClassLight: "text-purple-800 bg-purple-50 border-purple-200",
    });
  }

  // 6. Microgrid Independence
  if (hasInd) {
    const red = sc?.metrics?.gridImportReductionPct;
    items.push({
      key: "independence",
      label: "Microgrid Autonomy",
      shortLabel: "Microgrid",
      detail: red ? `${red}% utility grid import reduction` : "Deep off-grid resilience",
      icon: Clock,
      colorClassDark: "text-cyan-300 bg-cyan-950/90 border-cyan-600/70",
      colorClassLight: "text-cyan-800 bg-cyan-50 border-cyan-200",
    });
  }

  // Construct readable formulas
  const parts: string[] = ["BESS"];
  if (hasSolar) parts.push("Solar");
  if (hasDg) parts.push("DG Removal");
  if (hasPeak && !parts.includes("Solar") && !parts.includes("DG Removal")) parts.push("Peak Shaving");
  else if (hasPeak && parts.length <= 2) parts.push("Peak Shave");
  if (hasInd) parts.push("Microgrid");

  const compositionFormula = parts.join(" + ");
  const shortFormula = parts.length > 3 ? `${parts.slice(0, 3).join(" + ")} + More` : parts.join(" + ");

  return {
    id,
    title: sc?.title || (isBaseline ? "Baseline Survey Sizing Model" : "Tailored BESS Solution"),
    compositionFormula,
    shortFormula,
    items,
    realLifeExample: sc?.realLifeExample,
    targetAudience: sc?.targetAudience,
    powerKw,
    energyKwh,
    durationHours,
    cRate,
    solarShiftKwhPerDay: sc?.metrics?.solarShiftKwhPerDay,
    dgDisplacedLitresPerDay: sc?.metrics?.dgDisplacedLitresPerDay,
    criticalLoadKw: sc?.metrics?.criticalLoadKw,
    criticalAutonomyHours: sc?.metrics?.criticalAutonomyHours,
    peakDemandShavedKw: sc?.metrics?.peakDemandShavedKw,
    gridImportReductionPct: sc?.metrics?.gridImportReductionPct,
  };
}

/**
 * ScenarioCompositionPills
 * Visual badges representing the exact hardware & operational assets in a scenario.
 */
export function ScenarioCompositionPills({
  summary,
  theme = "dark",
  size = "sm",
  className = "",
}: {
  summary: ScenarioOfferingSummary;
  theme?: "dark" | "light";
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const sizeClasses = {
    xs: "px-1.5 py-0.5 text-[9px] gap-1",
    sm: "px-2 py-0.5 text-[10px] gap-1",
    md: "px-2.5 py-1 text-xs gap-1.5",
  }[size];

  const iconSizes = {
    xs: "w-2.5 h-2.5",
    sm: "w-3 h-3",
    md: "w-3.5 h-3.5",
  }[size];

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {summary.items.map((item) => {
        const IconComponent = item.icon;
        const colorClass = theme === "dark" ? item.colorClassDark : item.colorClassLight;
        return (
          <span
            key={item.key}
            className={`inline-flex items-center rounded-md font-bold border tracking-tight shadow-2xs ${sizeClasses} ${colorClass}`}
            title={`${item.label}${item.detail ? `: ${item.detail}` : ""}`}
          >
            <IconComponent className={`${iconSizes} shrink-0`} />
            <span>{size === "xs" ? item.shortLabel : item.label}</span>
          </span>
        );
      })}
    </div>
  );
}

/**
 * ScenarioPackageOfferingHero
 * Dedicated hero card displaying the complete hardware architecture and operational promise.
 */
export function ScenarioPackageOfferingHero({
  summary,
  recommendationTag,
  recommendationReason,
  theme = "light",
  className = "",
}: {
  summary: ScenarioOfferingSummary;
  recommendationTag?: string;
  recommendationReason?: string;
  theme?: "light" | "dark";
  className?: string;
}) {
  const isBaseline = summary.id === "baseline";
  const hasSolar = summary.items.some((i) => i.key === "solar");
  const hasDg = summary.items.some((i) => i.key === "dg");
  const hasPeak = summary.items.some((i) => i.key === "peak");
  const hasInd = summary.items.some((i) => i.key === "independence");

  if (theme === "dark") {
    return (
      <div className={`bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 text-white rounded-2xl p-5 border border-slate-800 shadow-md space-y-4 ${className}`}>
        {/* Top Banner Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-black text-xs px-2.5 py-0.5 rounded-md bg-blue-500/20 text-blue-400 border border-blue-500/30">
                {summary.id.toUpperCase()}
              </span>
              <span className="text-xs font-black uppercase tracking-wider text-slate-300">
                Package Architecture & Asset Composition
              </span>
              {recommendationTag && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {recommendationTag}
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white mt-1 tracking-tight">
              {summary.title}
            </h3>
            <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
              {summary.targetAudience || (isBaseline ? "Direct engineering baseline calibrated to recorded site utility bills and critical loads." : "Tailored multi-benefit BESS package.")}
            </p>
          </div>

          {/* Big Composition Badge Formula */}
          <div className="shrink-0 text-left md:text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              System Offering Scope:
            </span>
            <span className="inline-block px-3 py-1.5 rounded-xl text-xs font-black bg-blue-600/30 text-blue-200 border border-blue-500/50 shadow-xs">
              {summary.compositionFormula}
            </span>
          </div>
        </div>

        {/* 4 Asset Composition Breakdown Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Card 1: BESS Storage */}
          <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                <span>BESS Energy Storage</span>
              </span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-900/60 text-blue-300 border border-blue-700/50">
                Core Hardware
              </span>
            </div>
            <div className="text-base font-black font-mono text-white">
              {summary.powerKw} kW <span className="text-slate-400 font-normal text-xs">/</span> {summary.energyKwh} kWh
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              {summary.durationHours}h Rated Discharge ({summary.cRate ?? 0.48} C-Rate) delivering ~{Math.round((summary.energyKwh || 261) * 0.6905)} kWh AC usable capacity at Year-10 EOL.
            </p>
          </div>

          {/* Card 2: Solar PV Integration */}
          <div className={`border rounded-xl p-3.5 space-y-1.5 ${hasSolar ? "bg-amber-950/20 border-amber-800/60" : "bg-slate-800/40 border-slate-800 text-slate-400"}`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${hasSolar ? "text-amber-400" : "text-slate-500"}`}>
                <Sun className="w-3.5 h-3.5" />
                <span>Solar PV Integration</span>
              </span>
              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${hasSolar ? "bg-amber-900/60 text-amber-300 border border-amber-700/50" : "bg-slate-800 text-slate-500"}`}>
                {hasSolar ? "Active Integration" : "Not Coupled"}
              </span>
            </div>
            <div className={`text-base font-black ${hasSolar ? "text-white" : "text-slate-400"}`}>
              {hasSolar ? (summary.solarShiftKwhPerDay ? `~${Math.round(summary.solarShiftKwhPerDay)} kWh/day Shifted` : "Solar Self-Consumption") : "Grid-Only Storage"}
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              {hasSolar
                ? "Absorbs daytime rooftop solar surplus, eliminating feed-in export penalties and midday curtailment."
                : "Operates independently with off-peak grid recharging; no solar panels required."}
            </p>
          </div>

          {/* Card 3: DG Removal / Fuel Cut */}
          <div className={`border rounded-xl p-3.5 space-y-1.5 ${hasDg ? "bg-orange-950/20 border-orange-800/60" : "bg-slate-800/40 border-slate-800 text-slate-400"}`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${hasDg ? "text-orange-400" : "text-slate-500"}`}>
                <Fuel className="w-3.5 h-3.5" />
                <span>DG Removal & Diesel Cut</span>
              </span>
              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${hasDg ? "bg-orange-950/80 text-orange-300 border border-orange-700/50" : "bg-slate-800 text-slate-500"}`}>
                {hasDg ? "Generators Silenced" : "DG Retained"}
              </span>
            </div>
            <div className={`text-base font-black ${hasDg ? "text-white" : "text-slate-400"}`}>
              {hasDg ? (summary.dgDisplacedLitresPerDay ? `~${Math.round(summary.dgDisplacedLitresPerDay * 300).toLocaleString('en-IN')} L/yr Saved` : "100% DG Displacement") : "Emergency DG Retained"}
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              {hasDg
                ? `Eliminates diesel generator runtime during outages (~${Math.round(summary.dgDisplacedLitresPerDay || 40)} L/day fuel saved), cutting fuel bills, generator noise, and exhaust emissions.`
                : "Diesel generators are kept as secondary backup reserves for rare multi-day grid blackouts."}
            </p>
          </div>

          {/* Card 4: Outage Backup & Grid Services */}
          <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Reliability & Grid Services</span>
              </span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-900/60 text-emerald-300 border border-emerald-700/50">
                Uninterrupted
              </span>
            </div>
            <div className="text-base font-black font-mono text-white">
              {summary.criticalLoadKw ? `${summary.criticalLoadKw} kW Protected` : "Critical Protection"}
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              {summary.criticalAutonomyHours ? `${summary.criticalAutonomyHours}h continuous blackout runtime.` : `${summary.durationHours}h outage continuity.`}{" "}
              {hasPeak && summary.peakDemandShavedKw ? `Shaves ${summary.peakDemandShavedKw} kW contract demand.` : ""}{" "}
              {hasInd && summary.gridImportReductionPct ? `${summary.gridImportReductionPct}% grid import reduction.` : ""}
            </p>
          </div>
        </div>

        {/* Real-Life Facility Fit Footer */}
        {summary.realLifeExample && (
          <div className="pt-2 border-t border-slate-800/70 flex items-start gap-2.5 text-xs text-slate-300">
            <Building2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-white">Real-Life Campus Deployment:</strong>{" "}
              <span>{summary.realLifeExample}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Default: Light Theme
  return (
    <div className={`bg-white text-slate-900 rounded-2xl p-5 border border-slate-200/90 shadow-sm space-y-4 ${className}`}>
      {/* Top Banner Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono font-black text-xs px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
              {summary.id.toUpperCase()}
            </span>
            <span className="text-xs font-black uppercase tracking-wider text-slate-500">
              Package Architecture & Asset Composition
            </span>
            {recommendationTag && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                {recommendationTag}
              </span>
            )}
          </div>
          <h3 className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 tracking-tight">
            {summary.title}
          </h3>
          <p className="text-xs text-slate-600 mt-1 max-w-3xl leading-relaxed">
            {summary.targetAudience || (isBaseline ? "Direct engineering baseline calibrated to recorded site utility bills and critical loads." : "Tailored multi-benefit BESS package.")}
          </p>
        </div>

        {/* Big Composition Badge Formula */}
        <div className="shrink-0 text-left md:text-right">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
            System Offering Scope:
          </span>
          <span className="inline-block px-3 py-1.5 rounded-xl text-xs font-black bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs">
            {summary.compositionFormula}
          </span>
        </div>
      </div>

      {/* 4 Asset Composition Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: BESS Storage */}
        <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-3.5 space-y-1.5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-blue-600" />
              <span>BESS Energy Storage</span>
            </span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
              Core Hardware
            </span>
          </div>
          <div className="text-base font-black font-mono text-slate-900">
            {summary.powerKw} kW <span className="text-slate-400 font-normal text-xs">/</span> {summary.energyKwh} kWh
          </div>
          <p className="text-[11px] text-slate-600 leading-snug">
            {summary.durationHours}h Rated Discharge ({summary.cRate ?? 0.48} C-Rate) delivering ~{Math.round((summary.energyKwh || 261) * 0.6905)} kWh AC usable capacity at Year-10 EOL.
          </p>
        </div>

        {/* Card 2: Solar PV Integration */}
        <div className={`border rounded-xl p-3.5 space-y-1.5 shadow-2xs ${hasSolar ? "bg-amber-50/50 border-amber-200/80" : "bg-slate-50/60 border-slate-200/80 text-slate-400"}`}>
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${hasSolar ? "text-amber-800" : "text-slate-400"}`}>
              <Sun className={`w-3.5 h-3.5 ${hasSolar ? "text-amber-600" : "text-slate-400"}`} />
              <span>Solar PV Integration</span>
            </span>
            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${hasSolar ? "bg-amber-100 text-amber-800 border border-amber-200" : "bg-slate-100 text-slate-500 border border-slate-200"}`}>
              {hasSolar ? "Active Integration" : "Not Coupled"}
            </span>
          </div>
          <div className={`text-base font-black ${hasSolar ? "text-slate-900" : "text-slate-400 font-bold"}`}>
            {hasSolar ? (summary.solarShiftKwhPerDay ? `~${Math.round(summary.solarShiftKwhPerDay)} kWh/day Shifted` : "Solar Self-Consumption") : "Grid-Only Storage"}
          </div>
          <p className={`text-[11px] leading-snug ${hasSolar ? "text-slate-600" : "text-slate-400"}`}>
            {hasSolar
              ? "Absorbs daytime rooftop solar surplus, eliminating feed-in export penalties and midday curtailment."
              : "Operates independently with off-peak grid recharging; no solar panels required."}
          </p>
        </div>

        {/* Card 3: DG Removal / Fuel Cut */}
        <div className={`border rounded-xl p-3.5 space-y-1.5 shadow-2xs ${hasDg ? "bg-orange-50/50 border-orange-200/80" : "bg-slate-50/60 border-slate-200/80 text-slate-400"}`}>
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${hasDg ? "text-orange-800" : "text-slate-400"}`}>
              <Fuel className={`w-3.5 h-3.5 ${hasDg ? "text-orange-600" : "text-slate-400"}`} />
              <span>DG Removal & Diesel Cut</span>
            </span>
            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${hasDg ? "bg-orange-100 text-orange-800 border border-orange-200" : "bg-slate-100 text-slate-500 border border-slate-200"}`}>
              {hasDg ? "Generators Silenced" : "DG Retained"}
            </span>
          </div>
          <div className={`text-base font-black ${hasDg ? "text-slate-900" : "text-slate-400 font-bold"}`}>
            {hasDg ? (summary.dgDisplacedLitresPerDay ? `~${Math.round(summary.dgDisplacedLitresPerDay * 300).toLocaleString('en-IN')} L/yr Saved` : "100% DG Displacement") : "Emergency DG Retained"}
          </div>
          <p className={`text-[11px] leading-snug ${hasDg ? "text-slate-600" : "text-slate-400"}`}>
            {hasDg
              ? `Eliminates diesel generator runtime during outages (~${Math.round(summary.dgDisplacedLitresPerDay || 40)} L/day fuel saved), cutting fuel bills, generator noise, and exhaust emissions.`
              : "Diesel generators are kept as secondary backup reserves for rare multi-day grid blackouts."}
          </p>
        </div>

        {/* Card 4: Outage Backup & Grid Services */}
        <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-3.5 space-y-1.5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Reliability & Grid Services</span>
            </span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              Uninterrupted
            </span>
          </div>
          <div className="text-base font-black font-mono text-slate-900">
            {summary.criticalLoadKw ? `${summary.criticalLoadKw} kW Protected` : "Critical Protection"}
          </div>
          <p className="text-[11px] text-slate-600 leading-snug">
            {summary.criticalAutonomyHours ? `${summary.criticalAutonomyHours}h continuous blackout runtime.` : `${summary.durationHours}h outage continuity.`}{" "}
            {hasPeak && summary.peakDemandShavedKw ? `Shaves ${summary.peakDemandShavedKw} kW contract demand.` : ""}{" "}
            {hasInd && summary.gridImportReductionPct ? `${summary.gridImportReductionPct}% grid import reduction.` : ""}
          </p>
        </div>
      </div>

      {/* Real-Life Facility Fit Footer */}
      {summary.realLifeExample && (
        <div className="pt-2.5 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-600">
          <Building2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <strong className="text-slate-900 font-bold">Real-Life Campus Deployment:</strong>{" "}
            <span>{summary.realLifeExample}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * ScenarioRecommendationBadge
 * Displays the "Best for Customer" recommendation tag (e.g. Best Commercial Payback, Max Autonomy, etc.)
 */
export function ScenarioRecommendationBadge({
  tag,
  reason,
  className = "",
}: {
  tag?: string;
  reason?: string;
  className?: string;
}) {
  if (!tag) return null;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border tracking-tight shadow-2xs ${
        tag.includes("★") || tag.includes("Best")
          ? "bg-amber-100/90 text-amber-950 border-amber-300"
          : tag.includes("Max") || tag.includes("Resilience") || tag.includes("Autonomy")
          ? "bg-purple-100/90 text-purple-950 border-purple-300"
          : tag.includes("Solar")
          ? "bg-blue-100/90 text-blue-950 border-blue-300"
          : tag.includes("Diesel") || tag.includes("DG")
          ? "bg-orange-100/90 text-orange-950 border-orange-300"
          : tag.includes("Enterprise") || tag.includes("All-in-One")
          ? "bg-rose-100/90 text-rose-950 border-rose-300"
          : "bg-slate-100 text-slate-800 border-slate-300"
      } ${className}`}
      title={reason || tag}
    >
      <span>{tag}</span>
    </span>
  );
}

/**
 * Computes standardized viability grade and assessment reasons for any scenario case.
 */
export function getScenarioViabilityGrade(
  scenario: any,
  assumptions?: any
): {
  verdict: "green" | "amber" | "red";
  label: string;
  badgeClass: string;
  dotClass: string;
  reasons: string[];
  simplePayback: number;
  capexExLakhs: number;
  capexIncLakhs: number;
  netAnnualCashflowLakhs: number;
  tenYearProfitLakhs: number;
} {
  const grossSavings = scenario?.financials?.netAnnualSavingsLakhs ?? 0;
  const capexEx = scenario?.financials?.totalCapexExGstLakhs ?? 0;
  const capexInc = scenario?.financials?.totalCapexIncGstLakhs ?? 0;
  // BESS has zero routine O&M: net annual cashflow equals annual savings
  const netAnnualCashflow = grossSavings;
  const annualOmCost = 0;
  const payback = netAnnualCashflow > 0
    ? Number((capexEx / netAnnualCashflow).toFixed(1))
    : (scenario?.financials?.simplePaybackYears ?? 99);

  // 10-Year cumulative net cashflow calculation with 2% annual battery degradation (Zero BESS O&M)
  const degRate = ((assumptions?.degradationPercent ?? 2.0) / 100);
  let cumulative = -capexEx;
  for (let y = 1; y <= 10; y++) {
    const degFactor = Math.pow(1 - degRate, y - 1);
    const yrGross = grossSavings * degFactor;
    cumulative += yrGross;
  }
  const tenYearProfitLakhs = Math.max(0, cumulative);

  const reasons: string[] = [];

  if (scenario?.technicalWarnings && scenario.technicalWarnings.length > 0) {
    scenario.technicalWarnings.forEach((w: string) => reasons.push(w));
  } else {
    reasons.push("All technical feasibility hard gates and transformer capacity checks passed successfully.");
  }

  if (scenario?.applications?.includes("D") && (scenario?.metrics?.dgDisplacedLitresPerDay || 0) > 0) {
    const dailyL = scenario.metrics.dgDisplacedLitresPerDay;
    const annualLitres = Math.round(dailyL * (assumptions?.annualOperatingDays || 300));
    const dieselPrice = assumptions?.dgDieselCostPerLitre || 92;
    const grossValLakhs = (annualLitres * dieselPrice) / 100000;
    reasons.push(
      `DG fuel displacement cuts ~${annualLitres.toLocaleString("en-IN")} L/yr diesel runtime (₹${grossValLakhs.toFixed(2)}L gross fuel displacement).`
    );
  }

  if (scenario?.applications?.includes("P") && (scenario?.metrics?.peakDemandShavedKw || 0) > 0) {
    reasons.push(
      `Peak shaving mitigates maximum demand charges by shaving ${Math.round(scenario.metrics.peakDemandShavedKw)} kW of contract peak spikes.`
    );
  }

  if (scenario?.applications?.includes("S") && (scenario?.metrics?.solarShiftKwhPerDay || 0) > 0) {
    reasons.push(
      `Solar self-consumption shifts ~${Math.round(scenario.metrics.solarShiftKwhPerDay)} kWh/day of midday PV surplus to evening load windows.`
    );
  }

  if (scenario?.applications?.includes("B")) {
    const autonomy = scenario?.metrics?.criticalAutonomyHours || scenario?.durationHours || 2.0;
    reasons.push(
      `Guaranteed blackout protection maintains ${autonomy}h critical emergency power at Year-10 end-of-life.`
    );
  }

  reasons.push(
    `Provisional Installed CAPEX: ₹${capexEx.toFixed(2)}L Ex-GST | ₹${capexInc.toFixed(2)}L Inc-GST.`
  );

  if (payback <= 10.0) {
    reasons.push(
      `Payback benchmark: ${payback.toFixed(1)} years (accelerated under 60-month commercial lease facility).`
    );
  } else {
    reasons.push(
      `Commercial Structure: 60-month lease financing amortizes project setup via quarterly lease rent & 25.16% corporate tax shelter.`
    );
  }

  let verdict: "green" | "amber" | "red" = "green";
  let label = "VIABLE (GREEN)";
  let badgeClass = "bg-emerald-100 text-emerald-800 border-emerald-300";
  let dotClass = "bg-emerald-500";

  if (scenario?.feasibilityStatus === "INFEASIBLE") {
    verdict = "red";
    label = "NOT VIABLE (RED)";
    badgeClass = "bg-red-100 text-red-800 border-red-300";
    dotClass = "bg-red-500";
  } else if (
    scenario?.feasibilityStatus === "CONDITIONALLY_FEASIBLE" ||
    scenario?.feasibilityStatus === "FINANCIALLY_UNATTRACTIVE"
  ) {
    verdict = "amber";
    label = "CONDITIONAL (AMBER)";
    badgeClass = "bg-amber-100 text-amber-800 border-amber-300";
    dotClass = "bg-amber-500";
  }

  return {
    verdict,
    label,
    badgeClass,
    dotClass,
    reasons,
    simplePayback: payback,
    capexExLakhs: capexEx,
    capexIncLakhs: capexInc,
    netAnnualCashflowLakhs: netAnnualCashflow,
    tenYearProfitLakhs,
  };
}

/**
 * ScenarioViabilityMarkBadge
 * Prominently displays the Feasibility Mark (VIABLE (GREEN), CONDITIONAL (AMBER), NOT VIABLE (RED))
 */
export function ScenarioViabilityMarkBadge({
  verdict,
  paybackYears,
  status,
  className = "",
  size = "md",
}: {
  verdict?: "green" | "amber" | "red" | string;
  paybackYears?: number;
  status?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  let v = verdict;
  if (!v) {
    if (status === "INFEASIBLE" || (typeof paybackYears === "number" && paybackYears > 10.0)) {
      v = "red";
    } else if (
      status === "CONDITIONALLY_FEASIBLE" ||
      status === "FINANCIALLY_UNATTRACTIVE" ||
      (typeof paybackYears === "number" && paybackYears > 7.5)
    ) {
      v = "amber";
    } else if (typeof paybackYears === "number" && paybackYears <= 7.5) {
      v = "green";
    } else {
      v = "amber";
    }
  }

  const sizeClasses = {
    sm: "px-2 py-0.5 text-[9px]",
    md: "px-2.5 py-0.5 text-[10px]",
    lg: "px-3 py-1 text-xs font-black",
  }[size];

  if (v === "green") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-black uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-2xs ${sizeClasses} ${className}`}
        title="Commercially and technically viable with rapid payback"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 shadow-xs" />
        <span>VIABLE (GREEN)</span>
      </span>
    );
  } else if (v === "amber") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-black uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-300 shadow-2xs ${sizeClasses} ${className}`}
        title="Conditional viability: Requires tariff optimization, solar pairing, or demand escalation"
      >
        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0 shadow-xs" />
        <span>CONDITIONAL (AMBER)</span>
      </span>
    );
  } else {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-black uppercase tracking-wider bg-red-50 text-red-800 border border-red-300 shadow-2xs ${sizeClasses} ${className}`}
        title="Payback exceeds 10 years or hard engineering constraints failed"
      >
        <span className="w-2 h-2 rounded-full bg-red-500 shrink-0 shadow-xs" />
        <span>NOT VIABLE (RED)</span>
      </span>
    );
  }
}


