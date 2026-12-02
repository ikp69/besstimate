"use client";

import React from "react";

interface ToggleSwitchProps {
  label: string;
  icon?: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  description?: string;
  size?: "default" | "large";
}

export function ToggleSwitch({
  label,
  icon,
  checked,
  onChange,
  description,
  size = "default",
}: ToggleSwitchProps) {
  const isLarge = size === "large";

  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`flex items-center gap-3 w-full text-left rounded-xl transition-all duration-200 ${
        isLarge ? "p-4" : "p-3"
      } ${
        checked
          ? "bg-brand-lightgreen border border-verdict-green/30"
          : "bg-surface-800 border border-surface-600 hover:border-surface-500"
      }`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
    >
      {icon && (
        <span
          className={`text-xl ${
            checked ? "opacity-100" : "opacity-50"
          } transition-opacity`}
        >
          {icon}
        </span>
      )}
      <div className="flex-1 min-w-0">
        <span
          className={`block font-semibold ${
            isLarge ? "text-sm" : "text-[0.8125rem]"
          } ${checked ? "text-verdict-green" : "text-surface-200"}`}
        >
          {label}
        </span>
        {description && (
          <span className="block text-xs text-surface-400 mt-0.5 truncate">
            {description}
          </span>
        )}
      </div>
      <div
        className={`toggle-track flex-shrink-0 ${checked ? "active" : ""}`}
      >
        <div className="toggle-thumb" />
      </div>
    </button>
  );
}
