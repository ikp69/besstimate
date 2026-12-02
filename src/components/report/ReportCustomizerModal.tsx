"use client";

import React, { useState } from "react";
import {
  ReportSectionConfig,
  ReportSectionKey,
  ExcelAttachmentConfig,
  ReportLayoutConfig,
} from "@/lib/types";
import {
  X,
  Layers,
  GripVertical,
  ChevronUp,
  ChevronDown,
  CheckSquare,
  Square,
  FileSpreadsheet,
  Eye,
  Printer,
  RotateCcw,
  Sparkles,
} from "lucide-react";

export const DEFAULT_REPORT_SECTIONS: ReportSectionConfig[] = [
  {
    key: "1.1_overview",
    title: "1.1 Facility & Institutional Overview",
    subtitle: "Sanctioned demand, critical loads, utility tariffs, and site profile.",
    enabled: true,
    order: 1,
  },
  {
    key: "1.1b_electricity_bill_analysis",
    title: "1.1b Utility Electricity Bill & Daily Load Profile Analysis",
    subtitle: "Historical electricity bill breakdown, daily kWh units, continuous load, and idle demand waste.",
    enabled: true,
    order: 1.5,
  },
  {
    key: "1.2_feasibility",
    title: "1.2 Technical Feasibility & Transformer Headroom",
    subtitle: "Substation clearance, crane access, and transformer limits.",
    enabled: true,
    order: 2,
  },
  {
    key: "1.3_value_streams",
    title: "1.3 Multi-Use Value Streams & Energy Accounting",
    subtitle: "Daily solar capture, demand shaving window, and DG displacement.",
    enabled: true,
    order: 3,
  },
  {
    key: "2.0_viability_verdict",
    title: "2.0 Viability Verdict & Commercial Financials",
    subtitle: "RAG rating, net payback, IRR, and 10-year project profitability.",
    enabled: true,
    order: 4,
  },
  {
    key: "2.1_financing_affordability",
    title: "2.1 5-Year Customer Financing & Affordability",
    subtitle: "Bankable EMI, Test A monthly outflow, Test B 5-year recovery & 60-month schedule.",
    enabled: true,
    order: 4.5,
  },
  {
    key: "3.0_sizing_options",
    title: "3.0 BESS Sizing Architecture & Packages",
    subtitle: "Minimum, Recommended & Extended packages with truthful autonomy.",
    enabled: true,
    order: 5,
  },
  {
    key: "3.1_scenarios_matrix",
    title: "3.1 Multi-Application Scenario Library (10 Scenarios)",
    subtitle: "Technical feasibility, battery duration, and commercial returns across 10 canonical use cases.",
    enabled: true,
    order: 6,
  },
  {
    key: "4.0_bom_schedule",
    title: "4.0 Bill of Materials (BOM) & Equipment Specifications",
    subtitle: "Itemized tier-1 hardware, enclosures, BMS/EMS, and EPC deliverables.",
    enabled: false,
    order: 7,
  },
  {
    key: "5.0_formulas_methodology",
    title: "5.0 Mathematical Formulas & Calculation Methodology",
    subtitle: "Transparent mathematical proofs, derating factors, and DCF equations.",
    enabled: true,
    order: 8,
  },
  {
    key: "6.0_excel_attachment",
    title: "6.0 Attached Smart Meter Interval Data Sheet",
    subtitle: "Horizontal landscape raw interval traces and bill records.",
    enabled: true,
    order: 9,
  },
  {
    key: "7.0_assumptions_table",
    title: "7.0 Engineering Parameters & Financial Benchmarks",
    subtitle: "DoD, RTE, degradation rate, O&M, and cost per kWh benchmarks.",
    enabled: true,
    order: 10,
  },
  {
    key: "8.0_engineering_decision",
    title: "8.0 Supervisory Validation & Engineering Sign-Off",
    subtitle: "Lead electrical engineer review, approval status, and certification stamp.",
    enabled: true,
    order: 11,
  },
];

export const DEFAULT_EXCEL_ATTACHMENT: ExcelAttachmentConfig = {
  enabled: true,
  title: "Authoritative Smart Meter 15-Minute Load Trace",
  fileName: "Substation_Smart_Meter_Interval_Data.xlsx",
  sourceType: "interval_readings",
  orientation: "landscape",
  maxRowsToPrint: 50,
  includeCalculatedColumns: true,
  customNotes: "Audited from Three-Phase HT Smart TOD Energy Meter at Main Substation.",
};

interface ReportCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ReportLayoutConfig;
  onSaveConfig: (updated: ReportLayoutConfig) => void;
  onOpenLivePreview: () => void;
  onPrintNow: () => void;
}

