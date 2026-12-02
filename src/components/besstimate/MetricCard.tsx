import React from "react";

interface MetricCardProps {
  label: string;
  value: string | number;
  unit?: string;
  trend?: "up" | "down" | "neutral";
  color?: "blue" | "green" | "amber" | "red" | "purple" | "default";
}

const colorMap: Record<string, string> = {
  blue: "border-l-4 border-l-brand-brightblue",
  green: "border-l-4 border-l-verdict-green",
  amber: "border-l-4 border-l-verdict-amber",
  red: "border-l-4 border-l-verdict-red",
  purple: "border-l-4 border-l-purple-600",
  default: "",
};

export function MetricCard({ label, value, unit, color = "default" }: MetricCardProps) {
  return (
    <div className={`metric-card ${colorMap[color] || ""}`}>
      <div className="flex items-baseline gap-1">
        <span className="metric-value">{value}</span>
        {unit && <span className="metric-unit">{unit}</span>}
      </div>
      <div className="metric-label">{label}</div>
    </div>
  );
}

interface MetricGridProps {
  children: React.ReactNode;
  columns?: 2 | 3 | 4;
}

export function MetricGrid({ children, columns = 3 }: MetricGridProps) {
  const colClass =
    columns === 2
      ? "grid-cols-2"
      : columns === 4
        ? "grid-cols-2 md:grid-cols-4"
        : "grid-cols-2 md:grid-cols-3";

  return <div className={`grid ${colClass} gap-3 mb-5`}>{children}</div>;
}
