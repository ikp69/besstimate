"use client";

import React from "react";
import Link from "next/link";
import { BillDeskAnalysisView } from "@/components/survey/BillDeskAnalysisView";
import { ArrowLeft } from "lucide-react";

export default function BillAnalyzerPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans p-4 sm:p-6 lg:p-8">
      {/* Top Navbar */}
      <div className="max-w-6xl mx-auto mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-brand-brightblue border border-blue-200">
            C&I Sizing Protocol
          </span>
        </div>
      </div>

      <BillDeskAnalysisView />
    </div>
  );
}
