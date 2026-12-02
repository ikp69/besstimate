"use client";

import React from "react";

interface UnitInputProps {
  value: string | number;
  onChange: (value: string) => void;
  unit: string;
  placeholder?: string;
  type?: "number" | "text";
  step?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  hasError?: boolean;
  inputMode?: "numeric" | "decimal" | "text";
  id?: string;
}

export function UnitInput({
  value,
  onChange,
  unit,
  placeholder,
  type = "number",
  step,
  min,
  max,
  disabled,
  hasError,
  inputMode,
  id,
}: UnitInputProps) {
  return (
    <div className="relative">
      <input
        id={id}
        type={type}
        step={step}
        min={min}
        max={max}
        inputMode={inputMode || (type === "number" ? "decimal" : undefined)}
        className={`field-input pr-16 ${hasError ? "field-error" : ""}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
      />
      <span className="unit-badge">{unit}</span>
    </div>
  );
}
