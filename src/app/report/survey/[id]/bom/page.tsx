"use client";

import React, { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { generateBOM, exportBOMToCSV } from "@/lib/bom-generator";
import { formatInrLakhs, formatKw, formatKwh, scalePower, scaleEnergy } from "@/lib/formatters";
import type { SizingOptionType, BOMCategory, BOMSchedule } from "@/lib/types";
import {
  calculateBessCapex,
  calculateBessFinancialReturns,
  resolveCriticalLoadKw,
  calculateDeratingFactor,
  useReportData,
} from "@/lib/shared";
import {
  Layers,
  Zap,
  ShieldCheck,
  Building2,
  FileSpreadsheet,
  Printer,
  ChevronRight,
  Info,
  Clock,
  Sliders,
  DollarSign,
  Thermometer,
  Shield,
  CheckCircle2,
  Cpu,
  Wrench,
  Flame,
} from "lucide-react";

const SHOW_BOM = false;

export default function BillOfMaterialsPage() {
  const pathname = usePathname();
  const router = useRouter();
  const surveyId = pathname.split("/")[3] || "srv-001";

  // BOM is hidden - redirect to report overview
  useEffect(() => {
    if (!SHOW_BOM) {
      router.replace(`/report/survey/${surveyId}`);
    }
  }, [router, surveyId]);

  const {
    loading,
    targetRecord: record,
    viability,
    sizingOptions: options,
    finalActiveAssumptions: activeAssumptions,
  } = useReportData(surveyId);

  if (!SHOW_BOM) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-sm mt-6">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-4 text-slate-400">
          <Layers className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 mb-1">Bill of Materials (BOM) Hidden</h2>
        <p className="text-xs text-slate-500 max-w-md mb-6">
          The Bill of Materials module is currently disabled. Redirecting to report overview...
        </p>
        <Link
          href={`/report/survey/${surveyId}`}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
        >
          Return to Overview & Load Analysis →
        </Link>
      </div>
    );
  }

  if (loading && (!record || !record.survey?.institutionName)) {
    return (
      <div className="space-y-6 font-sans">
        <div className="bg-white rounded-2xl border border-slate-200 p-12 shadow-sm text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-brand-brightblue mb-3" />
          <p className="text-xs font-semibold text-slate-600">Generating engineering Bill of Materials schedule...</p>
        </div>
      </div>
    );
  }


  const [selectedOption, setSelectedOption] = useState<SizingOptionType>("recommended");
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>("ALL");

  const institutionName = record?.survey?.institutionName || "Site Project";
  const campusName = record?.survey?.campusName || "";

  // Active option sizing parameters
  const currentOption = options.find((o: any) => o.optionType === selectedOption) || options[0] || {
    powerKw: 0,
    energyKwh: 0,
  };

  const powerKw = currentOption.powerKw || 0;
  const energyKwh = currentOption.energyKwh || 0;

  // Use stored authoritative BOM from ledger run if available, else generate dynamically
  const bom: BOMSchedule =
    (record?.boms?.[selectedOption] as BOMSchedule) ||
    generateBOM(surveyId, selectedOption, powerKw, energyKwh, activeAssumptions);

  // Subsystem Categories & Icons
  const categories: { key: BOMCategory | "ALL"; label: string; icon: any }[] = [
    { key: "ALL", label: "All Subsystems", icon: Layers },
    { key: "Core Battery Subsystem", label: "Battery Subsystem", icon: Zap },
    { key: "Power Conversion System (PCS)", label: "PCS Inverters", icon: Cpu },
    { key: "BMS & EMS Control", label: "BMS & EMS Control", icon: Sliders },
    { key: "Thermal & Fire Safety", label: "Thermal & Safety", icon: Flame },
    { key: "Balance of Plant (BOP)", label: "Balance of Plant", icon: Shield },
    { key: "Turnkey EPC & Services", label: "EPC & Services", icon: Wrench },
  ];

  const filteredItems =
    activeCategoryFilter === "ALL"
      ? bom.items
      : bom.items.filter((item) => item.category === activeCategoryFilter);



  // Cost Bridge & Payback Reconciliation Variables
  const engineCapex = calculateBessCapex({
    powerKw,
    energyKwh,
    assumptions: activeAssumptions,
  });
  const engineStorageExGst = engineCapex.storageCapexEx;
  const enginePcsExGst = engineCapex.pcsCapexEx;
  const engineTotalExGst = engineCapex.totalCapexEx;
  const engineGst = engineCapex.totalGst;
  const engineTotalIncGst = engineCapex.totalCapexIncGst;

  const bomTotalExGst = bom.subtotalExGst;
  const bomGst = bom.gstAmount;
  const bomTotalIncGst = bom.totalTurnkeyPrice;

  const annualSavings = viability?.annualNetSavings || 0;
  const engineReturns = calculateBessFinancialReturns({
    capex: engineCapex,
    annualGrossSavings: annualSavings,
    assumptions: activeAssumptions,
  });
  const omCostEngine = engineReturns.annualOmCost;
  const cashflowEngine = engineReturns.netAnnualCashflow;
  const paybackEngineExGst = engineReturns.simplePaybackYears;
  const paybackEngineIncGst = engineReturns.simplePaybackYearsIncGst;

  const omRate = (activeAssumptions.omPercent ?? 0) / 100;
  const omCostBom = Math.round(bomTotalExGst * omRate);
  const cashflowBom = Math.max(0, annualSavings - omCostBom);
  const paybackBomExGst = cashflowBom > 0 ? (bomTotalExGst / cashflowBom).toFixed(1) : "N/A";
  const paybackBomIncGst = cashflowBom > 0 ? (bomTotalIncGst / cashflowBom).toFixed(1) : "N/A";

  const deltaExGst = engineTotalExGst - bomTotalExGst;
  const deltaPct = bomTotalExGst > 0 ? ((deltaExGst / bomTotalExGst) * 100).toFixed(2) : "0.00";

  const critKw = resolveCriticalLoadKw(record, Math.round(powerKw * 0.7));
  const targetBackupHours = record?.backupReq?.requiredBackupHours || 3;
  const solarSavingsVal = viability?.valueStreams?.solarShiftSavings || 0;
  const peakSavingsVal = viability?.valueStreams?.peakShavingSavings || 0;
  const backupSavingsVal = viability?.valueStreams?.backupSavings || 0;

  return (
    <div className="space-y-8 font-sans pb-16">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-blue-600 uppercase tracking-wider mb-1.5">
              <Layers className="w-4 h-4 text-blue-600" />
              <span>Lith-On Engineering Bill of Materials (BOM)</span>
              <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200 font-mono">
                {surveyId}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Turnkey Equipment Schedule & Costing
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Factory-grade equipment breakdown for <strong className="text-slate-800 font-semibold">{institutionName}</strong> {campusName && `(${campusName})`}, mapped directly from official Lith-On Product Catalogue models.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => exportBOMToCSV(bom, institutionName)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition-all shadow-2xs hover:border-slate-300 cursor-pointer"
              title="Download BOM in Excel CSV format"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Export BOM (CSV)
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
              title="Print official BOM technical sheet"
            >
              <Printer className="w-4 h-4" />
              Print Specification
            </button>
          </div>
        </div>

        {/* System Architecture Badge Banner */}
        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-medium">Selected Architecture:</span>
            <span className="font-bold text-slate-900 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200">
              {bom.systemArchitecture}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-medium">Enclosure Standard:</span>
            <span className="font-semibold text-blue-700 bg-blue-50 px-3 py-1 rounded-lg border border-blue-200">
              {bom.enclosureType}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-medium">Est. Civil Footprint:</span>
            <span className="font-bold text-slate-800 bg-amber-50 text-amber-900 px-3 py-1 rounded-lg border border-amber-200">
              ~{bom.footprintSqm} m² ({(bom.footprintSqm * 10.764).toFixed(0)} sq ft)
            </span>
          </div>
        </div>
      </div>

      {/* Sizing Package Selector Tabs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Select Sizing Package for Equipment Bill:
          </span>
          <Link
            href={`/report/survey/${surveyId}?tab=sizing`}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
          >
            Fine-tune kW/kWh capacities <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              type: "minimum" as SizingOptionType,
              title: "Baseline Protection",
              subtitle: "Critical load backup & DG diesel replacement",
              badge: "Cost-Effective",
            },
            {
              type: "recommended" as SizingOptionType,
              title: "Recommended Package",
              subtitle: "Balanced: Peak shaving, ToU arbitrage & backup",
              badge: "Techno-Commercial Sweet Spot",
            },
            {
              type: "extended" as SizingOptionType,
              title: "Extended Capacity",
              subtitle: "Maximum autonomy, solar absorption & expansion",
              badge: "High Autonomy",
            },
          ].map((pkg) => {
            const opt = options.find((o: any) => o.optionType === pkg.type) || {
              powerKw: pkg.type === "minimum" ? 50 : pkg.type === "recommended" ? 100 : 200,
              energyKwh: pkg.type === "minimum" ? 100 : pkg.type === "recommended" ? 200 : 400,
            };
            const isSelected = selectedOption === pkg.type;
            const pkgBom = generateBOM(surveyId, pkg.type, opt.powerKw, opt.energyKwh, activeAssumptions);

            return (
              <div
                key={pkg.type}
                onClick={() => setSelectedOption(pkg.type)}
                className={`p-5 rounded-2xl cursor-pointer transition-all border flex flex-col justify-between ${
                  isSelected
                    ? "bg-white border-2 border-blue-600 shadow-md ring-2 ring-blue-500/10"
                    : "bg-white border-slate-200 hover:border-slate-300 shadow-2xs"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                        isSelected
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {pkg.badge}
                    </span>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">{pkg.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{pkg.subtitle}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">BESS Capacity</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {formatKw(opt.powerKw)} / {formatKwh(opt.energyKwh)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block text-[11px]">Turnkey CapEx</span>
                    <span className="font-extrabold text-blue-600 text-sm">
                      {formatInrLakhs(pkgBom.totalTurnkeyPrice)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Executive CapEx Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Turnkey CapEx */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              <span>Total Turnkey CapEx</span>
              <DollarSign className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {formatInrLakhs(bom.totalTurnkeyPrice)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {formatInrLakhs(bom.subtotalExGst)} + 18% GST ({formatInrLakhs(bom.gstAmount)})
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            Includes all 6 subsystems & turnkey EPC
          </div>
        </div>

        {/* Battery Subsystem */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              <span>Battery Energy Storage</span>
              <Zap className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {formatKwh(bom.ratedEnergyKwh)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Prismatic LFP 314Ah (≥8,000 cycles @ 80% DoD)
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-blue-600 font-semibold">
            5-Year Battery Warranty Standard
          </div>
        </div>

        {/* Inverter PCS */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              <span>Power Conversion (PCS)</span>
              <Cpu className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {formatKw(bom.ratedPowerKw)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Bi-directional 415V 3-Phase (<span className="font-semibold">{'<'}10ms</span> transfer)
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-purple-600 font-semibold">
            DG Synchronization & Islanding capable
          </div>
        </div>

        {/* Delivery Lead Time */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              <span>Manufacturing & Delivery</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1">
              {bom.deliveryWeeks}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Ex-works Lith-On factory upon advance & GA sign-off
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-amber-700 font-semibold">
            Pan-India Factory Dispatch & Rigging
          </div>
        </div>
      </div>

      {/* Financial CAPEX & Payback Cost Bridge (Engine Benchmark vs. Itemized BOM) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-blue-600 uppercase tracking-wider">
              <Sliders className="w-4 h-4 text-blue-600" />
              <span>CAPEX Reconciliation & Payback Bridge</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 mt-1">
              Top-Down Parametric Engine Model vs. Bottom-Up Discrete BOM Schedule
            </h3>
          </div>
          <span className="text-[11px] px-3 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold border border-slate-200 self-start sm:self-auto">
            Variance: +{deltaPct}% (+₹{(deltaExGst / 1000).toLocaleString("en-IN")}k)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px] font-bold border-b border-slate-200">
                <th className="py-3 px-4">Financial Basis / Cost Model</th>
                <th className="py-3 px-4 text-right">CAPEX (Ex-GST)</th>
                <th className="py-3 px-4 text-right">18% GST</th>
                <th className="py-3 px-4 text-right">Total CAPEX (Inc-GST)</th>
                <th className="py-3 px-4 text-right">Annual Cashflow</th>
                <th className="py-3 px-4 text-center">
                  <div>Payback (Ex-GST)</div>
                  <div className="text-[9px] normal-case text-emerald-600 font-semibold mt-0.5">Primary Metric</div>
                </th>
                <th className="py-3 px-4 text-center">
                  <div>Payback (Inc-GST)</div>
                  <div className="text-[9px] normal-case text-slate-500 font-normal mt-0.5">Reference</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="hover:bg-slate-50/50 transition-colors">
                <td className="py-3 px-4">
                  <div className="font-bold text-slate-900">Engine Parametric Benchmark</div>
                  <div className="text-[11px] text-slate-500">Linear: ₹22,000/kWh storage + ₹9,000/kW PCS</div>
                </td>
                <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                  {formatInrLakhs(engineTotalExGst)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-slate-600">
                  {formatInrLakhs(engineGst)}
                </td>
                <td className="py-3 px-4 text-right font-mono font-bold text-blue-600">
                  {formatInrLakhs(engineTotalIncGst)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-slate-700">
                  {formatInrLakhs(cashflowEngine)}/yr
                </td>
                <td className="py-3 px-4 text-center font-bold text-amber-600">
                  {paybackEngineExGst} Years
                </td>
                <td className="py-3 px-4 text-center font-bold text-amber-700">
                  {paybackEngineIncGst} Years
                </td>
              </tr>

              <tr className="hover:bg-slate-50/50 transition-colors bg-blue-50/30">
                <td className="py-3 px-4">
                  <div className="font-bold text-blue-950">Itemized Commercial BOM</div>
                  <div className="text-[11px] text-blue-700">Discrete catalogue equipment schedule ({bom.items.length} line items)</div>
                </td>
                <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                  {formatInrLakhs(bomTotalExGst)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-slate-600">
                  {formatInrLakhs(bomGst)}
                </td>
                <td className="py-3 px-4 text-right font-mono font-bold text-blue-600">
                  {formatInrLakhs(bomTotalIncGst)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-slate-700">
                  {formatInrLakhs(cashflowBom)}/yr
                </td>
                <td className="py-3 px-4 text-center font-bold text-emerald-600">
                  {paybackBomExGst} Years
                </td>
                <td className="py-3 px-4 text-center font-bold text-emerald-700">
                  {paybackBomIncGst} Years
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Dynamic Category Cost Bridge Grid */}
        {bom.costBridge && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Battery Subsystem</span>
              <span className="font-mono font-bold text-slate-900 text-xs">{formatInrLakhs(bom.costBridge?.batteryExGst || 0)}</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">PCS Power Inverter</span>
              <span className="font-mono font-bold text-slate-900 text-xs">{formatInrLakhs(bom.costBridge?.pcsExGst || 0)}</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">BMS & SCADA EMS</span>
              <span className="font-mono font-bold text-slate-900 text-xs">{formatInrLakhs(bom.costBridge?.bmsEmsExGst || 0)}</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Thermal & Fire Safety</span>
              <span className="font-mono font-bold text-slate-900 text-xs">{formatInrLakhs(bom.costBridge?.safetyExGst || 0)}</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Balance of Plant (BOP)</span>
              <span className="font-mono font-bold text-slate-900 text-xs">{formatInrLakhs(bom.costBridge?.bopExGst || 0)}</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Turnkey EPC & Civil</span>
              <span className="font-mono font-bold text-slate-900 text-xs">{formatInrLakhs(bom.costBridge?.epcExGst || 0)}</span>
            </div>
          </div>
        )}

        {/* GST Recoverable Note */}
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-2 text-xs">
          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div className="text-blue-900">
            <strong className="font-bold">Payback Metric Guidance:</strong> Ex-GST payback is the primary metric (shown in emerald) because customers can recover 18% GST through Input Tax Credit (ITC), 
            reducing effective project cost. Inc-GST payback shown for reference and scenarios where ITC may not be immediately available.
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl text-xs text-slate-700 leading-relaxed space-y-2">
          <div>
            <strong className="text-slate-900 font-bold">Engineering Reconciliation Bridge & System Representation:</strong>
          </div>
          <ul className="list-disc pl-4 space-y-1.5 text-slate-600">
            <li>
              <strong>Capacity Metrics (3-Tier Accounting):</strong> Package nominal rating is <strong>{formatKwh(bom.ratedEnergyKwh)}</strong> with <strong>{formatKw(bom.ratedPowerKw)}</strong> PCS inverter power. Sized to sustain <strong>{formatKw(critKw)}</strong> of critical facility loads for <strong>{targetBackupHours} hours</strong> (considering {activeAssumptions.dodPercent}% DoD, {Math.round(calculateDeratingFactor(activeAssumptions).dischargeEfficiency * 100)}% discharge efficiency, and {activeAssumptions.eolSoHPercent || 80}% Year-10 EOL SoH warranty floor).
            </li>
            <li>
              <strong>Cost Model Scope:</strong> Engine benchmark (<strong>{formatInrLakhs(engineTotalExGst)}</strong> Ex-GST) applies linear parametric sizing. Itemized BOM (<strong>{formatInrLakhs(bomTotalExGst)}</strong> Ex-GST) prices bottom-up discrete physical hardware ({bom.systemArchitecture}: {bom.items.length} line items across battery packs, PCS, BMS, EMS, HVAC, FDSS, ACDB, cables, and turnkey EPC). Model reconciliation variance is {deltaPct}% ({formatInrLakhs(Math.abs(deltaExGst))}).
            </li>
            <li>
              <strong>Payback Basis Unification:</strong> Engine simple payback is <strong>{paybackEngineExGst} Years</strong> Ex-GST ({formatInrLakhs(engineTotalExGst)} / {formatInrLakhs(cashflowEngine)} net cash flow) and <strong>{paybackEngineIncGst} Years</strong> Inc-GST. BOM turnkey simple payback is <strong>{paybackBomExGst} Years</strong> Ex-GST ({formatInrLakhs(bomTotalExGst)} / {formatInrLakhs(cashflowBom)} net cash flow) and <strong>{paybackBomIncGst} Years</strong> Inc-GST.
            </li>
            {backupSavingsVal > 0 && (
              <li>
                <strong>Diesel Generator Displacement:</strong> Substituting expensive diesel generation with clean battery storage delivers <strong>{formatInrLakhs(backupSavingsVal)}/year</strong> in avoided fuel expenditure.
              </li>
            )}
            {peakSavingsVal > 0 && (
              <li>
                <strong>Peak Demand Reduction:</strong> Daily discharge during maximum billing intervals trims facility demand charges by <strong>{formatInrLakhs(peakSavingsVal)}/year</strong>.
              </li>
            )}
            {solarSavingsVal > 0 && (
              <li>
                <strong>Solar Shifting Optimization:</strong> Midday solar export captured at the site bus and delivered to campus loads offsets grid import, generating <strong>{formatInrLakhs(solarSavingsVal)}/year</strong> in net savings.
              </li>
            )}
          </ul>
          <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/60">
            * All figures are classified as <em>engineering estimates</em> pending signed supplier quotations and site electrical engineer review.
          </div>
        </div>
      </div>

      {/* Subsystem Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {categories.map((cat) => {
          const Icon = cat.icon;
          const isFilterActive = activeCategoryFilter === cat.key;
          const count =
            cat.key === "ALL"
              ? bom.items.length
              : bom.items.filter((i) => i.category === cat.key).length;

          return (
            <button
              key={cat.key}
              onClick={() => setActiveCategoryFilter(cat.key)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isFilterActive
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{cat.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  isFilterActive ? "bg-slate-700 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Itemized Bill of Materials Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>Itemized Technical Bill of Materials</span>
              <span className="text-xs font-normal text-slate-500">
                ({filteredItems.length} line items)
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Commercial pricing benchmarks based on current cell rates and Balance of System (BOS) integration.
            </p>
          </div>

          <span className="text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-200">
            Package: {selectedOption.toUpperCase()} ({formatKw(bom.ratedPowerKw)} / {formatKwh(bom.ratedEnergyKwh)})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px] font-bold border-b border-slate-200">
                <th className="py-3 px-4 w-12 text-center">#</th>
                <th className="py-3 px-4">Subsystem & Model</th>
                <th className="py-3 px-4">Item Description</th>
                <th className="py-3 px-4">Technical Specifications</th>
                <th className="py-3 px-3 text-center">Qty</th>
                <th className="py-3 px-4 text-right">Unit Rate (₹)</th>
                <th className="py-3 px-4 text-right">Total Price (₹)</th>
                <th className="py-3 px-4 text-center">Warranty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredItems.map((item, idx) => (
                <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4 text-center font-mono text-slate-400 font-semibold">
                    {idx + 1}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-blue-600 mb-0.5">
                      {item.category}
                    </span>
                    <span className="font-mono text-xs font-bold bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-slate-800">
                      {item.itemCode}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 max-w-xs">
                    <div className="font-bold text-slate-900">{item.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {item.description}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 font-medium max-w-sm leading-relaxed text-[11px]">
                    {item.specs}
                  </td>
                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                    <span className="font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
                      {item.quantity} {item.unit}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-700 whitespace-nowrap">
                    ₹{item.unitRate.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap text-sm">
                    ₹{item.totalPrice.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3.5 px-4 text-center whitespace-nowrap">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {item.warranty}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>

            {/* Table Totals Footer */}
            <tfoot className="bg-slate-50 border-t-2 border-slate-200 text-xs">
              <tr className="border-b border-slate-200/80">
                <td colSpan={6} className="py-3 px-4 text-right font-bold text-slate-600 uppercase tracking-wider">
                  Subtotal (Excl. Taxes):
                </td>
                <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 text-sm">
                  ₹{bom.subtotalExGst.toLocaleString("en-IN")}
                </td>
                <td></td>
              </tr>
              <tr className="border-b border-slate-200/80">
                <td colSpan={6} className="py-3 px-4 text-right font-bold text-slate-600 uppercase tracking-wider">
                  Goods & Services Tax (GST @ 18%):
                </td>
                <td className="py-3 px-4 text-right font-mono font-bold text-blue-600 text-sm">
                  + ₹{bom.gstAmount.toLocaleString("en-IN")}
                </td>
                <td></td>
              </tr>
              <tr className="bg-blue-50/50">
                <td colSpan={6} className="py-4 px-4 text-right font-extrabold text-slate-900 uppercase tracking-wider text-sm">
                  Total Turnkey Project Cost (Incl. GST):
                </td>
                <td className="py-4 px-4 text-right font-mono font-black text-blue-900 text-base">
                  ₹{bom.totalTurnkeyPrice.toLocaleString("en-IN")}
                </td>
                <td className="py-4 px-4 text-center">
                  <span className="text-[11px] font-extrabold text-blue-800 bg-blue-100/80 px-2.5 py-1 rounded-lg">
                    Turnkey EPC
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Commercial Payment Milestones & Standards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Payment Terms */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600">
            <DollarSign className="w-4 h-4" />
            <span>Commercial Payment Schedule & Terms</span>
          </div>
          <h4 className="text-sm font-bold text-slate-900">
            Standard Lith-On Manufacturing & EPC Milestones
          </h4>

          <div className="space-y-3 pt-2">
            {bom.paymentMilestones.map((m, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 font-extrabold flex items-center justify-center shrink-0 text-[11px]">
                    {i + 1}
                  </span>
                  <div>
                    <div className="font-semibold text-slate-800">{m.milestone}</div>
                    <div className="text-[11px] text-slate-400">Milestone share: {m.percentage}%</div>
                  </div>
                </div>
                <div className="font-mono font-bold text-slate-900 text-right">
                  ₹{m.amount.toLocaleString("en-IN")}
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
            * All commercial quotes are subject to final site geotechnical and single line diagram (SLD) verification by Lith-On Engineering. Prices valid for 30 days.
          </p>
        </div>

        {/* Quality Standards & Compliance */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600">
              <ShieldCheck className="w-4 h-4" />
              <span>Statutory Compliance & Standards</span>
            </div>
            <h4 className="text-sm font-bold text-slate-900 mt-1">
              Safety, Grid Code & Environmental Certifications
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Equipment fully compliant with Central Electricity Authority (CEA) grid connectivity and Indian DISCOM norms.
            </p>

            <ul className="mt-4 space-y-2 text-xs text-slate-700">
              {bom.complianceStandards.map((std, idx) => (
                <li key={idx} className="flex items-start gap-2 p-2 rounded-lg bg-emerald-50/40 border border-emerald-100">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span className="font-medium">{std}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>ISO 9001, ISO 14001 Certified Factory</span>
            <span className="font-semibold text-slate-800">Neoclo Energy Pvt. Ltd.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
