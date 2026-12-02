"use client";

import React, { useState } from "react";
import {
  Sliders,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  RotateCcw,
  User,
  Clock,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Zap,
} from "lucide-react";
import type { SurveyRecord } from "@/lib/survey-context";
import { FormattedDate } from "@/components/besstimate/FormattedDate";
import { AdminEditSurveyModal } from "./AdminEditSurveyModal";

interface SurveyVersionControlProps {
  surveyRecord: SurveyRecord;
  currentUser?: any;
  onVersionSwitched?: (newActiveVersion: "v1" | "v2", updatedRecord: SurveyRecord) => void;
  onRecordUpdated?: (updatedRecord: SurveyRecord) => void;
  // If provided, controls local viewing version without necessarily saving to database
  selectedViewVersion?: "v1" | "v2";
  onSelectViewVersion?: (v: "v1" | "v2") => void;
}

export function SurveyVersionControl({
  surveyRecord,
  currentUser,
  onVersionSwitched,
  onRecordUpdated,
  selectedViewVersion,
  onSelectViewVersion,
}: SurveyVersionControlProps) {
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [showDiff, setShowDiff] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const isAdmin = currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN";

  const versionsMeta = surveyRecord.versions;
  const activeVersion = versionsMeta?.activeVersion || "v1";
  const currentView = selectedViewVersion || activeVersion;

  const v1Snapshot = versionsMeta?.v1;
  const v2Snapshot = versionsMeta?.v2;
  const hasV2 = Boolean(v2Snapshot);

  // Extract v1 and v2 records for diff comparison
  const v1Rec = v1Snapshot?.surveyRecord || surveyRecord;
  const v2Rec = v2Snapshot?.surveyRecord;

  const handleSwitchVersion = async (targetVersion: "v1" | "v2") => {
    if (targetVersion === currentView && targetVersion === activeVersion) return;

    if (onSelectViewVersion) {
      onSelectViewVersion(targetVersion);
    }

    if (isAdmin) {
      try {
        setIsSwitching(true);
        const res = await fetch(`/api/admin/surveys/${surveyRecord.survey.id}/version`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ activeVersion: targetVersion }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          if (onVersionSwitched) {
            onVersionSwitched(targetVersion, data.surveyRecord);
          }
          if (onRecordUpdated) {
            onRecordUpdated(data.surveyRecord);
          }
        }
      } catch (err) {
        console.error("Error switching survey active version:", err);
      } finally {
        setIsSwitching(false);
      }
    }
  };

  const handleResetV2 = async () => {
    if (!confirm("Are you sure you want to discard the v2 Admin Scenario and revert to pure v1 Field Baseline?")) {
      return;
    }

    try {
      setIsResetting(true);
      const res = await fetch(`/api/admin/surveys/${surveyRecord.survey.id}/version`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (onSelectViewVersion) {
          onSelectViewVersion("v1");
        }
        if (onVersionSwitched) {
          onVersionSwitched("v1", data.surveyRecord);
        }
        if (onRecordUpdated) {
          onRecordUpdated(data.surveyRecord);
        }
      }
    } catch (err) {
      console.error("Error resetting v2:", err);
    } finally {
      setIsResetting(false);
    }
  };

  // Helper values for comparison table
  const v1CD = v1Rec.electrical?.contractDemandKva || 0;
  const v2CD = v2Rec?.electrical?.contractDemandKva || 0;

  const v1BackupHrs = v1Rec.backupReq?.requiredBackupHours || 3;
  const v2BackupHrs = v2Rec?.backupReq?.requiredBackupHours || 3;

  const v1Tariff = v1Rec.tariff?.energyChargePerKwh || 0;
  const v2Tariff = v2Rec?.tariff?.energyChargePerKwh || 0;

  const getSizingOptions = (rec: any) => {
    if (!rec?.sizing) return [];
    if (Array.isArray(rec.sizing)) return rec.sizing;
    if (Array.isArray(rec.sizing.options)) return rec.sizing.options;
    return [];
  };

  const v1Options = getSizingOptions(v1Rec);
  const v2Options = getSizingOptions(v2Rec);
  const v1RecOpt = v1Options.find((o: any) => o.optionType === "recommended") || v1Options[1] || v1Options[0];
  const v2RecOpt = v2Options.find((o: any) => o.optionType === "recommended") || v2Options[1] || v2Options[0];

  const v1Kw = v1RecOpt?.powerKw || 0;
  const v2Kw = v2RecOpt?.powerKw || 0;

  const v1Kwh = v1RecOpt?.energyKwh || 0;
  const v2Kwh = v2RecOpt?.energyKwh || 0;

  const v1CapexLakhs = v1RecOpt?.financials?.totalCapexLakhs || 0;
  const v2CapexLakhs = v2RecOpt?.financials?.totalCapexLakhs || 0;

  const v1Payback = v1RecOpt?.financials?.simplePaybackYears || 0;
  const v2Payback = v2RecOpt?.financials?.simplePaybackYears || 0;

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3.5 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Version Pills */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1">
              Scenario:
            </span>

            {/* v1 Pill */}
            <button
              onClick={() => handleSwitchVersion("v1")}
              disabled={isSwitching}
              className={`group px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer border ${
                currentView === "v1"
                  ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <div
                className={`w-2 h-2 rounded-full ${
                  currentView === "v1" ? "bg-emerald-400" : "bg-slate-400"
                }`}
              />
              <span>v1: Field Baseline</span>
              {activeVersion === "v1" && (
                <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300">
                  Active
                </span>
              )}
            </button>

            {/* v2 Pill (or Add v2 Trigger) */}
            {hasV2 ? (
              <button
                onClick={() => handleSwitchVersion("v2")}
                disabled={isSwitching}
                className={`group px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer border ${
                  currentView === "v2"
                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                    : "bg-blue-50/60 text-blue-700 border-blue-200 hover:bg-blue-100 hover:text-blue-900"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>v2: Admin Optimized</span>
                {activeVersion === "v2" && (
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase bg-white/20 text-white">
                    Active
                  </span>
                )}
              </button>
            ) : (
              isAdmin && (
                <button
                  onClick={() => setIsEditModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border border-dashed border-blue-300 text-blue-600 hover:bg-blue-50 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>+ Model v2 Scenario</span>
                </button>
              )
            )}
          </div>

          {/* Action Tools */}
          <div className="flex items-center gap-2">
            {hasV2 && (
              <button
                onClick={() => setShowDiff(!showDiff)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                  showDiff
                    ? "bg-slate-100 border-slate-300 text-slate-800"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>Side-by-Side Diff</span>
                {showDiff ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            )}

            {isAdmin && (
              <button
                onClick={() => setIsEditModalOpen(true)}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs hover:shadow-xs transition-all cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>{hasV2 ? "Edit v2 Scenario" : "Model v2 Scenario"}</span>
              </button>
            )}

            {isAdmin && hasV2 && (
              <button
                onClick={handleResetV2}
                disabled={isResetting}
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                title="Discard v2 and reset to pure v1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Context metadata badge */}
        <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between text-[11px] text-slate-500 gap-2">
          <div className="flex items-center gap-2">
            <span>Viewing:</span>
            <strong className="text-slate-800">
              {currentView === "v2"
                ? v2Snapshot?.label || "Admin Optimized Scenario (v2)"
                : v1Snapshot?.label || "Field Submission Baseline (v1)"}
            </strong>
            <span className="text-slate-300">•</span>
            <span>Created by:</span>
            <span className="text-slate-700 font-medium">
              {currentView === "v2" ? v2Snapshot?.authorName || "Admin" : v1Snapshot?.authorName || "Surveyor"}
            </span>
          </div>

          <div className="flex items-center gap-2 text-slate-400">
            <Clock className="w-3 h-3" />
            <FormattedDate
              date={currentView === "v2" ? v2Snapshot?.createdAt : v1Snapshot?.createdAt}
            />
          </div>
        </div>

        {/* Collapsible Side-by-Side Diff Table */}
        {showDiff && hasV2 && v2Rec && (
          <div className="mt-4 pt-4 border-t border-slate-200 animate-in fade-in duration-150">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <span>Side-by-Side Scenario Impact (v1 Field vs v2 Admin)</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-blue-50 text-blue-700 font-mono">
                  Template: 125kW/261kWh @ ₹38.50L
                </span>
              </h4>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="py-2.5 px-3">Parameter</th>
                    <th className="py-2.5 px-3 bg-slate-100/50">v1 Field Baseline</th>
                    <th className="py-2.5 px-3 bg-blue-50/60 text-blue-900">v2 Admin Model</th>
                    <th className="py-2.5 px-3">Variance / Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {/* Contract Demand */}
                  <tr>
                    <td className="py-2 px-3 text-slate-700 font-semibold">Contract Demand (kVA)</td>
                    <td className="py-2 px-3 font-mono text-slate-600">{v1CD} kVA</td>
                    <td className="py-2 px-3 font-mono font-bold text-blue-700 bg-blue-50/30">{v2CD} kVA</td>
                    <td className="py-2 px-3 text-[11px]">
                      {v2CD !== v1CD ? (
                        <span className="text-blue-600 font-semibold">
                          {v2CD > v1CD ? `+${v2CD - v1CD}` : v2CD - v1CD} kVA
                        </span>
                      ) : (
                        <span className="text-slate-400">Unchanged</span>
                      )}
                    </td>
                  </tr>

                  {/* Required Backup Autonomy */}
                  <tr>
                    <td className="py-2 px-3 text-slate-700 font-semibold">Backup Autonomy Target</td>
                    <td className="py-2 px-3 font-mono text-slate-600">{v1BackupHrs} hrs</td>
                    <td className="py-2 px-3 font-mono font-bold text-blue-700 bg-blue-50/30">{v2BackupHrs} hrs</td>
                    <td className="py-2 px-3 text-[11px]">
                      {v2BackupHrs !== v1BackupHrs ? (
                        <span className="text-purple-600 font-semibold">
                          {v2BackupHrs > v1BackupHrs ? `+${v2BackupHrs - v1BackupHrs}` : v2BackupHrs - v1BackupHrs} hrs
                        </span>
                      ) : (
                        <span className="text-slate-400">Unchanged</span>
                      )}
                    </td>
                  </tr>

                  {/* Energy Tariff */}
                  <tr>
                    <td className="py-2 px-3 text-slate-700 font-semibold">Energy Charge Rate</td>
                    <td className="py-2 px-3 font-mono text-slate-600">₹{v1Tariff}/kWh</td>
                    <td className="py-2 px-3 font-mono font-bold text-blue-700 bg-blue-50/30">₹{v2Tariff}/kWh</td>
                    <td className="py-2 px-3 text-[11px]">
                      {v2Tariff !== v1Tariff ? (
                        <span className="text-emerald-600 font-semibold">
                          {v2Tariff > v1Tariff ? `+₹${(v2Tariff - v1Tariff).toFixed(2)}` : `₹${(v2Tariff - v1Tariff).toFixed(2)}`}
                        </span>
                      ) : (
                        <span className="text-slate-400">Unchanged</span>
                      )}
                    </td>
                  </tr>

                  {/* Recommended BESS Power */}
                  <tr className="bg-slate-50/30">
                    <td className="py-2 px-3 text-slate-800 font-bold">Recommended BESS Power</td>
                    <td className="py-2 px-3 font-mono text-slate-700">{v1Kw} kW</td>
                    <td className="py-2 px-3 font-mono font-bold text-blue-700 bg-blue-50/50">{v2Kw} kW</td>
                    <td className="py-2 px-3 text-[11px]">
                      {v2Kw !== v1Kw ? (
                        <span className="font-bold text-blue-600">
                          {v2Kw > v1Kw ? `+${v2Kw - v1Kw}` : v2Kw - v1Kw} kW
                        </span>
                      ) : (
                        <span className="text-slate-400">Identical</span>
                      )}
                    </td>
                  </tr>

                  {/* Recommended BESS Energy */}
                  <tr className="bg-slate-50/30">
                    <td className="py-2 px-3 text-slate-800 font-bold">Recommended BESS Energy</td>
                    <td className="py-2 px-3 font-mono text-slate-700">{v1Kwh} kWh</td>
                    <td className="py-2 px-3 font-mono font-bold text-blue-700 bg-blue-50/50">{v2Kwh} kWh</td>
                    <td className="py-2 px-3 text-[11px]">
                      {v2Kwh !== v1Kwh ? (
                        <span className="font-bold text-blue-600">
                          {v2Kwh > v1Kwh ? `+${v2Kwh - v1Kwh}` : v2Kwh - v1Kwh} kWh
                        </span>
                      ) : (
                        <span className="text-slate-400">Identical</span>
                      )}
                    </td>
                  </tr>

                  {/* Turnkey Estimated CAPEX */}
                  <tr>
                    <td className="py-2 px-3 text-slate-700 font-semibold">Estimated Turnkey CAPEX</td>
                    <td className="py-2 px-3 font-mono text-slate-600">
                      ₹{v1CapexLakhs.toFixed(1)} L ({((v1CapexLakhs) / 100).toFixed(2)} Cr)
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-blue-700 bg-blue-50/30">
                      ₹{v2CapexLakhs.toFixed(1)} L ({((v2CapexLakhs) / 100).toFixed(2)} Cr)
                    </td>
                    <td className="py-2 px-3 text-[11px]">
                      {v2CapexLakhs !== v1CapexLakhs ? (
                        <span className={v2CapexLakhs < v1CapexLakhs ? "text-emerald-600 font-bold" : "text-amber-600 font-bold"}>
                          {v2CapexLakhs > v1CapexLakhs ? `+₹${(v2CapexLakhs - v1CapexLakhs).toFixed(1)}L` : `-₹${Math.abs(v2CapexLakhs - v1CapexLakhs).toFixed(1)}L`}
                        </span>
                      ) : (
                        <span className="text-slate-400">Identical</span>
                      )}
                    </td>
                  </tr>

                  {/* Payback Period */}
                  <tr>
                    <td className="py-2 px-3 text-slate-800 font-bold">Simple Payback Period</td>
                    <td className="py-2 px-3 font-mono text-slate-700">
                      {v1Payback > 0 ? `${v1Payback.toFixed(1)} yrs` : "N/A"}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold bg-blue-50/30">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold ${
                          v2Payback > 0 && v2Payback <= 5.0
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : "text-blue-700"
                        }`}
                      >
                        {v2Payback > 0 ? `${v2Payback.toFixed(1)} yrs` : "N/A"}
                        {v2Payback > 0 && v2Payback <= 5.0 && " (Sub-5yr Target Met ✓)"}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-[11px]">
                      {v2Payback !== v1Payback && v1Payback > 0 && v2Payback > 0 ? (
                        <span className={v2Payback < v1Payback ? "text-emerald-600 font-bold" : "text-amber-600 font-bold"}>
                          {v2Payback < v1Payback ? `-${(v1Payback - v2Payback).toFixed(1)} yrs` : `+${(v2Payback - v1Payback).toFixed(1)} yrs`}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Admin Edit Modal */}
      {isEditModalOpen && (
        <AdminEditSurveyModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          surveyRecord={surveyRecord}
          onSuccess={(updatedRecord) => {
            if (onSelectViewVersion) {
              onSelectViewVersion("v2");
            }
            if (onVersionSwitched) {
              onVersionSwitched("v2", updatedRecord);
            }
            if (onRecordUpdated) {
              onRecordUpdated(updatedRecord);
            }
          }}
        />
      )}
    </>
  );
}
