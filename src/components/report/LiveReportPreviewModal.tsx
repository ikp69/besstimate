"use client";

import React, { useState, useRef } from "react";
import {
  X,
  Printer,
  ZoomIn,
  ZoomOut,
  FileText,
  ChevronDown,
  Layers,
} from "lucide-react";
import { ReportLayoutConfig } from "@/lib/types";

interface LiveReportPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ReportLayoutConfig;
  institutionName: string;
  totalPages?: number;
  onTriggerPrint: () => void;
  children: React.ReactNode;
}

/**
 * ReportPageSheet
 * Represents a single A4/Letter physical sheet in the multi-page preview.
 */
export function ReportPageSheet({
  pageNumber,
  totalPages,
  title,
  subtitle,
  institutionName,
  dateStr,
  children,
}: {
  pageNumber: number;
  totalPages: number;
  title?: string;
  subtitle?: string;
  institutionName?: string;
  dateStr?: string;
  children: React.ReactNode;
}) {
  const displayDate =
    dateStr ||
    new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  return (
    <div
      id={`preview-page-${pageNumber}`}
      className={`w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 p-8 sm:p-10 text-slate-900 min-h-[1100px] flex flex-col justify-between relative mb-8 transition-all print:mb-0 print:min-h-0 print:border-none print:shadow-none print:p-0 print:rounded-none print:block print:w-full print:max-w-none ${
        pageNumber > 1 ? "print:break-before-page" : ""
      }`}
    >
      {/* Running Header */}
      <div>
        <div className="flex items-center justify-between pb-3 mb-6 border-b-2 border-slate-900 text-xs text-slate-500 font-mono">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-slate-900 tracking-tight">Lith-On BESStimate</span>
            <span className="text-slate-300">•</span>
            <span className="text-slate-700 truncate max-w-md font-sans font-bold">
              {institutionName || "Site Project"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {title && (
              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-bold text-[10px] border border-blue-200">
                {title}
              </span>
            )}
            <span className="text-slate-400">{displayDate}</span>
          </div>
        </div>

        {/* Page Sheet Main Body */}
        <div className="space-y-6">{children}</div>
      </div>

      {/* Running Footer */}
      <div className="flex items-center justify-between pt-4 mt-auto border-t border-slate-200 text-[10px] text-slate-400 font-mono">
        <span className="truncate max-w-md">
          Certified Technical & Commercial Audit Proposal • Lith-On Energy
        </span>
        <span className="font-bold text-slate-600">
          Page {pageNumber} of {totalPages}
        </span>
      </div>
    </div>
  );
}

/**
 * LiveReportPreviewModal
 * Multi-page interactive WYSIWYG modal rendering realistic, distinct A4 document sheets.
 */
export function LiveReportPreviewModal({
  isOpen,
  onClose,
  config,
  institutionName,
  totalPages = 8,
  onTriggerPrint,
  children,
}: LiveReportPreviewModalProps) {
  const [zoomLevel, setZoomLevel] = useState<number>(85); // Default 85% view
  const previewContainerRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(prev + 15, 125));
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(prev - 15, 50));
  const handleResetZoom = () => setZoomLevel(85);

  const scrollToPage = (pageNum: number) => {
    const el = document.getElementById(`preview-page-${pageNum}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex flex-col overflow-hidden animate-in fade-in duration-200 print:hidden">
      {/* Top Floating Toolbar */}
      <header className="h-16 px-6 bg-slate-900 border-b border-slate-800 text-white flex items-center justify-between shrink-0 shadow-lg print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-sm">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <span>Customer PDF Document Print Preview</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-400/30">
                Multi-Page A4 Edition
              </span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {institutionName} • {totalPages} Detailed Pages
              {config.selectedScenarioIds && config.selectedScenarioIds.length > 0
                ? ` • ${config.selectedScenarioIds.length} Promoted Scenarios`
                : ""}
            </p>
          </div>
        </div>

        {/* Zoom, Page Jump & Print Controls */}
        <div className="flex items-center gap-3">
          {/* Quick Page Jump Selector */}
          <div className="hidden md:flex items-center gap-1.5 bg-slate-800 px-2.5 py-1 rounded-xl border border-slate-700 text-xs">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-400 text-[11px]">Jump to:</span>
            <select
              aria-label="Jump to preview page"
              onChange={(e) => scrollToPage(Number(e.target.value))}
              className="bg-transparent text-white font-bold text-xs focus:outline-none cursor-pointer"
            >
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <option key={p} value={p} className="bg-slate-900 text-white">
                  Page {p}
                </option>
              ))}
            </select>
          </div>

          {/* Zoom Buttons */}
          <div className="flex items-center gap-1.5 bg-slate-800 px-2 py-1 rounded-xl border border-slate-700">
            <button
              type="button"
              onClick={handleZoomOut}
              className="p-1 rounded text-slate-400 hover:text-white transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span
              onClick={handleResetZoom}
              className="text-xs font-mono font-bold text-slate-200 w-12 text-center cursor-pointer hover:text-blue-400"
              title="Click to Reset (85%)"
            >
              {zoomLevel}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              className="p-1 rounded text-slate-400 hover:text-white transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* Print Trigger */}
          <button
            type="button"
            onClick={onTriggerPrint}
            className="px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-500 text-white shadow-md flex items-center gap-2 transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print All {totalPages} Pages as PDF</span>
          </button>

          {/* Close */}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Multi-Page Canvas Area */}
      <div
        ref={previewContainerRef}
        className="flex-1 overflow-auto bg-slate-950/70 p-6 sm:p-10 flex flex-col items-center print:bg-white print:p-0 print:overflow-visible print:block print:h-auto print:w-full print:m-0 print-preview-scroll-container"
      >
        <div
          style={{
            transform: `scale(${zoomLevel / 100})`,
            transformOrigin: "top center",
            transition: "transform 0.15s ease-out",
          }}
          className="w-full flex flex-col items-center print-preview-scale-wrapper print:transform-none print:block print:w-full"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
