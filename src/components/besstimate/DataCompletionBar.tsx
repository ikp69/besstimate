"use client";

import React from "react";
import { WIZARD_STEPS } from "@/lib/types";
import type { StepStatus } from "@/lib/survey-context";

interface DataCompletionBarProps {
  stepStatuses: Record<string, StepStatus>;
  completionPct: number;
}

const statusIcons: Record<StepStatus, { icon: string; colorClass: string }> = {
  complete: { icon: "✓", colorClass: "text-verdict-green" },
  partial: { icon: "!", colorClass: "text-verdict-amber" },
  empty: { icon: "—", colorClass: "text-surface-400" },
};

export function DataCompletionBar({ stepStatuses, completionPct }: DataCompletionBarProps) {
  // Exclude summary step from display
  const displaySteps = WIZARD_STEPS.filter((s) => s.slug !== "summary");

  return (
    <div className="section-card p-4 mb-5">
      <div className="flex justify-between items-center mb-3">
        <span className="text-xs font-bold text-surface-600 uppercase tracking-wider">
          Data Completion
        </span>
        <span className="text-sm font-bold text-surface-900 font-mono">
          {completionPct}%
        </span>
      </div>
      <div className="progress-bar mb-4">
        <div className="progress-fill" style={{ width: `${completionPct}%` }} />
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs">
        {displaySteps.map((step) => {
          const status = stepStatuses[step.slug] || "empty";
          const { icon, colorClass } = statusIcons[status];
          return (
            <div key={step.slug} className="flex items-center gap-1.5">
              <span className={`font-bold ${colorClass}`}>{icon}</span>
              <span className="text-surface-600 truncate">{step.shortTitle}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
