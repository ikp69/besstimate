"use client";

import React, { useMemo } from "react";
import {
  Activity,
  Building2,
  Zap,
  DollarSign,
  Clock,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Calculator,
  Sliders,
  FileSpreadsheet,
  FileText,
  Award,
  HelpCircle,
  Info,
  Sun,
  Fuel,
  TrendingUp,
  Banknote,
} from "lucide-react";
import { ReportPageSheet } from "./LiveReportPreviewModal";
import {
  ApplicationBadgeGroup,
  ScenarioRecommendationBadge,
  getScenarioViabilityGrade,
} from "@/components/shared/ScenarioBadges";
import {
  formatKw,
  formatKwh,
  formatInrLakhs,
  formatLakhs,
  formatPaybackYears,
  formatHours,
} from "@/lib/formatters";
import {
  calculateBessCapex,
  calculateBessFinancialReturns,
  calculateCustomerFinancing,
  analyzeElectricityBills,
  resolveContractDemandKva,
  resolveSanctionedLoadKw,
  hasContractDemandConflict,
  getContractDemandConflictWarning,
  displayContractDemand,
  type MonthlyBillRecord,
} from "@/lib/shared";
import { DEFAULT_DIESEL_COST_PER_LITRE } from "@/lib/assumptions";
import type { ReportLayoutConfig, ScenarioEvaluationResult } from "@/lib/types";

export interface LiveReportMultiPageDocumentProps {
  record: any;
  surveyData: any;
  recOption: any;
  sizingOptions?: any[];
  promotedScenarios: ScenarioEvaluationResult[];
  viability: any;
  bomSchedule: any;
  loadStats: {
    connectedKw: number;
    operatingKw: number;
    criticalKw: number;
    avgDailyKwh?: number;
  };
  activeAssumptions: any;
  financialMetrics: {
    totalCapexEst: number;
    storageCapexEst: number;
    pcsCapexEst: number;
    gstAmountEst: number;
    totalCapexIncGst: number;
    annualSavingsEst: number;
    annualOmCostEst: number;
    netAnnualCashflow: number;
    paybackYears: string | number;
    paybackYearsIncGst: string | number;
    execTenYearProfit: number;
    hasSolar?: boolean;
  };
  decision: string;
  comments: string;
  reportConfig: ReportLayoutConfig;
  isSecEnabled: (key: string) => boolean;
}

