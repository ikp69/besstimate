import React from "react";

interface StatusBadgeProps {
  status: "draft" | "submitted" | "reviewed" | string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className={`status-badge status-${status}`}>
      {status}
    </span>
  );
}

interface VerdictBadgeProps {
  verdict: "green" | "amber" | "red";
  label?: string;
  size?: "sm" | "md";
}

const verdictLabels: Record<string, string> = {
  green: "Feasible",
  amber: "Conditional",
  red: "Not Feasible",
};

export function VerdictBadge({ verdict, label, size = "md" }: VerdictBadgeProps) {
  const sizeClass = size === "sm" ? "text-xs px-2.5 py-1" : "text-sm px-3.5 py-1.5";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-semibold verdict-${verdict} ${sizeClass}`}>
      <span
        className={`w-2 h-2 rounded-full ${
          verdict === "green"
            ? "bg-verdict-green"
            : verdict === "amber"
              ? "bg-verdict-amber"
              : "bg-verdict-red"
        }`}
      />
      {label || verdictLabels[verdict]}
    </span>
  );
}
