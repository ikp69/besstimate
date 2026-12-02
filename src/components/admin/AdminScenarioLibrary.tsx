"use client";

import React, { useState, useMemo } from "react";
import {
  ScenarioEvaluationResult,
  ScenarioFamily,
  ScenarioFeasibilityStatus,
} from "@/lib/types";
import {
  Star,
  ChevronDown,
  ChevronUp,
  FileText,
  Filter,
  Check,
  Layers,
  AlertTriangle,
  ShieldCheck,
  SearchX,
  LayoutGrid,
  Table,
  Zap,
  Clock,
  Sparkles,
  DollarSign,
  TrendingUp,
  Activity,
  Sliders,
} from "lucide-react";
import {
  ScenarioFeasibilityBadge,
  ApplicationBadgeGroup,
  ScenarioRecommendationBadge,
  ScenarioViabilityMarkBadge,
  getScenarioViabilityGrade,
  getScenarioOfferingSummary,
  ScenarioCompositionPills,
} from "@/components/shared/ScenarioBadges";
import {
  formatKw,
  formatKwh,
  formatLakhs,
  formatPaybackYears,
  formatHours,
} from "@/lib/formatters";

export interface AdminScenarioLibraryProps {
  scenarios?: ScenarioEvaluationResult[];
  selectedScenarioIds?: string[];
  primaryScenarioId?: string;
  maxPromotedScenarios?: number;
  onToggleScenario: (scenarioId: string) => void;
  onSetPrimaryScenario: (scenarioId: string) => void;
  onUpdateScenarioDuration?: (scenarioId: string, durationHours: number) => void;
  onOpenReportCustomizer?: () => void;
  onOpenLivePreview?: () => void;
}

const DURATION_TIERS: number[] = [2.0, 3.0, 4.0, 6.0];

/**
 * ScenarioSizingCard
 * Renders a full, publication-ready Sizing Option card for a scenario
 * with live duration switching, guaranteed blackout autonomy, dual load ratings,
 * CAPEX breakdown, and customer recommendation tag.
 */