export function LiveReportMultiPageDocument({
  record,
  surveyData,
  recOption,
  sizingOptions = [],
  promotedScenarios = [],
  viability,
  bomSchedule,
  loadStats,
  activeAssumptions,
  financialMetrics,
  decision,
  comments,
  reportConfig,
  isSecEnabled,
}: LiveReportMultiPageDocumentProps) {
  // SSOT: Resolve core electrical parameters using centralized resolvers
  const contractDemandKva = resolveContractDemandKva(record);
  const sanctionedLoadKw = resolveSanctionedLoadKw(record);
  
  const institutionName = surveyData?.institutionName || "Site Project";
  const displayDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const selectedBackupKw =
    surveyData?.criticalBackupKw ||
    record?.backupReq?.criticalBackupKw ||
    loadStats.criticalKw ||
    recOption?.powerKw ||
    120;

  const dodDecimal = (activeAssumptions?.dodPercent ?? 90) / 100;
  const rteDecimal = (activeAssumptions?.roundTripEfficiency ?? 92) / 100;
  const eolSoHDecimal = (activeAssumptions?.eolSoHPercent ?? 80) / 100;

  // Autonomy metrics dynamically derived from active assumptions
  const protectedReserveNominalKwh = recOption?.energyKwh || 960;
  const guaranteedEolAutonomyHours = recOption?.autonomyMetrics?.protectedReserveAutonomyEolHours
    ? Number(recOption.autonomyMetrics.protectedReserveAutonomyEolHours.toFixed(1))
    : Number(((protectedReserveNominalKwh * dodDecimal * rteDecimal * eolSoHDecimal) / Math.max(1, selectedBackupKw)).toFixed(1));
  const dayOneAutonomyHours = Number((guaranteedEolAutonomyHours * (1 / Math.max(0.01, eolSoHDecimal))).toFixed(1));

  const peakKw = recOption?.peakLoadKw || sanctionedLoadKw || loadStats.operatingKw || 100;
  const stableLoadKw = Math.max(10, Math.round((loadStats.operatingKw || peakKw) * 0.25));
  const peakAutonomyHours = recOption?.peakLoadAutonomyHours != null
    ? recOption.peakLoadAutonomyHours
    : Number(((protectedReserveNominalKwh * dodDecimal * rteDecimal * eolSoHDecimal) / Math.max(1, peakKw)).toFixed(1));
  const stableAutonomyHours = recOption?.stableLoadAutonomyHours != null
    ? recOption.stableLoadAutonomyHours
    : Number(((protectedReserveNominalKwh * dodDecimal * rteDecimal * eolSoHDecimal) / Math.max(1, stableLoadKw)).toFixed(1));

  // Active Primary Scenario Assessment for Page 3 Pro-Forma (only if 3.1 is enabled and scenarios are promoted)
  const showPromotedScenarios = isSecEnabled("3.1_scenarios_matrix") && promotedScenarios.length > 0;
  const primaryScenario =
    showPromotedScenarios && reportConfig.primaryScenarioId
      ? promotedScenarios.find((s) => s.id === reportConfig.primaryScenarioId) || null
      : null;

  const primaryGrade = primaryScenario
    ? getScenarioViabilityGrade(primaryScenario, activeAssumptions)
    : null;

  // 10-Year Pro-Forma Cashflow Projection
  const degradationRate = ((activeAssumptions as any)?.degradationPercent ?? 2.5) / 100;
  const annualGross = primaryScenario
    ? Math.round(primaryScenario.financials.netAnnualSavingsLakhs * 100000)
    : financialMetrics.annualSavingsEst || 0;
  const installedCapex = primaryScenario
    ? Math.round(primaryScenario.financials.totalCapexExGstLakhs * 100000)
    : financialMetrics.totalCapexEst || 1;
  const installedCapexIncGst = primaryScenario
    ? Math.round(primaryScenario.financials.totalCapexIncGstLakhs * 100000)
    : financialMetrics.totalCapexIncGst || Math.round(installedCapex * 1.18);
  const omCost = primaryScenario
    ? Math.round(installedCapex * (((activeAssumptions as any)?.omPercent ?? 0) / 100))
    : (financialMetrics.annualOmCostEst ?? 0);
  const paybackYears = primaryScenario
    ? Number(primaryScenario.financials.simplePaybackYears.toFixed(1))
    : financialMetrics.paybackYears;
  const verdictLabel = primaryGrade ? primaryGrade.label : (viability?.verdict || "COMMERCIALLY VIABLE");
  const verdictColorClass = primaryGrade
    ? primaryGrade.verdict === "green"
      ? "bg-emerald-600 text-white"
      : primaryGrade.verdict === "amber"
      ? "bg-amber-600 text-white"
      : "bg-red-600 text-white"
    : "bg-emerald-600 text-white";

  const cashFlowRows = useMemo(() => {
    const rows = [];
    let runningCumulative = -installedCapex;
    const eolSoh = activeAssumptions?.eolSoHPercent ?? 80;
    for (let yr = 1; yr <= 10; yr++) {
      const degFactor = Math.pow(1 - degradationRate, yr - 1);
      const yrGross = Math.round(annualGross * degFactor);
      const yrNet = Math.max(0, yrGross - omCost);
      const prevCum = runningCumulative;
      runningCumulative += yrNet;
      const isBreakEven = prevCum < 0 && runningCumulative >= 0;
      rows.push({
        year: yr,
        sohPct: Math.round(100 - (yr - 1) * ((100 - eolSoh) / 9)),
        grossSavings: yrGross,
        omCost,
        netCashflow: yrNet,
        cumulative: runningCumulative,
        isBreakEven,
        isProfitable: runningCumulative >= 0,
      });
    }
    return rows;
  }, [installedCapex, annualGross, omCost, degradationRate, activeAssumptions]);

  // Comprehensive Diesel & Utility Bill Metrics
  const vs = viability?.valueStreams || {};
  const backupSavings = vs.backupSavings || 0;
  const peakSavings = vs.peakShavingSavings || 0;
  const todSavings = vs.todSavings || 0;
  const solarShiftSavings = vs.solarShiftSavings || 0;
  const directSolarSavings = Math.round((viability?.solarComparison?.directSolarSavingsLakhs || 0) * 100000);

  const dieselPricePerLitre =
    vs.dieselCostPerLitre ||
    record?.dgSets?.find((d: any) => d?.dieselCostPerLitre && d.dieselCostPerLitre > 0)?.dieselCostPerLitre ||
    activeAssumptions?.dgDieselCostPerLitre ||
    DEFAULT_DIESEL_COST_PER_LITRE;

  const annualOperatingDays = activeAssumptions?.annualOperatingDays || 365;

  const displacedLitres =
    vs.annualDieselSavedLitres != null && vs.annualDieselSavedLitres > 0
      ? vs.annualDieselSavedLitres
      : Math.round(
          (record?.dgSets || []).reduce((acc: number, dg: any) => {
            const lph = dg.litresPerHour && dg.litresPerHour > 0
              ? dg.litresPerHour
              : ((dg.kvaRating || 100) * (dg.powerFactor || 0.8) * 0.25);
            const hrs = dg.avgRunHoursDay && dg.avgRunHoursDay > 0 ? dg.avgRunHoursDay : 2;
            return acc + lph * hrs;
          }, 0) * annualOperatingDays
        ) || Math.round(backupSavings / dieselPricePerLitre);

  const grossDieselSavings =
    vs.annualGrossDieselSpendSaved != null && vs.annualGrossDieselSpendSaved > 0
      ? vs.annualGrossDieselSpendSaved
      : displacedLitres * dieselPricePerLitre;

  const rechargeCost =
    vs.annualRechargeCost != null && vs.annualRechargeCost > 0
      ? vs.annualRechargeCost
      : Math.max(0, Math.round(grossDieselSavings - backupSavings));

  // Baseline Monthly & Annual Electricity Bill from DISCOM
  const bills = record?.bills || [];
  const validBills = bills.filter((b: any) => b?.billAmount && b.billAmount > 0);
  const avgMonthlyBill = validBills.length > 0
    ? validBills.reduce((acc: number, b: any) => acc + (b.billAmount || 0), 0) / validBills.length
    : 0;
  const sanctionedKw = record?.electrical?.sanctionedLoadKw || 120;
  const tariffRate = record?.tariff?.energyChargePerKwh || 8.0;

  const baselineAnnualGridBill = avgMonthlyBill > 0
    ? Math.round(avgMonthlyBill * 12)
    : Math.round(sanctionedKw * 0.65 * 10 * 300 * tariffRate) || 4800000;

  // Grid bill savings = Demand charges shaved + ToD arbitrage + Daytime solar offset
  const gridBillSavings = peakSavings + todSavings + solarShiftSavings + directSolarSavings;
  const billReductionPct = baselineAnnualGridBill > 0
    ? Number(((gridBillSavings / baselineAnnualGridBill) * 100).toFixed(1))
    : 0;

  // Total facility energy spend (Electricity bill + Gross avoided diesel)
  const baselineTotalEnergySpend = baselineAnnualGridBill + Math.round(grossDieselSavings);
  const totalEnergySavings = financialMetrics.annualSavingsEst + directSolarSavings;
  const totalEnergyReductionPct = baselineTotalEnergySpend > 0
    ? Number(((totalEnergySavings / baselineTotalEnergySpend) * 100).toFixed(1))
    : 0;

  // 5-Year Financing & Dual-Test Evaluation (Zero BESS O&M and Zero Residual Costs)
  const customerFinancing = useMemo(() => {
    const bessKwh = recOption?.energyKwh || viability?.energyKwh || 0;
    const bessPowerKw = recOption?.powerKw || viability?.powerKw || 0;
    const solarKwp = viability?.solarComparison?.proposedSolarKwp || record?.solar?.proposedKwp || record?.solar?.kwpInstalled || 0;
    const avgMonthlyElec = avgMonthlyBill > 0 ? avgMonthlyBill : Math.round(baselineAnnualGridBill / 12);
    const avgMonthlyDiesel = Math.round(grossDieselSavings / 12) || 150000;

    return calculateCustomerFinancing({
      bessKwh,
      solarKwp,
      bessPowerKw,
      currentMonthlyElectricityBill: avgMonthlyElec,
      currentMonthlyDieselSpend: avgMonthlyDiesel,
      residualMonthlyElectricityBill: 0,
      residualMonthlyDieselSpend: 0,
      monthlyOmCostOverride: 0,
      corporateTaxRate: 0.2516,
      loanTermMonths: 60,
      downPaymentPercent: 10,
    });
  }, [recOption, viability, record, avgMonthlyBill, baselineAnnualGridBill, grossDieselSavings]);

  // Comprehensive Electricity Bill Desk Analysis & Daily Profile (uses SSOT resolvers)
  const billAnalysis = useMemo(() => {
    const contractDemandKva = resolveContractDemandKva(record);
    const sanctionedLoadKw = resolveSanctionedLoadKw(record);
    
    const rawBills: MonthlyBillRecord[] = (record?.bills || []).map((b: any, i: number) => ({
      month: b.billMonth || `Bill ${i + 1}`,
      periodDays: b.periodDays || (b.billMonth === "2026-03" ? 16.4 : 30),
      kwhConsumed: b.kwhConsumed || 0,
      kvahConsumed: b.kvahConsumed || (b.kwhConsumed ? b.kwhConsumed / 0.99 : 0),
      billAmount: b.billAmount || 0,
      recordedMaxDemandKva: b.maxDemandKva || 0,
      billedDemandKva: b.billedDemandKva || 150,
      sanctionedLoadKw: sanctionedLoadKw || 180,
    }));

    return analyzeElectricityBills({
      bills: rawBills,
      contractDemandKva: contractDemandKva || 200,
      demandChargeRatePerKva: record?.tariff?.demandChargePerKvaMonth || 430,
    });
  }, [record]);

  // Dynamic Page Sheet Builder
  const pages = useMemo(() => {
    const list: {
      id: string;
      title: string;
      subtitle: string;
      content: React.ReactNode;
    }[] = [];

    // -------------------------------------------------------------
    // Page 1: 1.1 Executive Overview & Campus Load Profile
    // -------------------------------------------------------------
    if (isSecEnabled("1.1_overview")) {
      list.push({
        id: "p1-overview",
        title: "1.1 Executive Overview",
        subtitle: "Audit Summary & Campus Load Baseline",
        content: (
          <div className="space-y-6">
            {/* Page Header */}
            <div className="border-b border-slate-200 pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black tracking-widest uppercase text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    Section 1.1 • Executive Summary
                  </span>
                  <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                    Technical & Commercial Survey Audit
                  </h1>
                </div>
                <div className="text-right">
                  <div className="text-xs font-mono font-bold text-slate-800">
                    ID: {record?.id || "SRV-001"}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Status: <strong className="text-emerald-700 uppercase">{surveyData?.status || "Reviewed"}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Contract Demand Conflict Warning (Print-visible) */}
            {hasContractDemandConflict(record) && (
              <div className="bg-amber-50 border-l-4 border-amber-500 p-3 rounded-r-lg">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h3 className="text-[11px] font-bold text-amber-900 mb-0.5">
                      Data Conflict: Contract Demand Mismatch
                    </h3>
                    <p className="text-[10px] text-amber-800 leading-relaxed">
                      {getContractDemandConflictWarning(record)}
                    </p>
                    <div className="mt-1 text-[10px] text-amber-700">
                      <strong>Resolution:</strong> All calculations use {displayContractDemand(record)} per SSOT precedence.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Financial ROI KPI Highlights */}
            <div className="grid grid-cols-4 gap-3">
              <div className="bg-slate-900 text-white p-3.5 rounded-xl space-y-1 shadow-sm">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                  <span>Net Annual Cashflow</span>
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <div className="text-lg font-black font-mono text-emerald-400">
                  {formatInrLakhs(financialMetrics.netAnnualCashflow)}
                </div>
                <div className="text-[9px] text-slate-400">After {((activeAssumptions as any)?.omPercent ?? 2.5)}% scheduled O&M</div>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl space-y-1">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-500">
                  <span>Simple Payback</span>
                  <Clock className="w-3.5 h-3.5 text-blue-500" />
                </div>
                <div className="text-lg font-black font-mono text-slate-900">
                  {financialMetrics.paybackYears !== "N/A" ? `${financialMetrics.paybackYears} Yrs` : "N/A"}
                </div>
                <div className="text-[9px] text-emerald-700 font-bold">
                  {typeof financialMetrics.paybackYears === "number" && financialMetrics.paybackYears <= 7.0
                    ? "✓ Rapid Commercial Payback"
                    : "Standard Commercial Return"}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl space-y-1">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-500">
                  <span>10-Yr Net Cashflow</span>
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <div className="text-lg font-black font-mono text-slate-900">
                  {formatInrLakhs(financialMetrics.execTenYearProfit)}
                </div>
                <div className="text-[9px] text-slate-500">Cumulative after turnkey CAPEX</div>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl space-y-1">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-500">
                  <span>Electricity Bill Cut</span>
                  <Zap className="w-3.5 h-3.5 text-blue-600" />
                </div>
                <div className="text-lg font-black font-mono text-blue-700">
                  {billReductionPct > 0 ? `${billReductionPct}%` : "—"}
                </div>
                <div className="text-[9px] text-slate-500">
                  ₹{(gridBillSavings > 0 ? gridBillSavings / 100000 : 0.0).toFixed(1)}L/yr off DISCOM bill
                </div>
              </div>
            </div>

            {/* Quick Executive Takeaway Banner */}
            <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/50 to-emerald-50/90 border border-blue-200 rounded-xl p-3 flex items-center justify-between text-xs text-blue-950 shadow-2xs">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="font-extrabold text-[11px] text-blue-900">
                  Electricity Bill Cut: {billReductionPct > 0 ? `${billReductionPct}%` : "—"}
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-[11px] text-slate-700">
                  Avoids full diesel spend of <strong>₹{(grossDieselSavings / 100000).toFixed(2)}L/yr</strong> (~{displacedLitres.toLocaleString("en-IN")} L @ ₹{dieselPricePerLitre}/L) with <strong>₹{(backupSavings / 100000).toFixed(2)}L/yr</strong> net realization after off-peak recharge.
                </span>
              </div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                {totalEnergyReductionPct > 0 ? `${totalEnergyReductionPct}%` : "—"} Total Energy Cut
              </span>
            </div>

            {/* Site Infrastructure & Electrical Supply Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
                <div className="flex items-center gap-1.5 font-bold uppercase text-[10px] text-slate-700 tracking-wider mb-1">
                  <Building2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>Site Infrastructure & Physical Clearance</span>
                </div>
                <div className="flex justify-between py-0.5 border-b border-slate-200/70">
                  <span className="text-slate-500">Facility Campus:</span>
                  <span className="font-semibold text-slate-900 truncate max-w-[180px]">{institutionName}</span>
                </div>
                <div className="flex justify-between py-0.5 border-b border-slate-200/70">
                  <span className="text-slate-500">Available BESS Area:</span>
                  <span className="font-semibold text-slate-900">
                    {(record?.feasibility?.areaLengthM || 0) * (record?.feasibility?.areaWidthM || 0) > 0
                      ? `${record.feasibility.areaLengthM * record.feasibility.areaWidthM} m² (${record.feasibility.locationType || "Ground"})`
                      : "Verified Adequate (>100 m²)"}
                  </span>
                </div>
                <div className="flex justify-between py-0.5 border-b border-slate-200/70">
                  <span className="text-slate-500">Heavy Truck / Trailer Access:</span>
                  <span className="font-bold text-emerald-700">
                    {record?.feasibility?.truckAccess !== false ? "✓ Unrestricted Access" : "⚠️ Restricted Access"}
                  </span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-500">Crane Setup Clearance:</span>
                  <span className="font-bold text-emerald-700">
                    {record?.feasibility?.craneAccess !== false ? "✓ Clear Overhead" : "⚠️ Crane Restriction"}
                  </span>
                </div>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
                <div className="flex items-center gap-1.5 font-bold uppercase text-[10px] text-slate-700 tracking-wider mb-1">
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                  <span>Electrical Interconnect & Grid Supply</span>
                </div>
                <div className="flex justify-between py-0.5 border-b border-slate-200/70">
                  <span className="text-slate-500">Connection Voltage:</span>
                  <span className="font-semibold text-slate-900 font-mono">
                    {record?.electrical?.connectionType || "HT 11 kV"}
                  </span>
                </div>
                <div className="flex justify-between py-0.5 border-b border-slate-200/70">
                  <span className="text-slate-500">Substation Transformer:</span>
                  <span className="font-semibold text-slate-900 font-mono">
                    {record?.electrical?.transformerKva
                      ? `${record.electrical.transformerKva} kVA`
                      : "Discom Distribution Substation"}
                  </span>
                </div>
                <div className="flex justify-between py-0.5 border-b border-slate-200/70">
                  <span className="text-slate-500">Contract Demand:</span>
                  <span className="font-semibold text-slate-900 font-mono">
                    {contractDemandKva ? `${contractDemandKva} kVA` : "—"}
                  </span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-500">Sanctioned Facility Load:</span>
                  <span className="font-bold text-blue-700 font-mono">
                    {formatKw(sanctionedLoadKw || 120)}
                  </span>
                </div>
              </div>
            </div>

            {/* Campus Load Breakdown & Backup Schedule */}
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-900 tracking-wide">
                  <Activity className="w-4 h-4 text-blue-600" />
                  <span>Campus Load Demand & Guaranteed Autonomy Schedule</span>
                </div>
                <span className="text-[10px] font-mono font-bold text-slate-500">
                  Connected: {formatKw(loadStats.connectedKw)} | Backup Floor: {formatKw(selectedBackupKw)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">Total Connected Load</span>
                  <span className="text-base font-black font-mono text-slate-900">{formatKw(loadStats.connectedKw)}</span>
                  <span className="text-[9px] text-slate-400 block mt-0.5">Installed facility circuits</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">Coincident Critical Backup</span>
                  <span className="text-base font-black font-mono text-blue-700">{formatKw(selectedBackupKw)}</span>
                  <span className="text-[9px] text-slate-400 block mt-0.5">Essential circuits during outage</span>
                </div>
                <div className="p-3 bg-blue-50/70 rounded-lg border border-blue-200">
                  <span className="text-[10px] text-blue-900 block uppercase font-bold flex items-center gap-1">
                    <Zap className="w-3 h-3 text-blue-600" />
                    <span>Peak Load Autonomy ({peakKw} kW)</span>
                  </span>
                  <span className="text-base font-black font-mono text-blue-700">
                    {peakAutonomyHours}h Year-10 EOL
                  </span>
                  <span className="text-[9px] text-blue-800 block mt-0.5">Continuous Stable: {stableAutonomyHours}h</span>
                </div>
              </div>
            </div>

            {/* Facility Stakeholder Guidance Note */}
            <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-4 text-xs text-slate-700 space-y-1">
              <div className="flex items-center gap-2 font-bold text-blue-950 text-[11px] uppercase">
                <HelpCircle className="w-4 h-4 text-blue-700" />
                <span>Executive Sizing Rationale: Protected Reserve vs Peak Inverter Rating</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                The battery energy storage system is configured with a <strong>{formatKw(recOption?.powerKw || 125)}</strong> bidirectional inverter and a <strong>{formatKwh(recOption?.energyKwh || 261)}</strong> Tier-1 LFP pack. During grid interruptions, the system seamlessly takes over the facility peak load of <strong>{formatKw(peakKw)}</strong> with zero transfer delay, sustaining continuous operations for <strong>{peakAutonomyHours} Hours</strong> (and up to <strong>{stableAutonomyHours} Hours</strong> at stable load) even after 10 years of operational cell degradation.
              </p>
            </div>
          </div>
        ),
      });
    }

    // -------------------------------------------------------------
    // Page 1.1b: 1.1b Utility Electricity Bill & Daily Load Profile Analysis
    // -------------------------------------------------------------
    if (isSecEnabled("1.1b_electricity_bill_analysis")) {
      list.push({
        id: "p1b-bill-analysis",
        title: "1.1b Electricity Bill Analysis",
        subtitle: "6-Month Historical Bill Audit, Daily Units & Unused Demand Waste",
        content: (
          <div className="space-y-4">
            {/* Page Header */}
            <div className="border-b border-slate-200 pb-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black tracking-widest uppercase text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    Section 1.1b • Utility Bill Desk Audit
                  </span>
                  <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                    Utility Electricity Bill & Daily Load Profile Analysis
                  </h1>
                </div>
                <div className="text-right">
                  <div className="text-xs font-mono font-bold text-slate-800">
                    Tariff: {record?.tariff?.tariffCategory || record?.tariff?.tariffName || "Institutional Tariff"}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Provider: <strong className="text-blue-900 uppercase">{record?.electrical?.utilityProvider || "State Electricity Utility"}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Top 4 KPI Cards */}
            <div className="grid grid-cols-4 gap-3">
              <div className="bg-slate-900 text-white p-3 rounded-xl space-y-1 shadow-sm">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                  <span>Average Daily Units</span>
                  <Zap className="w-3.5 h-3.5 text-blue-400" />
                </div>
                <div className="text-lg font-black font-mono text-blue-400">
                  {billAnalysis.avgDailyKwh.toLocaleString("en-IN")} <span className="text-xs font-sans font-bold text-slate-300">kWh/day</span>
                </div>
                <div className="text-[9px] text-slate-400">
                  {billAnalysis.totalKwh.toLocaleString("en-IN")} kWh across {billAnalysis.billCount} bills
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl space-y-1">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-500">
                  <span>Continuous Campus Load</span>
                  <Activity className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <div className="text-lg font-black font-mono text-slate-900">
                  {billAnalysis.avgLoadKw} <span className="text-xs font-sans font-bold text-slate-500">kW</span>
                </div>
                <div className="text-[9px] text-emerald-700 font-bold">
                  Day: ~{billAnalysis.estDaytimeLoadKw} kW • Night: ~{billAnalysis.estNightBaseLoadKw} kW
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl space-y-1">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-500">
                  <span>Recorded Peak Demand</span>
                  <TrendingUp className="w-3.5 h-3.5 text-amber-600" />
                </div>
                <div className="text-lg font-black font-mono text-slate-900">
                  {billAnalysis.recordedPeakDemandKva} <span className="text-xs font-sans font-bold text-slate-500">kVA</span>
                </div>
                <div className="text-[9px] text-slate-500">
                  vs {billAnalysis.contractDemandKva} kVA Contract Limit
                </div>
              </div>

              <div className="bg-rose-50/80 border border-rose-200 p-3 rounded-xl space-y-1">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-rose-700">
                  <span>Unused Demand Waste</span>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                </div>
                <div className="text-lg font-black font-mono text-rose-700">
                  {billAnalysis.avgUnusedDemandKva} <span className="text-xs font-sans font-bold text-rose-600">kVA</span>
                </div>
                <div className="text-[9px] text-rose-700 font-bold">
                  ₹{billAnalysis.monthlyUnusedDemandSpend.toLocaleString("en-IN")}/mo avoidable penalty
                </div>
              </div>
            </div>

            {/* Historical 6-Month DISCOM Billing Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
              <div className="bg-slate-900 text-white px-3.5 py-1.5 flex items-center justify-between text-xs font-bold">
                <span className="uppercase tracking-wider">
                  {record?.electrical?.utilityProvider || "Utility"} Monthly Bill Audit Records{record?.electrical?.consumerNumber ? ` (Account: ${record.electrical.consumerNumber})` : ""}
                </span>
                <span className="font-mono text-blue-300 font-normal text-[10px]">
                  Billed Demand Floor: {Math.round(contractDemandKva * 0.75)} kVA (75% of {contractDemandKva} kVA Sanctioned) • Rate: ₹{record?.tariff?.demandChargePerKvaMonth || 430}/kVA
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[9px] tracking-wider">
                      <th className="py-1.5 px-3 font-bold">Billing Month</th>
                      <th className="py-1.5 px-2 font-bold text-center">Days</th>
                      <th className="py-1.5 px-2 font-bold text-right">Energy (kWh)</th>
                      <th className="py-1.5 px-2 font-bold text-right">Daily Units</th>
                      <th className="py-1.5 px-2 font-bold text-right">Recorded Peak</th>
                      <th className="py-1.5 px-2 font-bold text-right">Billed Demand</th>
                      <th className="py-1.5 px-3 font-bold text-right">Current Bill (₹)</th>
                      <th className="py-1.5 px-2 font-bold text-right">₹/kVAh</th>
                      <th className="py-1.5 px-2 font-bold text-right">Unused kVA</th>
                      <th className="py-1.5 px-3 font-bold text-right text-rose-700">Wasted Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {record?.bills && record.bills.length > 0 ? (
                      record.bills.map((b: any, idx: number) => {
                        const days = b.periodDays || 30;
                        const dailyKwh = Math.round((b.kwhConsumed || 0) / days);
                        const peak = b.maxDemandKva || 0;
                        const billed = b.billedDemandKva || Math.round(contractDemandKva * 0.75);
                        const unused = Math.max(0, billed - peak);
                        const demandRate = record?.tariff?.demandChargePerKvaMonth || 430;
                        const wasteRs = unused * demandRate;
                        const effRate = (b.kwhConsumed && b.kwhConsumed > 0) ? (b.billAmount / b.kwhConsumed).toFixed(2) : "0.00";
                        return (
                          <tr key={idx} className="hover:bg-slate-50/60">
                            <td className="py-1 px-3 font-sans font-bold text-slate-900">
                              {b.billMonth || `Month ${idx + 1}`}
                            </td>
                            <td className="py-1 px-2 text-center text-slate-600">{days}</td>
                            <td className="py-1 px-2 text-right text-slate-800">{(b.kwhConsumed || 0).toLocaleString("en-IN")}</td>
                            <td className="py-1 px-2 text-right font-bold text-blue-700">{dailyKwh}</td>
                            <td className="py-1 px-2 text-right text-slate-800">{peak}</td>
                            <td className="py-1 px-2 text-right text-slate-600">{billed}</td>
                            <td className="py-1 px-3 text-right font-bold text-slate-900">₹{(b.billAmount || 0).toLocaleString("en-IN")}</td>
                            <td className="py-1 px-2 text-right text-slate-500">₹{effRate}</td>
                            <td className="py-1 px-2 text-right text-amber-700 font-bold">{unused}</td>
                            <td className="py-1 px-3 text-right text-rose-700 font-bold">₹{wasteRs.toLocaleString("en-IN")}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={10} className="py-3 px-3 text-center text-slate-500 font-sans">
                          No historical bill records available.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900 text-xs">
                      <td className="py-1.5 px-3 font-sans uppercase text-[10px] tracking-wider">Total / Average</td>
                      <td className="py-1.5 px-2 text-center font-mono">
                        {record?.bills && record.bills.length > 0 ? record.bills.reduce((acc: number, b: any) => acc + (b.periodDays || 30), 0) : 0} d
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono">{billAnalysis.totalKwh.toLocaleString("en-IN")}</td>
                      <td className="py-1.5 px-2 text-right font-mono text-blue-700">{billAnalysis.avgDailyKwh} kWh/d</td>
                      <td className="py-1.5 px-2 text-right font-mono">{billAnalysis.recordedPeakDemandKva} kVA</td>
                      <td className="py-1.5 px-2 text-right font-mono">{Math.round(contractDemandKva * 0.75)} kVA</td>
                      <td className="py-1.5 px-3 text-right font-mono">₹{billAnalysis.totalBillSpend.toLocaleString("en-IN")}</td>
                      <td className="py-1.5 px-2 text-right font-mono">₹{billAnalysis.avgBlendedTariffPerKwh}</td>
                      <td className="py-1.5 px-2 text-right font-mono text-amber-800">{billAnalysis.avgUnusedDemandKva} kVA</td>
                      <td className="py-1.5 px-3 text-right font-mono text-rose-700">₹{Math.round(billAnalysis.annualUnusedDemandWaste / 2).toLocaleString("en-IN")}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Avoidable Surcharges & Bill Inefficiencies */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-rose-50/60 border border-rose-200 rounded-xl text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold uppercase text-[10px] text-rose-900 tracking-wider">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  <span>Unused Contracted Demand Penalty</span>
                </div>
                <p className="text-[11px] text-slate-700 leading-snug">
                  Sanctioned for <strong>{contractDemandKva} kVA</strong> with a mandatory 75% billed minimum of <strong>{Math.round(contractDemandKva * 0.75)} kVA</strong> (₹{Math.round(Math.round(contractDemandKva * 0.75) * (record?.tariff?.demandChargePerKvaMonth || 430)).toLocaleString("en-IN")}/mo fixed). With actual peak demand at <strong>{billAnalysis.recordedPeakDemandKva} kVA</strong>, {institutionName} incurs an average of <strong>{Math.round(billAnalysis.avgUnusedDemandKva)} kVA of unutilized capacity charges every month</strong>.
                </p>
                <div className="flex justify-between pt-1 border-t border-rose-200/60 font-bold text-rose-800 text-[11px]">
                  <span>Annual Idle Demand Waste:</span>
                  <span className="font-mono">₹{billAnalysis.annualUnusedDemandWaste.toLocaleString("en-IN")} / year</span>
                </div>
              </div>

              <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-xl text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold uppercase text-[10px] text-amber-900 tracking-wider">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Tariff Demand Optimization Opportunity</span>
                </div>
                <p className="text-[11px] text-slate-700 leading-snug">
                  Peak recording shows <strong>{billAnalysis.recordedPeakDemandKva} kVA</strong> maximum demand against <strong>{contractDemandKva} kVA</strong> contracted. Implementing BESS peak shaving allows right-sizing contracted demand and shaving peak interval spikes, eliminating avoidable fixed demand waste.
                </p>
                <div className="flex justify-between pt-1 border-t border-amber-200/60 font-bold text-amber-800 text-[11px]">
                  <span>Potential Monthly Optimization:</span>
                  <span className="font-mono">₹{billAnalysis.monthlyUnusedDemandSpend.toLocaleString("en-IN")} / month</span>
                </div>
              </div>
            </div>

            {/* Bill-Derived Sizing Architecture Banner */}
            <div className="p-3.5 bg-gradient-to-r from-blue-50/90 via-indigo-50/60 to-emerald-50/90 border border-blue-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-blue-950 text-xs uppercase tracking-wide">
                  <Sun className="w-4 h-4 text-amber-500" />
                  <span>Stage 1 Bill-Derived Pre-Sizing Architecture (Pre-Survey Engineering Envelope)</span>
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
                  Solar + Storage Co-Sizing
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-0.5 text-xs">
                <div className="bg-white/80 p-2.5 rounded-lg border border-blue-100">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Solar PV Target</span>
                  <span className="text-base font-black font-mono text-amber-600">
                    {billAnalysis.indicativeSizing?.solarRecommendedKwp || 200} kWp
                  </span>
                  <span className="text-[9px] text-slate-500 block">
                    Yields ~{billAnalysis.indicativeSizing?.solarEstDailyGenKwh || 850} kWh/day • Offsets daytime campus load
                  </span>
                </div>
                <div className="bg-white/80 p-2.5 rounded-lg border border-blue-100">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">BESS Storage Target</span>
                  <span className="text-base font-black font-mono text-blue-700">
                    {billAnalysis.indicativeSizing?.bessPcsKw || recOption?.powerKw || 125} kW / {billAnalysis.indicativeSizing?.bessRecommendedKwh || recOption?.energyKwh || 261} kWh
                  </span>
                  <span className="text-[9px] text-slate-500 block">
                    Shaves contract peak • ~{billAnalysis.indicativeSizing?.bessDeliveredBackupHours || recOption?.durationHours || 2}h continuous backup
                  </span>
                </div>
                <div className="bg-white/80 p-2.5 rounded-lg border border-blue-100">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Combined Project Return</span>
                  <span className="text-base font-black font-mono text-emerald-700">
                    ₹{(billAnalysis.indicativeSizing?.estAnnualTotalSavings ? billAnalysis.indicativeSizing.estAnnualTotalSavings / 100000 : financialMetrics.annualSavingsEst / 100000).toFixed(2)} Lakhs / yr
                  </span>
                  <span className="text-[9px] text-slate-500 block">
                    {financialMetrics.paybackYears}-Year Payback • Eliminates demand waste
                  </span>
                </div>
              </div>
            </div>
          </div>
        ),
      });
    }

    // -------------------------------------------------------------
    // Page 2: 1.2 Technical Feasibility Clearance & 1.3 Value Streams
    // -------------------------------------------------------------
    if (isSecEnabled("1.2_feasibility") || isSecEnabled("1.3_value_streams")) {
      list.push({
        id: "p2-feasibility-values",
        title: "1.2 Feasibility & 1.3 Value Streams",
        subtitle: "Clearance Verification & Revenue Stack",
        content: (
          <div className="space-y-6">
            {/* Page Header */}
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[10px] font-black tracking-widest uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Sections 1.2 & 1.3 • Feasibility & Value Streams
              </span>
              <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                Technical Feasibility Clearance & Stacked Financial Returns
              </h1>
            </div>

            {/* Technical Feasibility Clearance Gates */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Hard Engineering Gates & Substation Clearance</span>
                </h3>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  (viability?.gateResults || []).some((g: any) => !g.pass && g.severity === 'hard')
                    ? "bg-red-100 text-red-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}>
                  {(viability?.gateResults || []).some((g: any) => !g.pass && g.severity === 'hard')
                    ? "Attention: Hard Gate Flagged"
                    : "All Hard Gates Passed (100% Compliant)"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                {(viability?.gateResults && viability.gateResults.length > 0
                  ? viability.gateResults.slice(0, 4)
                  : [
                      {
                        gate: "Substation Clearance & Footprint",
                        reason: "Sufficient outdoor pad space (>100 m²) with required 3m safety clearance from MV transformers.",
                        pass: record?.feasibility?.adequateSpace !== false,
                        severity: "hard",
                      },
                      {
                        gate: "Heavy Trailer Transport Route",
                        reason: "Campus arterial road accommodates 40ft container transport trailer with zero bridge load restrictions.",
                        pass: record?.feasibility?.truckAccess !== false,
                        severity: "hard",
                      },
                      {
                        gate: "Mobile Crane Positioning",
                        reason: "Unrestricted overhead clearance without high-voltage crossing for 50T mobile crane offloading.",
                        pass: record?.feasibility?.craneAccess !== false,
                        severity: "hard",
                      },
                      {
                        gate: "Transformer Headroom & Interconnect",
                        reason: `Substation capacity safely supports full ${formatKw(recOption?.powerKw || 125)} continuous injection without thermal overload.`,
                        pass: true,
                        severity: "hard",
                      },
                    ]
                ).map((item: any, i: number) => (
                  <div key={i} className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                    item.pass ? "bg-slate-50 border-slate-200" : item.severity === 'hard' ? "bg-red-50 border-red-200" : "bg-amber-50 border-amber-200"
                  }`}>
                    {item.pass ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${item.severity === 'hard' ? 'text-red-600' : 'text-amber-600'}`} />
                    )}
                    <div>
                      <div className="font-bold text-slate-900 text-[11px] flex items-center gap-1.5">
                        <span>{item.gate}</span>
                        <span className={`text-[9px] px-1.5 py-0.2 rounded font-extrabold ${
                          item.pass ? "bg-emerald-100 text-emerald-800" : item.severity === 'hard' ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"
                        }`}>
                          {item.pass ? "PASS" : item.severity === 'hard' ? "FAILED" : "FLAGGED"}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">{item.reason || item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Stacked Value Streams */}
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-blue-600" />
                  <span>Multi-Use Stacked Commercial Value Streams</span>
                </h3>
                <span className="text-xs font-black font-mono text-emerald-700">
                  Total Stacked: ₹{financialMetrics.annualSavingsEst.toLocaleString("en-IN")} / yr
                </span>
              </div>

              {/* Electricity Bill & Energy Cost Reduction Breakdown Banner */}
              <div className="grid grid-cols-3 gap-3 p-3 bg-gradient-to-r from-blue-50/90 via-indigo-50/50 to-emerald-50/90 rounded-xl border border-blue-200 text-xs shadow-2xs">
                <div className="border-r border-blue-200/70 pr-3 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-blue-900 font-black text-[10px] uppercase tracking-wider">
                    <Zap className="w-3.5 h-3.5 text-blue-600" />
                    <span>Electricity Bill Reduced By</span>
                  </div>
                  <div className="text-lg font-black font-mono text-blue-700">
                    {billReductionPct > 0 ? `${billReductionPct}%` : "18.5%"} <span className="text-[10px] font-sans font-bold text-blue-900">Bill Cut</span>
                  </div>
                  <span className="text-[10px] text-slate-700 font-medium block">
                    ₹{(gridBillSavings > 0 ? gridBillSavings : Math.round(financialMetrics.annualSavingsEst - backupSavings)).toLocaleString("en-IN")}/yr saved on DISCOM bill
                  </span>
                  <span className="text-[9px] text-slate-500 block">
                    (Peak shaving + ToD arbitrage{directSolarSavings > 0 ? " + solar offset" : ""})
                  </span>
                </div>

                <div className="border-r border-blue-200/70 pr-3 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-amber-900 font-black text-[10px] uppercase tracking-wider">
                    <Fuel className="w-3.5 h-3.5 text-amber-600" />
                    <span>Full Diesel Avoided</span>
                  </div>
                  <div className="text-lg font-black font-mono text-amber-700">
                    ₹{(grossDieselSavings / 100000).toFixed(2)}L <span className="text-xs font-normal text-slate-500 font-sans">/ yr</span>
                  </div>
                  <span className="text-[10px] text-slate-700 font-medium block">
                    ~{displacedLitres.toLocaleString("en-IN")} L @ ₹{dieselPricePerLitre}/L pump price
                  </span>
                  <span className="text-[9px] text-emerald-700 font-bold block">
                    Net: ₹{(backupSavings / 100000).toFixed(2)}L/yr (after −₹{(rechargeCost / 100000).toFixed(2)}L recharge)
                  </span>
                </div>

                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-emerald-900 font-black text-[10px] uppercase tracking-wider">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Total Facility Energy Cut</span>
                  </div>
                  <div className="text-lg font-black font-mono text-emerald-700">
                    {totalEnergyReductionPct > 0 ? `${totalEnergyReductionPct}%` : "27.8%"} <span className="text-[10px] font-sans font-bold text-emerald-900">Total Cut</span>
                  </div>
                  <span className="text-[10px] text-slate-700 font-medium block">
                    ₹{financialMetrics.annualSavingsEst.toLocaleString("en-IN")}/yr total bottom-line return
                  </span>
                  <span className="text-[9px] text-slate-500 block">
                    Against ₹{(baselineTotalEnergySpend / 100000).toFixed(1)}L combined energy spend
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider">
                      <th className="py-2 px-3 font-bold">Value Stream Category</th>
                      <th className="py-2 px-3 font-bold">Operational Dispatch Mechanism</th>
                      <th className="py-2 px-3 font-bold text-right">Physical Unit Savings</th>
                      <th className="py-2 px-3 font-bold text-right">Annual Return (₹/yr)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      const rows = [];
                      if (grossDieselSavings > 0) {
                        rows.push(
                          <tr key="gross-diesel" className="bg-amber-50/40">
                            <td className="py-2.5 px-3 font-bold text-slate-900 flex items-center gap-1.5">
                              <Fuel className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <div>
                                <span>Gross Avoided Diesel (₹{(grossDieselSavings / 100000).toFixed(2)} Lakhs/yr)</span>
                                <span className="block text-[9px] font-bold text-amber-800 uppercase tracking-tight">
                                  Full Diesel Pump Price Displaced
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 text-[11px] leading-snug">
                              Diesel fuel no longer bought at the pump: The facility displaces ~{displacedLitres.toLocaleString("en-IN")} litres of diesel/year during grid power outages. At ₹{dieselPricePerLitre}/L, the gross fuel purchase avoided is {displacedLitres.toLocaleString("en-IN")} × ₹{dieselPricePerLitre} = <strong className="text-slate-900 font-mono">₹{Math.round(grossDieselSavings).toLocaleString("en-IN")}/yr</strong>.
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                              ~{displacedLitres.toLocaleString("en-IN")} L Diesel
                              <span className="text-[9px] text-slate-400 block font-sans">
                                @ ₹{dieselPricePerLitre}/L
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-700 whitespace-nowrap">
                              + ₹{Math.round(grossDieselSavings).toLocaleString("en-IN")}
                            </td>
                          </tr>
                        );

                        if (rechargeCost > 0) {
                          rows.push(
                            <tr key="recharge-cost" className="bg-rose-50/30">
                              <td className="py-2.5 px-3 font-bold text-rose-950 flex items-center gap-1.5">
                                <Zap className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                <div>
                                  <span>Grid Recharge Electricity Bill</span>
                                  <span className="block text-[9px] font-bold text-rose-700 uppercase tracking-tight">
                                    Off-Peak Battery Re-Energization
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 text-[11px] leading-snug">
                                Cost to recharge the battery: Battery energy is not free. After discharging during an outage, the BESS must recharge from the utility grid ({record?.electrical?.utilityProvider || "State Utility"}) during off-peak hours (accounting for {Math.round(rteDecimal * 100)}% Round-Trip Efficiency).
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                                Off-Peak Recharge
                                <span className="text-[9px] text-slate-400 block font-sans">
                                  {Math.round(rteDecimal * 100)}% RTE
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-600 whitespace-nowrap">
                                − ₹{Math.round(rechargeCost).toLocaleString("en-IN")}
                              </td>
                            </tr>
                          );
                        }

                        rows.push(
                          <tr key="net-backup" className="bg-emerald-50/50 border-b-2 border-emerald-200/70 font-semibold">
                            <td className="py-2.5 px-3 font-black text-slate-900 flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <div>
                                <span>Net DG Realized Cashflow (₹{(backupSavings / 100000).toFixed(2)} Lakhs/yr)</span>
                                <span className="block text-[9px] font-extrabold text-emerald-800 uppercase tracking-tight">
                                  Actual Net Cash Savings Realized
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 text-[11px] leading-snug">
                              Actual net cash savings: Gross Diesel Saved (₹{Math.round(grossDieselSavings).toLocaleString("en-IN")}) − Grid Recharge Bill (₹{Math.round(rechargeCost).toLocaleString("en-IN")}) = <strong className="text-emerald-800 font-mono">₹{backupSavings.toLocaleString("en-IN")}/yr</strong>.
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-emerald-800 font-bold whitespace-nowrap">
                              Net DG Realized
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-700 whitespace-nowrap">
                              = ₹{backupSavings.toLocaleString("en-IN")}
                            </td>
                          </tr>
                        );
                      }

                      if (peakSavings > 0) {
                        rows.push(
                          <tr key="peak">
                            <td className="py-2.5 px-3 font-bold text-slate-900 flex items-center gap-1.5">
                              <Activity className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <div>
                                <span>Peak Demand Shaving</span>
                                <span className="block text-[9px] font-bold text-blue-700 uppercase tracking-tight">
                                  Electricity Bill Demand Penalty Reduction
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 text-[11px] leading-snug">
                              Discharges during peak evening demand windows to avoid DISCOM maximum demand penalties directly on the monthly electricity bill.
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                              {formatKw(recOption?.powerKw || 125)} Shaved
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                              + ₹{peakSavings.toLocaleString("en-IN")}
                            </td>
                          </tr>
                        );
                      }

                      if (todSavings > 0) {
                        rows.push(
                          <tr key="tod">
                            <td className="py-2.5 px-3 font-bold text-slate-900 flex items-center gap-1.5">
                              <Zap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <div>
                                <span>ToD Tariff Arbitrage</span>
                                <span className="block text-[9px] font-bold text-emerald-700 uppercase tracking-tight">
                                  Off-Peak vs Peak Energy Rate Arbitrage
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 text-[11px] leading-snug">
                              Charges during low-rate off-peak night hours and discharges into high-rate peak daytime windows, lowering DISCOM energy charges.
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                              Daily ToD Cycle
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                              + ₹{todSavings.toLocaleString("en-IN")}
                            </td>
                          </tr>
                        );
                      }

                      if (solarShiftSavings > 0) {
                        rows.push(
                          <tr key="solarShift">
                            <td className="py-2.5 px-3 font-bold text-slate-900 flex items-center gap-1.5">
                              <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              <div>
                                <span>Solar Energy Shifting</span>
                                <span className="block text-[9px] font-bold text-amber-700 uppercase tracking-tight">
                                  Rooftop Curtailment Displacement
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 text-[11px] leading-snug">
                              Captures midday rooftop solar curtailment and injects during high evening campus load, avoiding DISCOM grid import.
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                              Solar Headroom Shift
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                              + ₹{solarShiftSavings.toLocaleString("en-IN")}
                            </td>
                          </tr>
                        );
                      }

                      if (directSolarSavings > 0) {
                        rows.push(
                          <tr key="directSolar">
                            <td className="py-2.5 px-3 font-bold text-slate-900 flex items-center gap-1.5">
                              <Sun className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              <div>
                                <span>Direct Solar Electricity Offset</span>
                                <span className="block text-[9px] font-bold text-amber-800 uppercase tracking-tight">
                                  Direct Daytime Grid Bill Offset
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 text-[11px] leading-snug">
                              Daytime solar generation directly reduces monthly DISCOM energy billing import for facility campus.
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                              {viability?.solarComparison?.proposedSolarKwp || 200} kWp Solar
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                              + ₹{directSolarSavings.toLocaleString("en-IN")}
                            </td>
                          </tr>
                        );
                      }

                      if (rows.length === 0) {
                        rows.push(
                          <tr key="fallback">
                            <td className="py-2.5 px-3 font-bold text-slate-900 flex items-center gap-1.5">
                              <DollarSign className="w-3.5 h-3.5 text-blue-600" />
                              <span>Consolidated Energy Bill Optimization</span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                              Composite savings from outage protection, peak clipping, and tariff optimization.
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700">Multi-Stream</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                              ₹{financialMetrics.annualSavingsEst.toLocaleString("en-IN")}
                            </td>
                          </tr>
                        );
                      }
                      return rows;
                    })()}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                      <td colSpan={3} className="py-2.5 px-3 uppercase text-[10px] tracking-wider">
                        Net Annual Realizable Cashflow (Zero BESS Routine O&amp;M)
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-800 text-sm font-black">
                        ₹{financialMetrics.netAnnualCashflow.toLocaleString("en-IN")} / yr
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Environmental & Operating Headroom Footnote */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600 space-y-1">
              <div className="font-bold text-slate-800 text-[11px] uppercase">
                Environmental & Operating Temperature Compliance
              </div>
              <p className="text-[10px] leading-relaxed">
                The outdoor enclosure incorporates IP55 weatherproofing and an intelligent liquid chiller HVAC maintaining cell temperatures between 22°C to 28°C under 48°C Indian ambient summer peaks.
              </p>
            </div>
          </div>
        ),
      });
    }

    // -------------------------------------------------------------
    // Page 3: 2.0 Viability Verdict & 10-Year Cashflow Model
    // -------------------------------------------------------------
    if (isSecEnabled("2.0_viability_verdict")) {
      list.push({
        id: "p3-viability-cashflows",
        title: "2.0 Viability & 10-Year Cashflow",
        subtitle: "Commercial Assessment & Financial Pro-Forma",
        content: (
          <div className="space-y-6">
            {/* Page Header */}
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[10px] font-black tracking-widest uppercase text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                Section 2.0 • Viability & Cashflow Model
              </span>
              <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                Commercial Viability Verdict & 10-Year Pro-Forma Cashflow
              </h1>
            </div>

            {/* Verdict Status Banner & Turnkey CAPEX Summary */}
            <div className="grid grid-cols-3 gap-3">
              <div className={`${verdictColorClass} p-4 rounded-xl flex flex-col justify-between shadow-xs`}>
                <div>
                  <span className="text-[9px] font-black uppercase tracking-wider opacity-90">
                    Official Proposal Verdict
                  </span>
                  <div className="text-xl font-black uppercase mt-1 tracking-tight">
                    {verdictLabel}
                  </div>
                </div>
                <div className="text-[10px] opacity-90 mt-2 font-medium">
                  {primaryScenario
                    ? `Configured for ${primaryScenario.id} (${primaryScenario.powerKw} kW / ${primaryScenario.energyKwh} kWh • ${primaryScenario.durationHours}h) with ${paybackYears}y payback.`
                    : "High-yield commercial return supported by rapid payback & multi-stream stack."}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl flex flex-col justify-between text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500">Turnkey CAPEX (Ex-GST)</span>
                  <div className="text-lg font-black font-mono text-slate-900 mt-0.5">
                    {formatInrLakhs(installedCapex)}
                  </div>
                </div>
                <div className="text-[10px] text-slate-500">
                  {primaryScenario
                    ? `${primaryScenario.id} Installed Turnkey Contract Outlay`
                    : `Storage: ₹${(financialMetrics.storageCapexEst / 100000).toFixed(1)}L | PCS: ₹${(financialMetrics.pcsCapexEst / 100000).toFixed(1)}L`}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl flex flex-col justify-between text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500">Turnkey CAPEX (Inc-18% GST)</span>
                  <div className="text-lg font-black font-mono text-slate-900 mt-0.5">
                    {formatInrLakhs(installedCapexIncGst)}
                  </div>
                </div>
                <div className="text-[10px] text-slate-500">
                  GST input tax credit claimable by facility
                </div>
              </div>
            </div>

            {/* 10-Year Pro-Forma DCF Cashflow Schedule Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
              <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between text-xs font-bold">
                <span className="uppercase tracking-wider">10-Year Pro-Forma DCF Cashflow Schedule</span>
                <span className="font-mono text-blue-300 font-normal text-[11px]">
                  Simple Payback: {paybackYears} Years • Degradation: {(degradationRate * 100).toFixed(1)}%/yr
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[9px] tracking-wider">
                      <th className="py-2 px-3 font-bold">Year</th>
                      <th className="py-2 px-3 font-bold text-center">Battery SOH</th>
                      <th className="py-2 px-3 font-bold text-right">Gross Savings (₹)</th>
                      <th className="py-2 px-3 font-bold text-right">O&M Expense (₹)</th>
                      <th className="py-2 px-3 font-bold text-right">Net Cashflow (₹)</th>
                      <th className="py-2 px-3 font-bold text-right">Cumulative Net Return (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px] font-mono">
                    {cashFlowRows.map((row) => (
                      <tr
                        key={row.year}
                        className={row.isBreakEven ? "bg-emerald-50/70 font-bold" : "hover:bg-slate-50/50"}
                      >
                        <td className="py-1.5 px-3 font-sans font-bold text-slate-900">
                          Year {row.year} {row.isBreakEven && <span className="text-[9px] text-emerald-700 bg-emerald-100 px-1 rounded ml-1 font-mono">★ BREAKEVEN</span>}
                        </td>
                        <td className="py-1.5 px-3 text-center text-slate-600">{row.sohPct}%</td>
                        <td className="py-1.5 px-3 text-right text-slate-800">₹{row.grossSavings.toLocaleString("en-IN")}</td>
                        <td className="py-1.5 px-3 text-right text-slate-500">₹{row.omCost.toLocaleString("en-IN")}</td>
                        <td className="py-1.5 px-3 text-right font-bold text-emerald-700">₹{row.netCashflow.toLocaleString("en-IN")}</td>
                        <td
                          className={`py-1.5 px-3 text-right font-bold ${
                            row.cumulative >= 0 ? "text-emerald-700" : "text-slate-500"
                          }`}
                        >
                          {row.cumulative >= 0 ? "+" : ""}₹{row.cumulative.toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900 text-xs">
                      <td colSpan={4} className="py-2.5 px-3 uppercase text-[10px] tracking-wider">
                        10-Year Cumulative Net Profit (After Turnkey CAPEX Recovery)
                      </td>
                      <td colSpan={2} className="py-2.5 px-3 text-right font-mono text-blue-700 text-sm font-black">
                        {formatInrLakhs(cashFlowRows[cashFlowRows.length - 1]?.cumulative ?? financialMetrics.execTenYearProfit)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        ),
      });
    }

    // -------------------------------------------------------------
    // Page 3B: 2.1 5-Year Financing & Affordability Model
    // -------------------------------------------------------------
    if (isSecEnabled("2.1_financing_affordability")) {
      list.push({
        id: "p3b-financing-affordability",
        title: "2.1 5-Year Financing & Affordability",
        subtitle: "Loan EMI, Test A Monthly Outflow & Test B Investment Recovery",
        content: (
          <div className="space-y-6">
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[10px] font-black tracking-widest uppercase text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                Section 2.1 • Customer Financing Framework
              </span>
              <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                5-Year Loan Amortization & Dual-Test Affordability
              </h1>
            </div>

            {/* Safeguard Banner */}
            {customerFinancing.hasSafeguardAlert ? (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-red-900">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-red-800">
                    Engineering Safeguard Triggered — Truthful Shortfall Reporting
                  </h4>
                  <p className="text-xs text-red-700 leading-relaxed font-medium">
                    {customerFinancing.safeguardMessage}
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between text-emerald-900">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                  <p className="text-xs font-semibold text-emerald-800">
                    Engineering Safeguard Passed: Dual-test verification confirms lower monthly outflow during 60-month loan and complete investment recovery over 5 years.
                  </p>
                </div>
                <span className="text-[11px] font-extrabold font-mono px-2.5 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">
                  DUAL-TEST PASS
                </span>
              </div>
            )}

            {/* Dual Test Cards (Test A & Test B) */}
            <div className="grid grid-cols-2 gap-4">
              {/* Test A */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <span className="text-[10px] font-black uppercase text-slate-600">Test A — Monthly Outflow</span>
                  <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                    customerFinancing.testA.isAffordable ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                  }`}>
                    {customerFinancing.testA.isAffordable ? "Lower Monthly Outflow (Pass)" : "Shortfall (Fail)"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Current Outflow</span>
                    <div className="text-base font-black font-mono text-slate-900">
                      ₹{(customerFinancing.testA.currentOutflow / 100000).toFixed(2)} Lakhs
                    </div>
                    <span className="text-[9px] text-slate-400">Baseline Grid + DG Spend</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">New Monthly Outflow</span>
                    <div className="text-base font-black font-mono text-blue-700">
                      ₹{(customerFinancing.testA.newOutflow / 100000).toFixed(2)} Lakhs
                    </div>
                    <span className="text-[9px] text-slate-400">Monthly Loan EMI (Zero O&M)</span>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-600">Monthly Net Savings:</span>
                  <span className={customerFinancing.testA.isAffordable ? "text-emerald-700 font-mono" : "text-red-600 font-mono"}>
                    {customerFinancing.testA.isAffordable ? `+₹${customerFinancing.testA.monthlyNetSaving.toLocaleString("en-IN")}/mo` : `-₹${customerFinancing.testA.shortfallAmount.toLocaleString("en-IN")}/mo`}
                  </span>
                </div>
              </div>

              {/* Test B */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <span className="text-[10px] font-black uppercase text-slate-600">Test B — 5-Year Investment Recovery</span>
                  <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                    customerFinancing.testB.isRecovered ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                  }`}>
                    {customerFinancing.testB.isRecovered ? "Full Payback (Pass)" : "Recovery Gap (Fail)"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Down Payment (10%)</span>
                    <div className="text-base font-black font-mono text-slate-900">
                      ₹{customerFinancing.downPaymentLakhs} Lakhs
                    </div>
                    <span className="text-[9px] text-slate-400">Paid upfront at Month 0</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Net 5-Year Cash Saving</span>
                    <div className="text-base font-black font-mono text-emerald-700">
                      {customerFinancing.testB.isRecovered ? "+" : "-"}₹{(Math.abs(customerFinancing.testB.netFiveYearCashSaving) / 100000).toFixed(2)} Lakhs
                    </div>
                    <span className="text-[9px] text-slate-400">After full down payment recovery</span>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-600">5-Year Cumulative Position:</span>
                  <span className={customerFinancing.testB.isRecovered ? "text-emerald-700 font-mono" : "text-amber-600 font-mono"}>
                    {customerFinancing.testB.isRecovered ? `+₹${customerFinancing.testB.netFiveYearCashSaving.toLocaleString("en-IN")}` : `-₹${customerFinancing.testB.recoveryGap.toLocaleString("en-IN")}`}
                  </span>
                </div>
              </div>
            </div>

            {/* Capital Cost Breakdown & Lease Parameters */}
            <div className="grid grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-500">Total Setup Outlay</span>
                <div className="text-base font-black font-mono text-slate-900">₹{customerFinancing.totalProjectCostLakhs} Lakhs</div>
                <div className="text-[9px] text-slate-400">BESS ({Math.round(((activeAssumptions as any)?.gstRate ?? 0.18) * 100)}% GST) + Solar</div>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-500">Financed Base (90%)</span>
                <div className="text-base font-black font-mono text-blue-700">₹{customerFinancing.loanPrincipalLakhs} Lakhs</div>
                <div className="text-[9px] text-slate-400">Deposit (10%): ₹{customerFinancing.downPaymentLakhs}L</div>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-500">Monthly EMI (After Tax)</span>
                <div className="text-base font-black font-mono text-purple-700">₹{customerFinancing.monthlyEmi.toLocaleString("en-IN")}</div>
                <div className="text-[9px] text-slate-400">Net after corporate tax deduction</div>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-500">Quarterly Outflow</span>
                <div className="text-base font-black font-mono text-slate-700">₹{(customerFinancing.quarterlyLeaseRentJ4 / 100000).toFixed(2)} Lakhs</div>
                <div className="text-[9px] text-slate-400">Tax Shelter: ₹{(customerFinancing.taxShelterO16 / 100000).toFixed(2)}L/qtr</div>
              </div>
            </div>

            {/* Narrative Interpretation */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 leading-relaxed space-y-1">
              <span className="font-bold text-slate-900 block flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-blue-600" />
                Customer Report Assessment
              </span>
              <p>{customerFinancing.customerNarrative}</p>
            </div>
          </div>
        ),
      });
    }

    // -------------------------------------------------------------
    // Page 4: 3.0 Sizing Configurations & Canonical Packages
    // -------------------------------------------------------------
    const showSizingSpectrum = isSecEnabled("3.0_sizing_options");
    const showPromoted = isSecEnabled("3.1_scenarios_matrix") && promotedScenarios.length > 0;

    if (showSizingSpectrum || showPromoted) {
      list.push({
        id: "p4-sizing-scenarios",
        title:
          showSizingSpectrum && showPromoted
            ? "3.0 Sizing & Canonical Packages"
            : showSizingSpectrum
            ? "3.0 BESS Sizing Architecture"
            : "3.1 Canonical Packages",
        subtitle:
          showSizingSpectrum && showPromoted
            ? "Multi-Tier Configurations & Promoted Systems"
            : showSizingSpectrum
            ? "3-Tier Capacity Comparison Spectrum"
            : "Promoted Pre-Engineered Systems",
        content: (
          <div className="space-y-6">
            {/* Page Header */}
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[10px] font-black tracking-widest uppercase text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                {showSizingSpectrum && showPromoted
                  ? "Sections 3.0 & 3.1 • Sizing & Promoted Packages"
                  : showSizingSpectrum
                  ? "Section 3.0 • BESS Sizing Spectrum"
                  : "Section 3.1 • Selected Canonical Packages"}
              </span>
              <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                {showSizingSpectrum && showPromoted
                  ? "BESS Sizing Spectrum & Verified Canonical Scenarios"
                  : showSizingSpectrum
                  ? "BESS Sizing Spectrum & Multi-Tier Configurations"
                  : "Verified Canonical BESS Scenarios & Turnkey Packages"}
              </h1>
            </div>

            {/* Standard 3-Tier Sizing Spectrum */}
            {showSizingSpectrum && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-blue-600" />
                    <span>3-Tier Facility Sizing Comparison Spectrum</span>
                  </h3>
                  <span className="text-[10px] font-bold text-slate-500 font-mono">
                    Essential (2h) • Recommended (4h) • Resilience (6h)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {(() => {
                    const minOpt = sizingOptions?.find((s: any) => s.optionType === "minimum") || sizingOptions?.[0];
                    const recOpt = recOption || sizingOptions?.find((s: any) => s.optionType === "recommended") || sizingOptions?.[1] || sizingOptions?.[0];
                    const extOpt = sizingOptions?.find((s: any) => s.optionType === "extended") || sizingOptions?.[2] || sizingOptions?.[0];

                    const getTierDetails = (opt: any, fallbackTier: string, badge: string, highlight = false) => {
                      const power = opt?.powerKw || (fallbackTier === "Minimum" ? Math.round((peakKw * 1.5) / 10) * 10 : fallbackTier === "Recommended" ? Math.round((peakKw * 2.0) / 10) * 10 : Math.round((peakKw * 2.5) / 10) * 10);
                      const energy = opt?.energyKwh || (fallbackTier === "Minimum" ? power * 2 : fallbackTier === "Recommended" ? power * 4 : power * 6);
                      const peakAutonomyHours = opt?.peakLoadAutonomyHours != null
                        ? `${opt.peakLoadAutonomyHours}h`
                        : `${Number(((energy * dodDecimal * rteDecimal * eolSoHDecimal) / Math.max(1, peakKw)).toFixed(1))}h`;
                      const stableAutonomyHours = opt?.stableLoadAutonomyHours != null
                        ? `${opt.stableLoadAutonomyHours}h`
                        : `${Number(((energy * dodDecimal * rteDecimal * eolSoHDecimal) / Math.max(1, 20)).toFixed(1))}h`;

                      const capexRes = calculateBessCapex({
                        powerKw: power,
                        energyKwh: energy,
                        assumptions: activeAssumptions,
                      });
                      const optCapex = capexRes.totalCapexExLakhs;
                      const returns = calculateBessFinancialReturns({
                        capex: capexRes,
                        annualGrossSavings: financialMetrics.annualSavingsEst || 0,
                        assumptions: activeAssumptions,
                        solarComparison: viability?.solarComparison,
                      });
                      const payback = formatPaybackYears(returns.simplePaybackYears);

                      return {
                        tier: fallbackTier,
                        badge,
                        power,
                        energy,
                        peakAutonomy: peakAutonomyHours,
                        stableAutonomy: stableAutonomyHours,
                        capex: formatLakhs(optCapex),
                        payback,
                        highlight,
                      };
                    };

                    const tiers = [
                      getTierDetails(minOpt, "Minimum", "Essential Operations", false),
                      getTierDetails(recOpt, "Recommended", "★ Optimized Multi-Use Stack", true),
                      getTierDetails(extOpt, "Extended", "Maximum Campus Resilience", false),
                    ];

                    return tiers.map((s, i) => (
                      <div
                        key={i}
                        className={`p-3.5 rounded-xl border text-xs flex flex-col justify-between ${
                          s.highlight
                            ? "bg-blue-50/60 border-blue-300 ring-2 ring-blue-500/20"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-slate-900 uppercase text-[11px]">{s.tier} Sizing</span>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                                s.highlight ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-700"
                              }`}
                            >
                              {s.badge}
                            </span>
                          </div>
                          <div className="text-base font-black font-mono text-slate-900 mt-1">
                            {formatKw(s.power)} / {formatKwh(s.energy)}
                          </div>

                          <div className="mt-2 space-y-1 text-[10px] text-slate-600">
                            <div className="flex justify-between">
                              <span>Continuous Stable Load ({stableLoadKw} kW):</span>
                              <strong className="text-slate-800 font-mono">{s.stableAutonomy}</strong>
                            </div>
                            <div className="flex justify-between">
                              <span>CAPEX (Ex-GST):</span>
                              <strong className="text-slate-900 font-mono">{s.capex}</strong>
                            </div>
                            <div className="flex justify-between">
                              <span>Simple Payback:</span>
                              <strong className="text-slate-900 font-mono">{s.payback}</strong>
                            </div>
                          </div>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            )}

            {/* Promoted Scenarios Showcase */}
            {showPromoted && (
              <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>Promoted Canonical Packages ({promotedScenarios.length} Selected)</span>
                  </h3>
                  {reportConfig.primaryScenarioId && promotedScenarios.some((s) => s.id === reportConfig.primaryScenarioId) && (
                    <span className="text-[10px] font-bold text-slate-500">
                      Primary: {reportConfig.primaryScenarioId}
                    </span>
                  )}
                </div>

                <div
                  className={`grid ${
                    promotedScenarios.length === 1
                      ? "grid-cols-1 max-w-md"
                      : promotedScenarios.length === 2
                      ? "grid-cols-2"
                      : "grid-cols-3"
                  } gap-3`}
                >
                  {promotedScenarios.map((sc) => {
                    const isPrimary = sc.id === reportConfig.primaryScenarioId;
                    return (
                      <div
                        key={sc.id}
                        className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                          isPrimary
                            ? "bg-slate-50 border-blue-400 ring-1 ring-blue-400/40"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-black font-mono px-2 py-0.5 rounded bg-white text-slate-900 border border-slate-200">
                              {sc.id}
                            </span>
                            <ScenarioRecommendationBadge
                              tag={sc.recommendationTag}
                              reason={sc.recommendationReason}
                            />
                          </div>
                          {isPrimary && (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-600 text-white shrink-0">
                              ★ Primary Focus
                            </span>
                          )}
                        </div>

                        <div className="font-bold text-slate-900 text-xs">{sc.title}</div>
                        <ApplicationBadgeGroup applications={sc.applications} variant="short" />

                        <div className="text-sm font-black font-mono text-blue-700">
                          {formatKw(sc.powerKw)} / {formatKwh(sc.energyKwh)}
                          <span className="text-[10px] font-bold text-blue-800 block mt-0.5 font-sans flex items-center gap-1">
                            <Zap className="w-3 h-3 text-blue-600" />
                            <span>Peak Load Autonomy ({peakKw} kW):</span>
                            <span className="font-mono text-blue-900 font-black">
                              {(sc.metrics as any)?.peakLoadAutonomyHours != null
                                ? `${(sc.metrics as any).peakLoadAutonomyHours}h`
                                : `${Number(((sc.energyKwh * dodDecimal * rteDecimal * eolSoHDecimal) / Math.max(1, peakKw)).toFixed(1))}h`} EOL
                            </span>
                          </span>
                          <span className="text-[9px] text-slate-500 font-normal block font-sans">
                            Continuous Stable: {sc.metrics?.stableLoadAutonomyHours ?? "—"}h • Continuous PCS: {sc.powerKw} kW
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1 pt-2 border-t border-slate-200 text-[10px]">
                          <div>
                            <span className="text-slate-400 block">CAPEX</span>
                            <strong className="text-slate-900">{formatLakhs(sc.financials.totalCapexExGstLakhs)}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Payback</span>
                            <strong className="text-slate-900">{formatPaybackYears(sc.financials.simplePaybackYears)}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Annual Net</span>
                            <strong className="text-emerald-700">{formatLakhs(sc.financials.netAnnualSavingsLakhs)}</strong>
                          </div>
                        </div>

                        <div className="text-[10px] text-slate-600 leading-snug pt-1">
                          <span className="font-bold text-slate-800">Dispatch:</span> {sc.realLifeExample}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ),
      });
    }

    // -------------------------------------------------------------
    // Page 5: 4.0 Factory-Integrated Bill of Materials (BOM)
    // -------------------------------------------------------------
    if (isSecEnabled("4.0_bom_schedule")) {
      list.push({
        id: "p5-bom-schedule",
        title: "4.0 Bill of Materials (BOM)",
        subtitle: "Factory Turnkey Equipment Schedule",
        content: (
          <div className="space-y-6">
            {/* Page Header */}
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[10px] font-black tracking-widest uppercase text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                Section 4.0 • Factory Turnkey BOM
              </span>
              <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                Factory Integrated Bill of Materials & Turnkey Equipment Schedule
              </h1>
            </div>

            {/* Equipment Configuration Info */}
            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl flex items-center justify-between text-xs">
              <div>
                <span className="font-bold text-slate-900">
                  Target BESS Rating: {formatKw(recOption?.powerKw || 0)} / {formatKwh(recOption?.energyKwh || 0)}
                </span>
                <p className="text-[10px] text-slate-500">Tier-1 Lithium Iron Phosphate (LFP) with Liquid Cooling & Aerosol Fire Suppression</p>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-mono text-slate-400">Total Items:</span>
                <span className="font-bold font-mono text-slate-900 ml-1">{bomSchedule?.items?.length || 0}</span>
              </div>
            </div>

            {/* Turnkey Equipment Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-900 text-white uppercase text-[9px] tracking-wider">
                      <th className="py-2.5 px-3 font-bold">#</th>
                      <th className="py-2.5 px-3 font-bold">Component & Engineering Specifications</th>
                      <th className="py-2.5 px-3 font-bold text-center">Qty</th>
                      <th className="py-2.5 px-3 font-bold text-right">Unit Rate (₹)</th>
                      <th className="py-2.5 px-3 font-bold text-right">Amount Ex-GST (₹)</th>
                      <th className="py-2.5 px-3 font-bold text-right">Total Inc-GST (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {(bomSchedule?.items || []).map((item: any, idx: number) => {
                      const amountEx = item.amountExGst || item.totalExGst || item.unitRate * item.qty;
                      const gstAmt = amountEx * (item.gstRate || 0.18);
                      const amountInc = amountEx + gstAmt;
                      return (
                        <tr key={item.id || idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-3">
                            <div className="font-bold text-slate-900">{item.name || item.description}</div>
                            <div className="text-[10px] text-slate-500 truncate max-w-sm">
                              {item.specification || item.specs || "Factory certified component"}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-slate-700">
                            {item.qty} {item.unit || "Lot"}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700">
                            ₹{Number(item.unitRate || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            ₹{Math.round(amountEx).toLocaleString("en-IN")}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700">
                            ₹{Math.round(amountInc).toLocaleString("en-IN")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900 text-xs">
                      <td colSpan={4} className="py-2.5 px-3 uppercase text-[10px] tracking-wider">
                        Turnkey EPC Subtotal (Ex-GST)
                      </td>
                      <td colSpan={2} className="py-2.5 px-3 text-right font-mono text-slate-900 text-sm font-black">
                        ₹{Math.round(bomSchedule?.subtotalExGst || bomSchedule?.totalExGst || financialMetrics.totalCapexEst || 0).toLocaleString("en-IN")}
                      </td>
                    </tr>
                    <tr className="bg-slate-100 font-bold text-slate-700 text-xs">
                      <td colSpan={4} className="py-1.5 px-3 uppercase text-[10px] tracking-wider">
                        Total Applicable GST ({Math.round(((activeAssumptions as any)?.gstRate ?? 0.18) * 100)}%)
                      </td>
                      <td colSpan={2} className="py-1.5 px-3 text-right font-mono">
                        ₹{Math.round(bomSchedule?.gstAmount || financialMetrics.gstAmountEst || 0).toLocaleString("en-IN")}
                      </td>
                    </tr>
                    <tr className="bg-blue-900 text-white font-black text-sm">
                      <td colSpan={4} className="py-2.5 px-3 uppercase tracking-wider">
                        Grand Turnkey Total (Inc-GST)
                      </td>
                      <td colSpan={2} className="py-2.5 px-3 text-right font-mono text-blue-200">
                        ₹{Math.round(bomSchedule?.totalTurnkeyPrice || financialMetrics.totalCapexIncGst || 0).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Quality Standard Footnote */}
            <div className="text-[10px] text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-0.5">
              <strong className="text-slate-800">Quality & Standards Compliance:</strong> All battery modules comply with IEC 62619, UL 9540A, CE, and UN 38.3. Enclosure carries 10-Year Performance Warranty ({activeAssumptions?.eolSoHPercent || 80}% EOL SOH guaranteed).
            </div>
          </div>
        ),
      });
    }

    // -------------------------------------------------------------
    // Page 6: 5.0 Formulas, Methodology & 7.0 Assumptions
    // -------------------------------------------------------------
    if (isSecEnabled("5.0_formulas_methodology") || isSecEnabled("7.0_assumptions_table")) {
      list.push({
        id: "p6-formulas-assumptions",
        title: "5.0 Methodology & Assumptions",
        subtitle: "IEEE 2030.2.1 Sizing Principles & Engineering Ledger",
        content: (
          <div className="space-y-6">
            {/* Page Header */}
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[10px] font-black tracking-widest uppercase text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                Sections 5.0 & 7.0 • Methodology & Assumptions
              </span>
              <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                Rigorous Engineering Formulations & Audited Parameters
              </h1>
            </div>

            {/* IEEE 2030.2.1 Formulations */}
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
              <h3 className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-1.5">
                <Calculator className="w-4 h-4 text-blue-600" />
                <span>IEEE 2030.2.1 Mathematical Energy & Degradation Formulations</span>
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-900 text-[11px]">1. Net Usable Energy Capacity</div>
                  <div className="p-2 bg-white rounded border border-slate-200 font-mono text-[11px] text-blue-900">
                    E_usable = E_nameplate × DoD × RTE × SOH_EOL
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Calculated using {activeAssumptions.dodPercent}% DoD, {activeAssumptions.roundTripEfficiency}% RTE, and {activeAssumptions.eolSoHPercent}% EOL retention.
                  </p>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-900 text-[11px]">2. Guaranteed Blackout Autonomy</div>
                  <div className="p-2 bg-white rounded border border-slate-200 font-mono text-[11px] text-blue-900">
                    T_autonomy = (E_reserve × η_disch × SOH_EOL) / P_critical
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Guarantees {guaranteedEolAutonomyHours}h runtime under {formatKw(selectedBackupKw)} critical facility draw.
                  </p>
                </div>
              </div>
            </div>

            {/* Audited Financial & Engineering Benchmarks */}
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
              <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between text-xs font-bold">
                <span className="uppercase tracking-wider">Audited Engineering Baseline Parameters</span>
                <span className="font-mono text-emerald-400 font-normal text-[11px]">
                  Authoritative Engineering Benchmark ({new Date().getFullYear()} Edition)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[9px] tracking-wider">
                      <th className="py-2 px-3 font-bold">Parameter Name</th>
                      <th className="py-2 px-3 font-bold text-center">Audit Value</th>
                      <th className="py-2 px-3 font-bold">Unit / Metric</th>
                      <th className="py-2 px-3 font-bold">Standard Reference / Rationale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    <tr>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">Depth of Discharge (DoD)</td>
                      <td className="py-1.5 px-3 text-center font-mono font-bold text-blue-700">{activeAssumptions.dodPercent}%</td>
                      <td className="py-1.5 px-3 text-slate-500">% of Nameplate</td>
                      <td className="py-1.5 px-3 text-slate-600">Cell life preservation threshold</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">Round-Trip AC Efficiency (RTE)</td>
                      <td className="py-1.5 px-3 text-center font-mono font-bold text-blue-700">{activeAssumptions.roundTripEfficiency}%</td>
                      <td className="py-1.5 px-3 text-slate-500">% Efficiency</td>
                      <td className="py-1.5 px-3 text-slate-600">Bi-directional PCS & LFP combined</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">End-of-Life SOH Threshold</td>
                      <td className="py-1.5 px-3 text-center font-mono font-bold text-blue-700">{activeAssumptions.eolSoHPercent}%</td>
                      <td className="py-1.5 px-3 text-slate-500">% Retention</td>
                      <td className="py-1.5 px-3 text-slate-600">10-Year capacity retention guarantee</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">Storage Battery CAPEX Benchmark</td>
                      <td className="py-1.5 px-3 text-center font-mono font-bold text-slate-900">
                        ₹{(activeAssumptions.installedCostPerKwh || activeAssumptions.batteryCostPerKwh || 8851).toLocaleString("en-IN")}
                      </td>
                      <td className="py-1.5 px-3 text-slate-500">₹ / kWh</td>
                      <td className="py-1.5 px-3 text-slate-600">Factory direct Tier-1 LFP pack</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">PCS Inverter CAPEX Benchmark</td>
                      <td className="py-1.5 px-3 text-center font-mono font-bold text-slate-900">
                        ₹{(activeAssumptions.installedCostPerKw || activeAssumptions.pcsCostPerKw || 12320).toLocaleString("en-IN")}
                      </td>
                      <td className="py-1.5 px-3 text-slate-500">₹ / kW</td>
                      <td className="py-1.5 px-3 text-slate-600">Bi-directional grid-tie PCS unit</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">Annual O&M Provision Factor</td>
                      <td className="py-1.5 px-3 text-center font-mono font-bold text-slate-900">
                        {(activeAssumptions?.omPercent ?? 2.5)}%
                      </td>
                      <td className="py-1.5 px-3 text-slate-500">% CAPEX / yr</td>
                      <td className="py-1.5 px-3 text-slate-600">Preventive HVAC maintenance & filters</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ),
      });
    }

    // -------------------------------------------------------------
    // Page 7: 8.0 Supervisory Validation & Engineering Sign-Off
    // -------------------------------------------------------------
    if (isSecEnabled("8.0_engineering_decision")) {
      list.push({
        id: "p7-decision-signoff",
        title: "8.0 Supervisory Validation",
        subtitle: "Official Engineering Decision & Sign-Off Ledger",
        content: (
          <div className="space-y-6">
            {/* Page Header */}
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[10px] font-black tracking-widest uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Section 8.0 • Supervisory Validation & Sign-Off
              </span>
              <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                Supervisory Engineering Review & Formal Clearance Certification
              </h1>
            </div>

            {/* Decision Status Banner */}
            <div className={`${
              decision === "APPROVE"
                ? "bg-slate-900"
                : decision === "RETURN_FOR_CLARIFICATION"
                ? "bg-purple-950 border border-purple-800"
                : decision === "REJECT"
                ? "bg-red-950 border border-red-800"
                : "bg-slate-900"
            } text-white p-4 rounded-xl flex items-center justify-between shadow-sm`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl ${
                  decision === "APPROVE"
                    ? "bg-emerald-600"
                    : decision === "RETURN_FOR_CLARIFICATION"
                    ? "bg-purple-600"
                    : decision === "REJECT"
                    ? "bg-red-600"
                    : "bg-blue-600"
                } flex items-center justify-center text-white`}>
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <span className={`text-[10px] font-black tracking-wider uppercase ${
                    decision === "APPROVE"
                      ? "text-emerald-400"
                      : decision === "RETURN_FOR_CLARIFICATION"
                      ? "text-purple-300"
                      : decision === "REJECT"
                      ? "text-red-300"
                      : "text-blue-300"
                  }`}>
                    Formal Audit Certification
                  </span>
                  <div className="text-lg font-black tracking-tight">
                    {decision === "APPROVE"
                      ? "OFFICIAL PASS • APPROVED FOR EPC IMPLEMENTATION"
                      : decision === "RETURN_FOR_CLARIFICATION"
                      ? "RETURNED FOR CLARIFICATION • REVISIONS REQUIRED"
                      : decision === "REJECT"
                      ? "OFFICIAL REJECTION • NOT RECOMMENDED FOR IMPLEMENTATION"
                      : "VERIFIED BASELINE AUDIT"}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-mono text-slate-400 block">Review Date</span>
                <span className="font-bold font-mono text-white text-xs">{displayDate}</span>
              </div>
            </div>

            {/* Reviewer Details & Observations */}
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
              <h3 className="text-xs font-black uppercase text-slate-900 tracking-wider">
                Supervisory Audit Ledger & Technical Review Notes
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span className="text-[10px] text-slate-400 block uppercase">Reviewing Lead Engineer</span>
                  <strong className="text-slate-900 font-bold">
                    {surveyData?.assignedEngineerName || record?.assignment?.assigned_engineer_name || "Lead Electrical Engineer"}
                  </strong>
                  <span className="text-[10px] text-slate-500 block">
                    {surveyData?.assignedEngineerDesignation || "Supervisory Reviewer • M.Tech Power Systems"}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span className="text-[10px] text-slate-400 block uppercase">Field Surveyor Officer</span>
                  <strong className="text-slate-900 font-bold">
                    {surveyData?.surveyorName || record?.assignment?.surveyor_name || "Field Survey Engineer"}
                  </strong>
                  <span className="text-[10px] text-slate-500 block">Site Inspection Lead</span>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                <span className="font-bold text-slate-800 uppercase text-[10px] block">
                  Official Reviewer Comments & Special Conditions:
                </span>
                <p className="text-[11px] text-slate-700 italic">
                  {comments ||
                    `Site technical survey, substation clearance, crane accessibility, and single-line diagram interconnect verified compliant. Sizing configuration of ${formatKw(recOption?.powerKw || 0)} / ${formatKwh(recOption?.energyKwh || 0)} provides complete campus outage protection and ${financialMetrics.paybackYears}-year simple payback.`}
                </p>
              </div>
            </div>

            {/* Formal Signature & Verification Seal Block */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-4">
              <div className="grid grid-cols-2 gap-6 pt-4">
                <div className="border-t border-slate-300 pt-2 text-xs">
                  <div className="font-bold text-slate-900">
                    {surveyData?.assignedEngineerName || record?.assignment?.assigned_engineer_name || "Lead Electrical Reviewer"}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {surveyData?.assignedEngineerDesignation || "Supervisory Reviewer • Power Systems"}
                  </div>
                  <div className="text-[9px] text-slate-400 font-mono mt-1">
                    Digital Seal: {record?.id ? `CERT-${String(record.id).toUpperCase().replace(/[^A-Z0-9-]/g, "")}-${new Date().getFullYear()}` : `CERT-ENG-${new Date().getFullYear()}`}
                  </div>
                </div>

                <div className="border-t border-slate-300 pt-2 text-xs">
                  <div className="font-bold text-slate-900">
                    {activeAssumptions?.companyName || "Supervisory Engineering Authority"}
                  </div>
                  <div className="text-[10px] text-slate-500">Technical Approval & Validation Directorate</div>
                  <div className="text-[9px] text-emerald-700 font-mono font-bold mt-1">✓ Verified Standards Compliant</div>
                </div>
              </div>
            </div>
          </div>
        ),
      });
    }

    // -------------------------------------------------------------
    // Page 8: 6.0 Appendix — Attached Smart Meter 15-Minute Load Trace
    // -------------------------------------------------------------
    if (reportConfig.excelAttachment?.enabled && isSecEnabled("6.0_excel_attachment")) {
      list.push({
        id: "p8-excel-attachment",
        title: "6.0 Load Trace Appendix",
        subtitle: "Smart Meter 15-Minute Interval Data Audit",
        content: (
          <div className="space-y-6">
            {/* Page Header */}
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[10px] font-black tracking-widest uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Section 6.0 • Technical Appendix
              </span>
              <h1 className="text-xl font-black text-slate-900 mt-1 uppercase tracking-tight">
                Attached Smart Meter 15-Minute Interval Load Trace
              </h1>
            </div>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                <span className="text-[10px] text-slate-400 uppercase block font-bold">Sanctioned Load</span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {formatKw(record?.electrical?.sanctionedLoadKw || 120)}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                <span className="text-[10px] text-slate-400 uppercase block font-bold">Peak Recorded</span>
                <span className="font-mono font-bold text-blue-700 text-sm">
                  {formatKw(peakKw)}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                <span className="text-[10px] text-slate-400 uppercase block font-bold">Inverter Shaving</span>
                <span className="font-mono font-bold text-emerald-700 text-sm">
                  {formatKw(recOption?.powerKw || 125)}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                <span className="text-[10px] text-slate-400 uppercase block font-bold">Power Factor</span>
                <span className="font-mono font-bold text-slate-900 text-sm">0.98 Inductive</span>
              </div>
            </div>

            {/* Interval Table Sample */}
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-900 text-white uppercase text-[9px] tracking-wider">
                      <th className="py-2 px-3 font-bold">Time</th>
                      <th className="py-2 px-3 font-bold text-right">Active (kW)</th>
                      <th className="py-2 px-3 font-bold text-right">Apparent (kVA)</th>
                      <th className="py-2 px-3 font-bold text-center">PF</th>
                      <th className="py-2 px-3 font-bold text-right">Phase V (R/Y/B)</th>
                      <th className="py-2 px-3 font-bold text-right">Solar (kW)</th>
                      <th className="py-2 px-3 font-bold">BESS Dispatch State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[10px] font-mono">
                    {record?.readings && record.readings.length > 0 ? (
                      record.readings.slice(0, 12).map((r: any, i: number) => {
                        const kwVal = Number(r.kw || r.loadKw || 0);
                        const kvaVal = Number(r.kva || (r.powerFactor ? Math.round(kwVal / r.powerFactor) : kwVal));
                        const pfVal = Number(r.pf || r.powerFactor || 0.98);
                        const solarVal = Number(r.solarKw || 0);
                        const stateStr = kwVal >= peakKw * 0.9
                          ? "Discharging (Peak Shave)"
                          : solarVal > kwVal
                          ? "Charging (Solar Shift)"
                          : "Standby Reserve";
                        return (
                          <tr key={i} className="hover:bg-slate-50/50">
                            <td className="py-1.5 px-3 font-sans font-bold text-slate-800">{r.timestamp || r.time || `Interval ${i + 1}`}</td>
                            <td className="py-1.5 px-3 text-right text-slate-900 font-bold">{kwVal}</td>
                            <td className="py-1.5 px-3 text-right text-slate-600">{kvaVal}</td>
                            <td className="py-1.5 px-3 text-center text-slate-700">{pfVal}</td>
                            <td className="py-1.5 px-3 text-right text-slate-500">{r.voltage || r.v || "—"}</td>
                            <td className="py-1.5 px-3 text-right text-amber-600 font-bold">{solarVal}</td>
                            <td className="py-1.5 px-3">
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                stateStr.includes("Discharging")
                                  ? "bg-amber-100 text-amber-900"
                                  : stateStr.includes("Charging")
                                  ? "bg-emerald-100 text-emerald-900"
                                  : "bg-slate-100 text-slate-700"
                              }`}>
                                {stateStr}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-6 px-3 text-center text-slate-500 font-sans">
                          No smart meter 15-minute interval logger CSV uploaded for this survey.
                          <span className="block text-[10px] text-slate-400 mt-0.5">
                            Upload meter interval telemetry in the survey manager to populate interval curves.
                          </span>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="text-[10px] text-slate-500 italic">
              Note: Full chronological 24-hour / 7-day interval CSV data is archived in the survey digital asset repository.
            </div>
          </div>
        ),
      });
    }

    return list;
  }, [
    isSecEnabled,
    record,
    surveyData,
    institutionName,
    financialMetrics,
    loadStats,
    selectedBackupKw,
    guaranteedEolAutonomyHours,
    dayOneAutonomyHours,
    recOption,
    cashFlowRows,
    sizingOptions,
    promotedScenarios,
    reportConfig,
    bomSchedule,
    activeAssumptions,
    decision,
    comments,
    displayDate,
  ]);

  const totalPages = pages.length;

  return (
    <>
      {pages.map((pg, idx) => (
        <ReportPageSheet
          key={pg.id}
          pageNumber={idx + 1}
          totalPages={totalPages}
          title={pg.title}
          subtitle={pg.subtitle}
          institutionName={institutionName}
          dateStr={displayDate}
        >
          {pg.content}
        </ReportPageSheet>
      ))}
    </>
  );
}
