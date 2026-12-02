"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Zap,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Layers,
  DollarSign,
  Sun,
  Shield,
  Sparkles,
  Info,
  RotateCcw,
} from "lucide-react";
import type { SurveyRecord } from "@/lib/survey-context";
import type { ConnectionType, DgSet } from "@/lib/types";
import { PaybackOptimizerGuide } from "./PaybackOptimizerGuide";
import { StateTariffPresetPicker } from "@/components/besstimate/StateTariffPresetPicker";
import { calculateDeratingFactor, resolveCriticalLoadKw } from "@/lib/shared";
import { DEFAULT_DIESEL_COST_PER_LITRE } from "@/lib/assumptions";

interface AdminEditSurveyModalProps {
  isOpen: boolean;
  onClose: () => void;
  surveyRecord: SurveyRecord;
  onSuccess: (updatedRecord: SurveyRecord) => void;
}

export function AdminEditSurveyModal({
  isOpen,
  onClose,
  surveyRecord,
  onSuccess,
}: AdminEditSurveyModalProps) {
  // Determine baseline from existing v2 or fallback to active/v1
  const v1 = surveyRecord.versions?.v1?.surveyRecord || surveyRecord;
  const currentV2 = surveyRecord.versions?.v2?.surveyRecord;
  const baseline = currentV2 || v1;

  // Active form state initialized from existing record
  const [contractDemandKva, setContractDemandKva] = useState<number>(
    baseline.electrical?.contractDemandKva || 500
  );
  const [sanctionedLoadKw, setSanctionedLoadKw] = useState<number>(
    baseline.electrical?.sanctionedLoadKw || 400
  );
  const [connectionType, setConnectionType] = useState<ConnectionType>(
    baseline.electrical?.connectionType || "HT_11KV"
  );
  const [powerFactor, setPowerFactor] = useState<number>(
    baseline.electrical?.powerFactor || 0.95
  );
  const [transformerKva, setTransformerKva] = useState<number>(
    baseline.electrical?.transformerKva || 630
  );
  const [transformerCount, setTransformerCount] = useState<number>(
    baseline.electrical?.transformerCount || 1
  );

  const [requiredBackupHours, setRequiredBackupHours] = useState<number>(
    baseline.backupReq?.requiredBackupHours || 3
  );
  const [totalCriticalKw, setTotalCriticalKw] = useState<number>(
    baseline.backupReq?.totalCriticalKw ||
      baseline.criticalLoads?.filter((c: any) => c.selected).reduce((acc: number, c: any) => acc + (c.kw || 0), 0) ||
      250
  );

  const [energyChargePerKwh, setEnergyChargePerKwh] = useState<number>(
    baseline.tariff?.energyChargePerKwh || 8.5
  );
  const [demandChargePerKvaMonth, setDemandChargePerKvaMonth] = useState<number>(
    baseline.tariff?.demandChargePerKvaMonth || 350
  );
  const [todEnabled, setTodEnabled] = useState<boolean>(
    baseline.tariff?.todEnabled ?? true
  );

  const [solarKwpInstalled, setSolarKwpInstalled] = useState<number>(
    baseline.solar?.kwpInstalled || 0
  );
  const [solarNetMetering, setSolarNetMetering] = useState<boolean>(
    baseline.solar?.netMetering ?? true
  );

  const [dgSetsList, setDgSetsList] = useState<DgSet[]>(
    Array.isArray(baseline.dgSets) && baseline.dgSets.length > 0 ? baseline.dgSets : []
  );
  const primaryDg = dgSetsList[0] || baseline.dgSets?.[0];
  const [dgKvaRating, setDgKvaRating] = useState<number>(primaryDg?.kvaRating || 0);
  const [dgDieselCostPerLitre, setDgDieselCostPerLitre] = useState<number>(
    primaryDg?.dieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE
  );
  const [dgAvgRunHoursDay, setDgAvgRunHoursDay] = useState<number>(
    primaryDg?.avgRunHoursDay || 2
  );

  const [areaLengthM, setAreaLengthM] = useState<number>(
    baseline.feasibility?.areaLengthM || 10
  );
  const [areaWidthM, setAreaWidthM] = useState<number>(
    baseline.feasibility?.areaWidthM || 6
  );

  const [scenarioLabel, setScenarioLabel] = useState<string>(
    surveyRecord.versions?.v2?.label || "Admin Optimized Scenario"
  );
  const [notes, setNotes] = useState<string>(
    surveyRecord.versions?.v2?.notes ||
      "Adjusted contract demand, tariff benchmarks, and critical autonomy for commercial feasibility."
  );

  const [activeTab, setActiveTab] = useState<"electrical" | "tariffs" | "solar_dg" | "feasibility">("electrical");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync state when record updates
  useEffect(() => {
    if (isOpen) {
      const activeData = surveyRecord.versions?.v2?.surveyRecord || surveyRecord.versions?.v1?.surveyRecord || surveyRecord;
      setContractDemandKva(activeData.electrical?.contractDemandKva || 500);
      setSanctionedLoadKw(activeData.electrical?.sanctionedLoadKw || 400);
      setConnectionType(activeData.electrical?.connectionType || "HT_11KV");
      setPowerFactor(activeData.electrical?.powerFactor || 0.95);
      setTransformerKva(activeData.electrical?.transformerKva || 630);
      setTransformerCount(activeData.electrical?.transformerCount || 1);
      setRequiredBackupHours(activeData.backupReq?.requiredBackupHours || 3);
      setTotalCriticalKw(resolveCriticalLoadKw(activeData, 250));
      setEnergyChargePerKwh(activeData.tariff?.energyChargePerKwh || 8.5);
      setDemandChargePerKvaMonth(activeData.tariff?.demandChargePerKvaMonth || 350);
      setTodEnabled(activeData.tariff?.todEnabled ?? true);
      setSolarKwpInstalled(activeData.solar?.kwpInstalled || 0);
      setSolarNetMetering(activeData.solar?.netMetering ?? true);
      const activeDgs = Array.isArray(activeData.dgSets) && activeData.dgSets.length > 0 ? activeData.dgSets : [];
      setDgSetsList(activeDgs);
      const dg = activeDgs[0];
      setDgKvaRating(dg?.kvaRating || 0);
      setDgDieselCostPerLitre(dg?.dieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE);
      setDgAvgRunHoursDay(dg?.avgRunHoursDay || 2);
      setAreaLengthM(activeData.feasibility?.areaLengthM || 10);
      setAreaWidthM(activeData.feasibility?.areaWidthM || 6);
      setScenarioLabel(surveyRecord.versions?.v2?.label || "Admin Optimized Scenario");
      setNotes(surveyRecord.versions?.v2?.notes || "");
      setErrorMsg(null);
    }
  }, [isOpen, surveyRecord]);

  if (!isOpen) return null;

  const calculatedAreaM2 = (areaLengthM || 0) * (areaWidthM || 0);
  const calculatedAreaSqFt = calculatedAreaM2 * 10.7639;

  // Accurate preview of BESS sizing based on Contract Demand rules
  const previewMinKw = Math.round(contractDemandKva * powerFactor);
  const { deratingFactor } = calculateDeratingFactor();
  const previewRecKw = previewMinKw;
  const previewRecKwh = Math.round((previewRecKw * 2.0 * 1.20) / deratingFactor);
  const previewExtKw = Math.round(previewRecKw * 1.20);
  const previewExtKwh = Math.round((previewRecKw * 4.0 * 1.20) / deratingFactor);

  const handleResetToV1 = () => {
    const v1Rec = surveyRecord.versions?.v1?.surveyRecord || surveyRecord;
    setContractDemandKva(v1Rec.electrical?.contractDemandKva || 500);
    setSanctionedLoadKw(v1Rec.electrical?.sanctionedLoadKw || 400);
    setConnectionType(v1Rec.electrical?.connectionType || "HT_11KV");
    setPowerFactor(v1Rec.electrical?.powerFactor || 0.95);
    setTransformerKva(v1Rec.electrical?.transformerKva || 630);
    setTransformerCount(v1Rec.electrical?.transformerCount || 1);
    setRequiredBackupHours(v1Rec.backupReq?.requiredBackupHours || 3);
    setTotalCriticalKw(resolveCriticalLoadKw(v1Rec, 250));
    setEnergyChargePerKwh(v1Rec.tariff?.energyChargePerKwh || 8.5);
    setDemandChargePerKvaMonth(v1Rec.tariff?.demandChargePerKvaMonth || 350);
    setTodEnabled(v1Rec.tariff?.todEnabled ?? true);
    setSolarKwpInstalled(v1Rec.solar?.kwpInstalled || 0);
    setSolarNetMetering(v1Rec.solar?.netMetering ?? true);
    const dg = v1Rec.dgSets?.[0];
    setDgKvaRating(dg?.kvaRating || 0);
    setDgDieselCostPerLitre(dg?.dieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE);
    setDgAvgRunHoursDay(dg?.avgRunHoursDay || 2);
    setAreaLengthM(v1Rec.feasibility?.areaLengthM || 10);
    setAreaWidthM(v1Rec.feasibility?.areaWidthM || 6);
    setScenarioLabel("Admin Scenario (Reset to Field Baseline)");
  };

  const handleSaveV2 = async () => {
    try {
      setSubmitting(true);
      setErrorMsg(null);

      const overrides = {
        contractDemandKva: Number(contractDemandKva),
        sanctionedLoadKw: Number(sanctionedLoadKw),
        connectionType,
        powerFactor: Number(powerFactor),
        transformerKva: Number(transformerKva),
        transformerCount: Number(transformerCount),
        requiredBackupHours: Number(requiredBackupHours),
        totalCriticalKw: Number(totalCriticalKw),
        energyChargePerKwh: Number(energyChargePerKwh),
        demandChargePerKvaMonth: Number(demandChargePerKvaMonth),
        todEnabled: Boolean(todEnabled),
        solarKwpInstalled: Number(solarKwpInstalled),
        solarNetMetering: Boolean(solarNetMetering),
        dgSets: dgSetsList,
        dgKvaRating: dgSetsList[0] ? Number(dgSetsList[0].kvaRating || 0) : Number(dgKvaRating || 0),
        dgDieselCostPerLitre: dgSetsList[0] ? Number(dgSetsList[0].dieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE) : Number(dgDieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE),
        dgAvgRunHoursDay: dgSetsList[0] ? Number(dgSetsList[0].avgRunHoursDay || 2) : Number(dgAvgRunHoursDay || 2),
        areaLengthM: Number(areaLengthM),
        areaWidthM: Number(areaWidthM),
        scenarioLabel: scenarioLabel.trim() || "Admin Optimized Scenario",
        notes: notes.trim() || "Admin-adjusted scenario inputs and recalculation",
      };

      const res = await fetch(`/api/admin/surveys/${surveyRecord.survey.id}/version`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(overrides),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create or update survey v2 scenario.");
      }

      onSuccess(data.surveyRecord);
      onClose();
    } catch (err: any) {
      console.error("Save v2 error:", err);
      setErrorMsg(err.message || "An unexpected error occurred while calculating v2.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Model v2 Scenario — Form Input Adjustments
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-700 uppercase">
                  v1 Baseline Preserved
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Adjust site inputs to simulate alternative commercial, sizing, and tariff configurations.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="px-6 pt-3 bg-slate-50/40 border-b border-slate-200 flex items-center justify-between gap-2 overflow-x-auto text-xs font-semibold">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setActiveTab("electrical")}
              className={`px-3.5 py-2 rounded-t-xl border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === "electrical"
                  ? "border-blue-600 text-blue-600 bg-white shadow-2xs"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              1. Electrical & Demand
            </button>
            <button
              onClick={() => setActiveTab("tariffs")}
              className={`px-3.5 py-2 rounded-t-xl border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === "tariffs"
                  ? "border-blue-600 text-blue-600 bg-white shadow-2xs"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <DollarSign className="w-3.5 h-3.5" />
              2. Tariffs & Billing
            </button>
            <button
              onClick={() => setActiveTab("solar_dg")}
              className={`px-3.5 py-2 rounded-t-xl border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === "solar_dg"
                  ? "border-blue-600 text-blue-600 bg-white shadow-2xs"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              3. Solar & DG Backup
            </button>
            <button
              onClick={() => setActiveTab("feasibility")}
              className={`px-3.5 py-2 rounded-t-xl border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === "feasibility"
                  ? "border-blue-600 text-blue-600 bg-white shadow-2xs"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              4. Civil & Space
            </button>
          </div>

          <button
            onClick={handleResetToV1}
            className="text-[11px] text-slate-500 hover:text-slate-800 flex items-center gap-1 hover:underline cursor-pointer py-1.5 px-2"
            title="Reset fields to surveyor's original v1 baseline"
          >
            <RotateCcw className="w-3 h-3" /> Reset to v1 Field Baseline
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 5-Year Payback Optimizer Guide */}
          <PaybackOptimizerGuide
            contractDemandKva={Number(contractDemandKva) || 500}
            powerFactor={Number(powerFactor) || 0.95}
            energyChargePerKwh={Number(energyChargePerKwh) || 8.5}
            demandChargePerKvaMonth={Number(demandChargePerKvaMonth) || 350}
            todEnabled={Boolean(todEnabled)}
            solarKwpInstalled={Number(solarKwpInstalled) || 0}
            dgKvaRating={Number(dgKvaRating) || 0}
            dgDieselCostPerLitre={Number(dgDieselCostPerLitre) || 92}
            onApplyOptimalInputs={(optimals) => {
              setTodEnabled(optimals.todEnabled);
              setDemandChargePerKvaMonth(optimals.demandChargePerKvaMonth);
              setDgDieselCostPerLitre(optimals.dgDieselCostPerLitre);
              setEnergyChargePerKwh(optimals.energyChargePerKwh);
            }}
          />

          {/* Tab 1: Electrical & Demand */}
          {activeTab === "electrical" && (
            <div className="space-y-6">
              <div className="bg-blue-50/60 rounded-2xl p-4 border border-blue-100 flex items-start gap-3">
                <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                <div className="text-xs text-blue-900 leading-relaxed">
                  <strong>Contract Demand Impact:</strong> In accordance with updated engineering standards, BESS minimum capacity is automatically governed by Contract Demand (minimum power = Contract Demand kW; recommended capacity = Contract Demand + 2h autonomy + 20% ageing margin).
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Contract Demand (kVA) <span className="text-blue-600 font-extrabold">*</span>
                  </label>
                  <input
                    type="number"
                    min="10"
                    step="5"
                    value={contractDemandKva}
                    onChange={(e) => setContractDemandKva(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    v1 Baseline: {v1.electrical?.contractDemandKva || 0} kVA
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Sanctioned Load (kW)
                  </label>
                  <input
                    type="number"
                    min="10"
                    step="5"
                    value={sanctionedLoadKw}
                    onChange={(e) => setSanctionedLoadKw(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    v1 Baseline: {v1.electrical?.sanctionedLoadKw || 0} kW
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Grid Connection Voltage
                  </label>
                  <select
                    value={connectionType}
                    onChange={(e) => setConnectionType(e.target.value as ConnectionType)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  >
                    <option value="HT_11KV">HT - 11 kV (Standard)</option>
                    <option value="HT_33KV">HT - 33 kV (Industrial)</option>
                    <option value="HT_66KV">HT - 66 kV (Bulk / Transmission)</option>
                    <option value="LT_415V">LT - 415 V (Low Voltage 3-Phase)</option>
                  </select>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Affects transformer & switchgear sizing
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Operating Power Factor
                  </label>
                  <input
                    type="number"
                    min="0.70"
                    max="1.00"
                    step="0.01"
                    value={powerFactor}
                    onChange={(e) => setPowerFactor(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Used to derive effective active kW from kVA
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Transformer Rating (kVA) <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={transformerKva || ""}
                    placeholder={`Auto (~${Math.round((contractDemandKva || 0) * 1.25)} kVA)`}
                    onChange={(e) => setTransformerKva(e.target.value === "" ? 0 : Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    If 0/blank, infers ~1.25× CD ({Math.round((contractDemandKva || 0) * 1.25)} kVA). v1: {v1.electrical?.transformerKva || 0} kVA
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Transformer Units
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={transformerCount}
                    onChange={(e) => setTransformerCount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Critical Loads & Autonomy */}
              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3">
                  Backup Autonomy & Critical Loads
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Required Backup Autonomy (Hours)
                    </label>
                    <input
                      type="number"
                      min="0.5"
                      max="12"
                      step="0.5"
                      value={requiredBackupHours}
                      onChange={(e) => setRequiredBackupHours(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Target duration BESS sustains critical circuits during grid failure
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Total Critical Load (kW)
                    </label>
                    <input
                      type="number"
                      min="10"
                      step="5"
                      value={totalCriticalKw}
                      onChange={(e) => setTotalCriticalKw(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      v1 Baseline: {v1.backupReq?.totalCriticalKw || 0} kW
                    </p>
                  </div>
                </div>
              </div>

              {/* Real-time sizing preview pill */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold">Estimated v2 Sizing Preview:</div>
                    <div className="text-[11px] text-slate-400">
                      Minimum: {previewMinKw} kW / {previewMinKw} kWh &nbsp;|&nbsp; Recommended: ~{previewRecKw} kW / {previewRecKwh} kWh ({requiredBackupHours} hrs + 20% margin)
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-emerald-400 font-mono font-bold bg-emerald-950/60 px-3 py-1 rounded-lg border border-emerald-800/40">
                  125kW/261kWh Template @ ₹38.50L
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Tariffs & Financial Billing */}
          {activeTab === "tariffs" && (
            <div className="space-y-6">
              <StateTariffPresetPicker
                currentTariff={{
                  energyChargePerKwh,
                  demandChargePerKvaMonth,
                  todEnabled,
                }}
                onApplyPreset={(updated) => {
                  if (updated.energyChargePerKwh !== undefined) setEnergyChargePerKwh(Number(updated.energyChargePerKwh));
                  if (updated.demandChargePerKvaMonth !== undefined) setDemandChargePerKvaMonth(Number(updated.demandChargePerKvaMonth));
                  if (updated.todEnabled !== undefined) setTodEnabled(Boolean(updated.todEnabled));
                }}
              />

              <div className="bg-emerald-50/60 rounded-2xl p-4 border border-emerald-100 flex items-start gap-3">
                <DollarSign className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <div className="text-xs text-emerald-900 leading-relaxed">
                  <strong>Financial Payback Sensitivity:</strong> Energy charges and monthly demand charges dictate annual peak shaving and time-of-day (ToD) arbitrage savings. With BESS benchmark pricing at ₹8,851/kWh storage + ₹12,320/kW PCS (₹38.50L per 125kW/261kWh unit) plus ₹13.50L fixed EMS, accurate tariff rates are critical to maintaining sub-5-year ROI.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Base Energy Charge (₹/kWh) <span className="text-blue-600 font-extrabold">*</span>
                  </label>
                  <input
                    type="number"
                    min="2"
                    step="0.1"
                    value={energyChargePerKwh}
                    onChange={(e) => setEnergyChargePerKwh(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    v1 Baseline: ₹{v1.tariff?.energyChargePerKwh || 0}/kWh
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Demand Charge (₹/kVA/Month) <span className="text-blue-600 font-extrabold">*</span>
                  </label>
                  <input
                    type="number"
                    min="50"
                    step="10"
                    value={demandChargePerKvaMonth}
                    onChange={(e) => setDemandChargePerKvaMonth(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    v1 Baseline: ₹{v1.tariff?.demandChargePerKvaMonth || 0}/kVA
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors">
                  <input
                    type="checkbox"
                    checked={todEnabled}
                    onChange={(e) => setTodEnabled(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      Enable Time-of-Day (ToD) Surcharge & Arbitrage Modeling
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Simulates charging during off-peak windows and discharging into high-tariff peak slots (typically +20% surcharge)
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Tab 3: Solar & DG Backup */}
          {activeTab === "solar_dg" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Solar PV Installed (kWp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="5"
                    value={solarKwpInstalled}
                    onChange={(e) => setSolarKwpInstalled(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    v1 Baseline: {v1.solar?.kwpInstalled || 0} kWp
                  </p>
                </div>

                <div className="flex items-center pt-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={solarNetMetering}
                      onChange={(e) => setSolarNetMetering(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                    />
                    <span className="text-xs font-bold text-slate-700">
                      Net Metering Agreement Enabled
                    </span>
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Backup Diesel Generators ({dgSetsList.length})
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Configure all generator sets to accurately model fleet fuel displacement and runtime.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newDg: DgSet = {
                        id: `dg-v2-${dgSetsList.length}-${Date.now()}`,
                        surveyId: baseline.survey?.id || "",
                        label: `DG-${dgSetsList.length + 1}`,
                        kvaRating: 100,
                        powerFactor: 0.8,
                        fuelType: "diesel",
                        autoChangeover: false,
                        avgRunHoursDay: 2,
                        dieselCostPerLitre: dgSetsList[0]?.dieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE,
                      };
                      setDgSetsList([...dgSetsList, newDg]);
                    }}
                    className="text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    + Add Generator
                  </button>
                </div>

                {dgSetsList.length === 0 ? (
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-center text-xs text-slate-500">
                    No diesel generators configured. Click "+ Add Generator" above to add one.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {dgSetsList.map((dg, idx) => {
                      const dgKw = Math.round((dg.kvaRating || 0) * (dg.powerFactor || 0.8));
                      return (
                        <div key={dg.id || idx} className="p-3.5 bg-slate-50/80 rounded-2xl border border-slate-200 space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-sm">⛽</span>
                              <input
                                type="text"
                                value={dg.label || `DG-${idx + 1}`}
                                onChange={(e) => {
                                  const updated = dgSetsList.map((d, i) => (i === idx ? { ...d, label: e.target.value } : d));
                                  setDgSetsList(updated);
                                }}
                                className="text-xs font-bold text-slate-900 bg-white border border-slate-200 rounded px-2 py-0.5"
                                title="Click to edit DG label"
                              />
                              <span className="text-[10px] font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                {dgKw} kW
                              </span>
                            </div>
                            {dgSetsList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setDgSetsList(dgSetsList.filter((_, i) => i !== idx))}
                                className="text-xs text-rose-600 hover:text-rose-700 font-semibold px-2 py-1 rounded hover:bg-rose-50 cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                                Rating (kVA)
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="10"
                                value={dg.kvaRating ?? ""}
                                onChange={(e) => {
                                  const v = e.target.value === "" ? 0 : Number(e.target.value);
                                  const updated = dgSetsList.map((d, i) => (i === idx ? { ...d, kvaRating: v } : d));
                                  setDgSetsList(updated);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                                Power Factor
                              </label>
                              <select
                                value={Number(dg.powerFactor ?? 0.8).toFixed(2)}
                                onChange={(e) => {
                                  const pf = parseFloat(e.target.value);
                                  const updated = dgSetsList.map((d, i) => (i === idx ? { ...d, powerFactor: pf } : d));
                                  setDgSetsList(updated);
                                }}
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
                              >
                                <option value="0.80">0.80 (Standard)</option>
                                <option value="0.85">0.85 (High)</option>
                                <option value="0.90">0.90 (Optimized)</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                                Avg Run (hr/day)
                              </label>
                              <input
                                type="number"
                                min="0"
                                max="24"
                                step="0.5"
                                value={dg.avgRunHoursDay ?? ""}
                                onChange={(e) => {
                                  const hrs = e.target.value === "" ? 0 : Number(e.target.value);
                                  const updated = dgSetsList.map((d, i) => (i === idx ? { ...d, avgRunHoursDay: hrs } : d));
                                  setDgSetsList(updated);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                                Diesel (₹/L)
                              </label>
                              <input
                                type="number"
                                min="50"
                                step="1"
                                value={dg.dieselCostPerLitre ?? ""}
                                onChange={(e) => {
                                  const c = e.target.value === "" ? DEFAULT_DIESEL_COST_PER_LITRE : Number(e.target.value);
                                  const updated = dgSetsList.map((d, i) => (i === idx ? { ...d, dieselCostPerLitre: c } : d));
                                  setDgSetsList(updated);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 4: Feasibility Space */}
          {activeTab === "feasibility" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Available Length (meters)
                  </label>
                  <input
                    type="number"
                    min="2"
                    step="0.5"
                    value={areaLengthM}
                    onChange={(e) => setAreaLengthM(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Available Width (meters)
                  </label>
                  <input
                    type="number"
                    min="2"
                    step="0.5"
                    value={areaWidthM}
                    onChange={(e) => setAreaWidthM(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Calculated Usable Area:</span>
                <span className="font-mono font-bold text-slate-900">
                  {calculatedAreaM2.toFixed(1)} m² ({calculatedAreaSqFt.toFixed(0)} sq.ft)
                </span>
              </div>
            </div>
          )}

          {/* Scenario Details & Justification (Always Visible) */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Scenario Audit & Justification
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Scenario Label
                </label>
                <input
                  type="text"
                  value={scenarioLabel}
                  onChange={(e) => setScenarioLabel(e.target.value)}
                  placeholder="e.g. Admin Optimized: Commercial Sizing v2"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Scenario Notes / Rationale
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Tuned Contract Demand and tariff to simulate 4.8yr payback"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveV2}
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 transition-all shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Computing Engine v2...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Save & Recalculate Scenario (v2)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