function ScenarioSizingCard({
  scenario,
  isSelected,
  isPrimary,
  onToggleScenario,
  onSetPrimaryScenario,
  onUpdateDuration,
}: {
  scenario: ScenarioEvaluationResult;
  isSelected: boolean;
  isPrimary: boolean;
  onToggleScenario: (id: string) => void;
  onSetPrimaryScenario: (id: string) => void;
  onUpdateDuration?: (id: string, hours: number) => void;
}) {
  const financials = scenario.financials || ({} as Partial<ScenarioEvaluationResult["financials"]>);
  const metrics = scenario.metrics || ({} as Partial<ScenarioEvaluationResult["metrics"]>);
  const currentDuration = scenario.durationHours || 4.0;

  return (
    <div
      className={`rounded-2xl border p-6 flex flex-col justify-between transition-all duration-200 bg-white ${
        isPrimary
          ? "border-blue-500 ring-2 ring-blue-500/20 shadow-md"
          : isSelected
          ? "border-blue-400 bg-blue-50/10 shadow-sm"
          : "border-slate-200 hover:border-slate-300 hover:shadow-sm"
      }`}
    >
      <div>
        {/* Card Header: ID, Badges, and Primary Star */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono font-black text-slate-800 text-[11px] bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              {scenario.id}
            </span>
            <ScenarioRecommendationBadge
              tag={scenario.recommendationTag}
              reason={scenario.recommendationReason}
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isPrimary ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-blue-600 text-white flex items-center gap-1 shadow-2xs">
                <Star className="w-2.5 h-2.5 fill-white" />
                <span>Primary</span>
              </span>
            ) : isSelected ? (
              <button
                type="button"
                onClick={() => onSetPrimaryScenario(scenario.id)}
                className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100 flex items-center gap-1 transition-colors cursor-pointer"
                title="Make this the primary featured scenario in the report"
              >
                <Star className="w-2.5 h-2.5 text-amber-600" />
                <span>Make Primary</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Scenario Title & Target Family */}
        <h3 className="text-base font-bold text-slate-900 tracking-tight leading-snug">
          {scenario.title}
        </h3>
        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{scenario.targetAudience}</p>

        {/* What This Package Consists Of (Composition Pills) */}
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              System Scope:
            </span>
            <ScenarioViabilityMarkBadge
              paybackYears={financials.simplePaybackYears}
              status={scenario.feasibilityStatus}
              size="sm"
            />
          </div>
          <ScenarioCompositionPills summary={getScenarioOfferingSummary(scenario)} theme="light" size="xs" />
        </div>

        {/* Interactive Duration Tier Switcher */}
        <div className="mt-3.5 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between mb-1.5 text-[10px]">
            <span className="font-bold uppercase text-slate-400 tracking-wider flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>Sizing Duration Tier:</span>
            </span>
            <span className="font-mono font-bold text-blue-700">{currentDuration}h Active</span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {DURATION_TIERS.map((tier) => {
              const isActive = Math.abs(currentDuration - tier) < 0.2;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => onUpdateDuration?.(scenario.id, tier)}
                  className={`py-1 rounded-lg text-xs font-bold font-mono transition-all cursor-pointer flex items-center justify-center gap-1 ${
                    isActive
                      ? "bg-blue-600 text-white shadow-2xs ring-1 ring-blue-600"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200/70"
                  }`}
                  title={`Configure ${scenario.id} for ${tier} Hours BESS duration`}
                >
                  {isActive && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  <span>{tier}h</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* System Capacity Rating */}
        <div className="mt-3.5 text-2xl font-black text-slate-900 font-mono">
          {formatKw(scenario.powerKw ?? 0)}{" "}
          <span className="text-slate-400 font-normal text-lg">/</span>{" "}
          {formatKwh(scenario.energyKwh ?? 0)}
          <span className="text-xs font-semibold text-slate-500 block mt-0.5 font-sans">
            {currentDuration}h Target Duration • {scenario.cRate ?? 0.25} C-Rate
          </span>
        </div>

        {/* Load Autonomy & Nameplate Ratings Box */}
        <div className="bg-blue-50/70 p-3 rounded-xl border border-blue-200 mt-3 text-[11px]">
          <div className="space-y-1 text-[10px] text-slate-600">
            <div className="flex justify-between items-center">
              <span>Continuous Stable Load Autonomy:</span>
              <span className="font-mono font-bold text-slate-800">{metrics.stableLoadAutonomyHours ?? 0}h</span>
            </div>
            <div className="flex justify-between items-center">
              <span>Inverter Continuous PCS Rating:</span>
              <span className="font-mono font-bold text-slate-800">{scenario.powerKw ?? 0} kW</span>
            </div>
          </div>
        </div>

        {/* Turnkey Commercial Financials Grid */}
        <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100 text-xs">
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
            <span className="text-[10px] text-slate-500 block">Turnkey CAPEX (Ex-GST)</span>
            <span className="font-bold font-mono text-slate-900 text-sm">
              {formatLakhs(financials.totalCapexExGstLakhs)}
            </span>
            <span className="text-[9px] text-slate-400 block mt-0.5">
              Inc-GST: {formatLakhs(financials.totalCapexIncGstLakhs)}
            </span>
          </div>
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
            <span className="text-[10px] text-slate-500 block">Annual Net Savings</span>
            <span className="font-bold font-mono text-emerald-700 text-sm">
              {formatLakhs(financials.netAnnualSavingsLakhs)}
            </span>
            <span className="text-[9px] text-slate-400 block mt-0.5">Stacked net benefit</span>
          </div>
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
            <span className="text-[10px] text-slate-500 block">Simple Payback</span>
            <span className="font-bold font-mono text-slate-900 text-sm">
              {formatPaybackYears(financials.simplePaybackYears)}
            </span>
            <span className="text-[9px] text-slate-400 block mt-0.5">
              DCF: {formatPaybackYears(financials.dcfPaybackYears)}
            </span>
          </div>
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
            <span className="text-[10px] text-slate-500 block">10-Yr NPV / IRR</span>
            <span className="font-bold font-mono text-blue-700 text-sm">
              {formatLakhs(financials.tenYearNpvLakhs, 1)} / {financials.irrPercent ?? 0}%
            </span>
            <span className="text-[9px] text-slate-400 block mt-0.5">15-yr DCF model</span>
          </div>
        </div>

        {/* Operating Dispatch Focus */}
        <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-600 leading-snug">
          <strong className="text-slate-800 block mb-0.5">Operating Dispatch Focus:</strong>
          {scenario.realLifeExample}
        </div>
      </div>

      {/* Card Action Footer */}
      <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onToggleScenario(scenario.id)}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            isSelected
              ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
              : "bg-slate-900 hover:bg-slate-800 text-white"
          }`}
        >
          {isSelected ? (
            <>
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>Promoted to Report</span>
            </>
          ) : (
            <span>+ Promote to Customer Report</span>
          )}
        </button>
      </div>
    </div>
  );
}

/**
 * ScenarioDetailDrawer
 * Expanded technical audit drawer detailing load profiles, energy accounting,
 * feasibility warnings, and mathematical assumptions for a single scenario.
 */
function ScenarioDetailDrawer({
  scenario,
  isPrimary,
  isSelected,
  onToggleScenario,
  onSetPrimaryScenario,
  onUpdateDuration,
}: {
  scenario: ScenarioEvaluationResult;
  isPrimary: boolean;
  isSelected: boolean;
  onToggleScenario: (id: string) => void;
  onSetPrimaryScenario: (id: string) => void;
  onUpdateDuration?: (id: string, hours: number) => void;
}) {
  const metrics = scenario.metrics || ({} as Partial<ScenarioEvaluationResult["metrics"]>);
  const warnings = scenario.technicalWarnings || [];
  const assumptions = scenario.keyAssumptions || {};
  const currentDuration = scenario.durationHours || 4.0;

  return (
    <tr id={`scenario-detail-${scenario.id}`} className="bg-slate-50/80 border-y border-slate-200">
      <td colSpan={11} className="p-4 text-xs">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          {/* Header & Quick Action Buttons */}
          <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-slate-100 gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-black text-slate-900 text-sm">
                  {scenario.id}: {scenario.title}
                </span>
                <ScenarioRecommendationBadge
                  tag={scenario.recommendationTag}
                  reason={scenario.recommendationReason}
                />
              </div>
              {scenario.realLifeExample && (
                <p className="text-slate-500 text-[11px] mt-0.5">{scenario.realLifeExample}</p>
              )}
            </div>

            <div className="flex items-center gap-2 print:hidden">
              {/* Duration Switcher inside Drawer */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-500 font-bold px-1.5">Duration:</span>
                {DURATION_TIERS.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => onUpdateDuration?.(scenario.id, tier)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                      Math.abs(currentDuration - tier) < 0.2
                        ? "bg-blue-600 text-white shadow-2xs"
                        : "bg-white text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {tier}h
                  </button>
                ))}
              </div>

              {!isPrimary && isSelected && (
                <button
                  type="button"
                  onClick={() => onSetPrimaryScenario(scenario.id)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Star className="w-3 h-3 text-amber-600" />
                  <span>Make Primary Option</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleScenario(scenario.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                    : "bg-blue-600 text-white hover:bg-blue-500"
                }`}
              >
                {isSelected ? "Remove from Customer Report" : "Promote to Customer Report"}
              </button>
            </div>
          </div>

          {/* Technical Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px]">
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/70">
              <span className="text-slate-500 block">Critical Operating Load</span>
              <strong className="text-slate-900 font-mono text-sm">
                {metrics.criticalLoadKw ?? 0} kW
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Runtime: {metrics.criticalAutonomyHours ?? 0}h
              </span>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/70">
              <span className="text-slate-500 block">Peak Shaving Active Window</span>
              <strong className="text-amber-700 font-mono text-sm">
                {metrics.peakDemandShavedKw ?? 0} kW
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Shaved from contract peak
              </span>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/70">
              <span className="text-slate-500 block">Solar Export Shifted</span>
              <strong className="text-blue-700 font-mono text-sm">
                {metrics.solarShiftKwhPerDay ?? 0} kWh/day
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Discharged in evening peak
              </span>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/70">
              <span className="text-slate-500 block">DG Fuel Displaced</span>
              <strong className="text-emerald-700 font-mono text-sm">
                {metrics.dgDisplacedLitresPerDay ?? 0} L/day
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Zero noise & emissions
              </span>
            </div>
          </div>

          {/* Feasibility Assessment Notes & Warnings */}
          <div className="bg-blue-50/50 p-3 rounded-lg border border-blue-200 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-1.5 font-bold text-blue-950">
              <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Engineering Feasibility Assessment:</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              {scenario.feasibilityReason || "No feasibility assessment remarks provided."}
            </p>

            {warnings.length > 0 && (
              <div className="pt-2 border-t border-blue-200/60 space-y-1">
                {warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-amber-900 text-[10px]">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Key Mathematical Assumptions */}
          {Object.keys(assumptions).length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-[10px] pt-1">
              {Object.entries(assumptions).map(([k, v]) => (
                <div key={k} className="border border-slate-200 p-2 rounded bg-slate-50">
                  <span className="text-slate-400 block font-medium truncate" title={k}>
                    {k}
                  </span>
                  <span className="font-bold font-mono text-slate-800 block truncate" title={String(v)}>
                    {String(v)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}

/**
 * ScenarioTableRow
 * Renders an individual canonical scenario row in the table view with interactive duration pills.
 */
function ScenarioTableRow({
  scenario,
  isSelected,
  isPrimary,
  isExpanded,
  onToggleScenario,
  onToggleExpand,
  onUpdateDuration,
}: {
  scenario: ScenarioEvaluationResult;
  isSelected: boolean;
  isPrimary: boolean;
  isExpanded: boolean;
  onToggleScenario: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onUpdateDuration?: (id: string, hours: number) => void;
}) {
  const financials = scenario.financials || ({} as Partial<ScenarioEvaluationResult["financials"]>);
  const metrics = scenario.metrics || ({} as Partial<ScenarioEvaluationResult["metrics"]>);
  const currentDuration = scenario.durationHours || 4.0;

  return (
    <tr
      className={`transition-colors ${
        isSelected
          ? "bg-blue-50/50 hover:bg-blue-50/80 font-medium"
          : "hover:bg-slate-50/60"
      }`}
    >
      {/* Checkbox Selector */}
      <td className="py-3 px-3 text-center print:hidden">
        <button
          type="button"
          role="checkbox"
          aria-checked={isSelected}
          aria-label={`${isSelected ? "Deselect" : "Select"} scenario ${scenario.id}: ${scenario.title}`}
          onClick={() => onToggleScenario(scenario.id)}
          className={`w-5 h-5 rounded flex items-center justify-center transition-all cursor-pointer ${
            isSelected
              ? "bg-blue-600 text-white shadow-sm"
              : "border border-slate-300 hover:border-slate-400 bg-white"
          }`}
          title={isSelected ? "Remove from Customer Report" : "Include in Customer Report"}
        >
          {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
        </button>
      </td>

      {/* ID & Title */}
      <td className="py-3 px-3">
        <div className="flex items-start gap-2">
          <span className="font-mono font-black text-slate-800 text-[11px] bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0 mt-0.5">
            {scenario.id}
          </span>
          <div>
            <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
              <span>{scenario.title}</span>
              {isPrimary && (
                <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-blue-600 text-white flex items-center gap-0.5">
                  <Star className="w-2.5 h-2.5 fill-white text-white" />
                  <span>PRIMARY</span>
                </span>
              )}
              <ScenarioRecommendationBadge
                tag={scenario.recommendationTag}
                reason={scenario.recommendationReason}
              />
            </div>
            <span className="text-[10px] text-slate-500 block">{scenario.family}</span>
          </div>
        </div>
      </td>

      {/* Application Badges */}
      <td className="py-3 px-3 text-center">
        <ApplicationBadgeGroup applications={scenario.applications} variant="short" />
      </td>

      {/* PCS Inverter kW */}
      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
        {scenario.powerKw ?? 0} kW
      </td>

      {/* Battery kWh & Duration Pills */}
      <td className="py-3 px-3 text-right">
        <span className="font-mono font-bold text-slate-900 text-xs block">
          {scenario.energyKwh ?? 0} kWh
        </span>
        <div className="flex items-center justify-end gap-1 mt-1 print:hidden">
          {DURATION_TIERS.map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => onUpdateDuration?.(scenario.id, tier)}
              className={`px-1.5 py-0.2 rounded text-[9px] font-bold font-mono transition-colors cursor-pointer ${
                Math.abs(currentDuration - tier) < 0.2
                  ? "bg-blue-600 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
              title={`Switch to ${tier}h duration`}
            >
              {tier}h
            </button>
          ))}
        </div>
      </td>

      {/* Critical Autonomy */}
      <td className="py-3 px-3 text-right font-mono text-emerald-700 font-bold">
        {metrics.criticalAutonomyHours ?? 0}h
        <span className="text-[10px] text-slate-400 block font-normal">
          (Stable: {metrics.stableLoadAutonomyHours ?? 0}h)
        </span>
      </td>

      {/* CAPEX */}
      <td className="py-3 px-3 text-right font-mono text-slate-900">
        {formatLakhs(financials.totalCapexExGstLakhs)}
        <span className="text-[10px] text-slate-400 block font-normal">
          ({formatLakhs(financials.totalCapexIncGstLakhs)} Inc-GST)
        </span>
      </td>

      {/* Net Annual Savings */}
      <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">
        {formatLakhs(financials.netAnnualSavingsLakhs)} / yr
      </td>

      {/* Payback */}
      <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
        {formatPaybackYears(financials.simplePaybackYears)}
        <span className="text-[10px] text-slate-400 block font-normal">
          (DCF: {formatPaybackYears(financials.dcfPaybackYears)})
        </span>
      </td>

      {/* Technical Feasibility Status & Viability Mark */}
      <td className="py-3 px-3 text-center">
        <div className="flex flex-col items-center gap-1">
          <ScenarioViabilityMarkBadge
            paybackYears={financials.simplePaybackYears}
            status={scenario.feasibilityStatus}
            size="sm"
          />
        </div>
      </td>

      {/* Details Toggle */}
      <td className="py-3 px-3 text-center print:hidden">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={`scenario-detail-${scenario.id}`}
          onClick={() => onToggleExpand(scenario.id)}
          className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          title="View Detailed Engineering Traces"
        >
          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </td>
    </tr>
  );
}

/**
 * AdminScenarioLibrary
 * Central administrative component for browsing, configuring duration tiers,
 * comparing recommendations, and promoting the 10 Canonical Scenarios.
 */
export function AdminScenarioLibrary({
  scenarios = [],
  selectedScenarioIds = [],
  primaryScenarioId = "",
  maxPromotedScenarios = 3,
  onToggleScenario,
  onSetPrimaryScenario,
  onUpdateScenarioDuration,
  onOpenReportCustomizer,
  onOpenLivePreview,
}: AdminScenarioLibraryProps) {
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [selectedFamily, setSelectedFamily] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [onlyPromoted, setOnlyPromoted] = useState<boolean>(false);
  const [expandedScenarioId, setExpandedScenarioId] = useState<string | null>(null);

  // Extract unique Scenario Families
  const families: ScenarioFamily[] = useMemo(() => {
    if (!Array.isArray(scenarios)) return [];
    const set = new Set<ScenarioFamily>();
    scenarios.forEach((s) => {
      if (s?.family) set.add(s.family);
    });
    return Array.from(set);
  }, [scenarios]);

  // Filter scenarios
  const filteredScenarios = useMemo(() => {
    if (!Array.isArray(scenarios)) return [];
    return scenarios.filter((s) => {
      if (!s) return false;
      const matchFamily = selectedFamily === "all" || s.family === selectedFamily;
      const matchStatus = selectedStatus === "all" || s.feasibilityStatus === selectedStatus;
      const matchPromoted = !onlyPromoted || selectedScenarioIds.includes(s.id);
      return matchFamily && matchStatus && matchPromoted;
    });
  }, [scenarios, selectedFamily, selectedStatus, onlyPromoted, selectedScenarioIds]);

  const handleToggleExpand = (id: string) => {
    setExpandedScenarioId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-8">
      {/* Header & Global Action Controls */}
      <div className="p-6 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-blue-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-blue-500/20 text-blue-300 border border-blue-400/30">
              Admin Engineering Matrix
            </span>
            <span className="text-xs text-slate-400 font-mono">10 Canonical Scenarios (31 Combinations)</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              Multi-Duration Sizing (2h to 6h)
            </span>
          </div>
          <h2 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
            <span>BESS Application Scenario Library & Sizing Engine</span>
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Configure sizing durations (2h–6h), review customer recommendation tags, and select up to {maxPromotedScenarios} configurations to promote into Section 3 of the customer report and printable PDF.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap print:hidden">
          <div className="bg-white/10 backdrop-blur px-3 py-1.5 rounded-xl border border-white/10 text-right">
            <span className="text-[10px] text-slate-300 block uppercase font-bold">Selected for Report</span>
            <span className="text-base font-black text-emerald-400 font-mono">
              {selectedScenarioIds.length}{" "}
              <span className="text-xs text-slate-400 font-normal">
                / {maxPromotedScenarios} promoted
              </span>
            </span>
          </div>

          {onOpenReportCustomizer && (
            <button
              type="button"
              onClick={onOpenReportCustomizer}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Customize Sections</span>
            </button>
          )}

          {onOpenLivePreview && (
            <button
              type="button"
              onClick={onOpenLivePreview}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-slate-900 hover:bg-slate-100 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>Live Print Preview</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & View Mode Bar */}
      <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs print:hidden">
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* View Mode Toggle */}
          <div className="bg-slate-200/80 p-0.5 rounded-xl flex items-center border border-slate-300">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === "cards"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Detailed Sizing Cards ({filteredScenarios.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === "table"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>Table View</span>
            </button>
          </div>

          <div className="h-4 w-px bg-slate-300 mx-1" />

          {/* Family Filter */}
          <select
            aria-label="Filter by scenario family"
            value={selectedFamily}
            onChange={(e) => setSelectedFamily(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">All Scenario Families ({families.length || 10})</option>
            {families.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          {/* Feasibility Filter */}
          <select
            aria-label="Filter by feasibility status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">All Feasibility Statuses</option>
            <option value="FEASIBLE">Feasible Only</option>
            <option value="CONDITIONALLY_FEASIBLE">Conditional Only</option>
            <option value="FINANCIALLY_UNATTRACTIVE">Low ROI Only</option>
          </select>

          {/* Promoted Only Toggle */}
          <button
            type="button"
            onClick={() => setOnlyPromoted((prev) => !prev)}
            className={`px-2.5 py-1 rounded-lg font-bold border transition-colors cursor-pointer ${
              onlyPromoted
                ? "bg-blue-50 text-blue-800 border-blue-300"
                : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
            }`}
          >
            {onlyPromoted ? "✓ Showing Promoted Only" : "Show Promoted Only"}
          </button>
        </div>

        <div className="text-[11px] text-slate-500 font-mono">
          Showing {filteredScenarios.length} of {scenarios.length} evaluated configurations
        </div>
      </div>

      {/* Main Content: Cards View vs Table View */}
      {filteredScenarios.length === 0 ? (
        <div className="py-16 px-4 text-center">
          <div className="flex flex-col items-center justify-center text-slate-400 space-y-2">
            <SearchX className="w-10 h-10 text-slate-300" />
            <p className="font-bold text-slate-700 text-sm">No scenarios match your filter criteria</p>
            <p className="text-xs text-slate-400 max-w-sm">
              Try resetting the family filter or turning off &quot;Show Promoted Only&quot; to see all available configurations.
            </p>
          </div>
        </div>
      ) : viewMode === "cards" ? (
        /* Detailed Sizing Cards Grid */
        <div className="p-6 bg-slate-50/50">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredScenarios.map((s) => {
              const isSelected = selectedScenarioIds.includes(s.id);
              const isPrimary = primaryScenarioId === s.id;

              return (
                <ScenarioSizingCard
                  key={s.id}
                  scenario={s}
                  isSelected={isSelected}
                  isPrimary={isPrimary}
                  onToggleScenario={onToggleScenario}
                  onSetPrimaryScenario={onSetPrimaryScenario}
                  onUpdateDuration={onUpdateScenarioDuration}
                />
              );
            })}
          </div>
        </div>
      ) : (
        /* Compact Table View */
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100/70 text-slate-600 uppercase text-[10px] tracking-wider font-bold">
                <th scope="col" className="py-2.5 px-3 text-center w-12 print:hidden">Publish</th>
                <th scope="col" className="py-2.5 px-3">Scenario ID & Name</th>
                <th scope="col" className="py-2.5 px-3 text-center">Applications</th>
                <th scope="col" className="py-2.5 px-3 text-right">Inverter (PCS)</th>
                <th scope="col" className="py-2.5 px-3 text-right">Battery (Nameplate)</th>
                <th scope="col" className="py-2.5 px-3 text-right">Critical Runtime</th>
                <th scope="col" className="py-2.5 px-3 text-right">Turnkey CAPEX</th>
                <th scope="col" className="py-2.5 px-3 text-right">Net Annual Savings</th>
                <th scope="col" className="py-2.5 px-3 text-right">Payback</th>
                <th scope="col" className="py-2.5 px-3 text-center">Technical Status</th>
                <th scope="col" className="py-2.5 px-3 text-center w-10 print:hidden">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredScenarios.map((s) => {
                const isSelected = selectedScenarioIds.includes(s.id);
                const isPrimary = primaryScenarioId === s.id;
                const isExpanded = expandedScenarioId === s.id;

                return (
                  <React.Fragment key={s.id}>
                    <ScenarioTableRow
                      scenario={s}
                      isSelected={isSelected}
                      isPrimary={isPrimary}
                      isExpanded={isExpanded}
                      onToggleScenario={onToggleScenario}
                      onToggleExpand={handleToggleExpand}
                      onUpdateDuration={onUpdateScenarioDuration}
                    />

                    {isExpanded && (
                      <ScenarioDetailDrawer
                        scenario={s}
                        isPrimary={isPrimary}
                        isSelected={isSelected}
                        onToggleScenario={onToggleScenario}
                        onSetPrimaryScenario={onSetPrimaryScenario}
                        onUpdateDuration={onUpdateScenarioDuration}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