export function ReportCustomizerModal({
  isOpen,
  onClose,
  config,
  onSaveConfig,
  onOpenLivePreview,
  onPrintNow,
}: ReportCustomizerModalProps) {
  const [sections, setSections] = useState<ReportSectionConfig[]>(
    config.sections.length > 0 ? config.sections : DEFAULT_REPORT_SECTIONS
  );
  const [excelAttachment, setExcelAttachment] = useState<ExcelAttachmentConfig>(
    config.excelAttachment || DEFAULT_EXCEL_ATTACHMENT
  );

  if (!isOpen) return null;

  const handleToggleSection = (key: ReportSectionKey) => {
    setSections((prev) =>
      prev.map((s) => (s.key === key ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    setSections((prev) => {
      const copy = [...prev];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy.map((s, i) => ({ ...s, order: i + 1 }));
    });
  };

  const handleMoveDown = (index: number) => {
    if (index === sections.length - 1) return;
    setSections((prev) => {
      const copy = [...prev];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy.map((s, i) => ({ ...s, order: i + 1 }));
    });
  };

  const handleResetDefault = () => {
    setSections(DEFAULT_REPORT_SECTIONS);
    setExcelAttachment(DEFAULT_EXCEL_ATTACHMENT);
  };

  const handleSaveAndApply = () => {
    onSaveConfig({
      ...config,
      sections,
      excelAttachment,
      updatedAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                <span>Customize Customer PDF Report</span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                  Admin Layout Controls
                </span>
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Toggle sections, re-order the printing sequence, and configure horizontal spreadsheet attachments.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Section 1: Section Order & Toggles */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <strong className="text-sm font-bold text-slate-900 block">
                  1. Report Sections & Printing Sequence
                </strong>
                <span className="text-slate-500 text-[11px]">
                  Use the Up / Down arrows to change the order sections will appear in the customer PDF.
                </span>
              </div>
              <button
                type="button"
                onClick={handleResetDefault}
                className="text-blue-600 hover:text-blue-700 font-bold text-[11px] flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default Order</span>
              </button>
            </div>

            <div className="space-y-2">
              {sections.map((sec, idx) => (
                <div
                  key={sec.key}
                  className={`p-3 rounded-xl border flex items-center justify-between transition-all ${
                    sec.enabled
                      ? "bg-white border-slate-200 shadow-2xs hover:border-blue-300"
                      : "bg-slate-50/60 border-slate-200/60 opacity-60"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleSection(sec.key)}
                      className="text-blue-600 hover:text-blue-700"
                    >
                      {sec.enabled ? (
                        <CheckSquare className="w-5 h-5 text-blue-600 fill-blue-50" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400" />
                      )}
                    </button>

                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 font-mono font-bold text-xs flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <div>
                        <strong className="text-slate-900 text-xs block font-bold">
                          {sec.title}
                        </strong>
                        <span className="text-[11px] text-slate-500 block">
                          {sec.subtitle}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveUp(idx)}
                      disabled={idx === 0}
                      className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
                      title="Move Up in Report"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveDown(idx)}
                      disabled={idx === sections.length - 1}
                      className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
                      title="Move Down in Report"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: Attached Excel / Raw Data Sheet Configuration */}
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div>
                <strong className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>2. Attached Spreadsheet / Smart Meter Data Configuration</span>
                </strong>
                <span className="text-slate-500 text-[11px]">
                  Configures the appendix table to be printed in dedicated horizontal (landscape) orientation.
                </span>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={excelAttachment.enabled}
                  onChange={(e) =>
                    setExcelAttachment((prev) => ({
                      ...prev,
                      enabled: e.target.checked,
                    }))
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                <span className="ml-2 text-xs font-bold text-slate-700">
                  {excelAttachment.enabled ? "Attached" : "Omit"}
                </span>
              </label>
            </div>

            {excelAttachment.enabled && (
              <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Attachment Title
                    </label>
                    <input
                      type="text"
                      value={excelAttachment.title}
                      onChange={(e) =>
                        setExcelAttachment((prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-medium text-xs focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Print Orientation
                    </label>
                    <div className="flex items-center gap-3 pt-1">
                      <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-800">
                        <input
                          type="radio"
                          name="orientation"
                          value="landscape"
                          checked={excelAttachment.orientation === "landscape"}
                          onChange={() =>
                            setExcelAttachment((prev) => ({
                              ...prev,
                              orientation: "landscape",
                            }))
                          }
                          className="text-emerald-600"
                        />
                        <span>Horizontal (Landscape - Recommended)</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-slate-600">
                        <input
                          type="radio"
                          name="orientation"
                          value="portrait"
                          checked={excelAttachment.orientation === "portrait"}
                          onChange={() =>
                            setExcelAttachment((prev) => ({
                              ...prev,
                              orientation: "portrait",
                            }))
                          }
                          className="text-emerald-600"
                        />
                        <span>Vertical (Portrait)</span>
                      </label>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Max Rows to Print
                    </label>
                    <select
                      value={excelAttachment.maxRowsToPrint}
                      onChange={(e) =>
                        setExcelAttachment((prev) => ({
                          ...prev,
                          maxRowsToPrint: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-medium text-xs focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value={25}>25 Key Time Slices</option>
                      <option value={50}>50 Peak & Valley Records</option>
                      <option value={96}>Full 24-Hour Day (96 Intervals)</option>
                      <option value={200}>Extended Multi-Day Audit (200 Intervals)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Data Quality Footnote
                    </label>
                    <input
                      type="text"
                      value={excelAttachment.customNotes || ""}
                      onChange={(e) =>
                        setExcelAttachment((prev) => ({
                          ...prev,
                          customNotes: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-medium text-xs focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-200 transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSaveConfig({
                  ...config,
                  sections,
                  excelAttachment,
                  updatedAt: new Date().toISOString(),
                });
                onOpenLivePreview();
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-white text-slate-900 border border-slate-300 hover:bg-slate-100 flex items-center gap-1.5 shadow-2xs transition-all"
            >
              <Eye className="w-3.5 h-3.5 text-blue-600" />
              <span>Live Print Preview</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAndApply}
              className="px-5 py-2 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-500 text-white shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Apply & Save Report Settings</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
