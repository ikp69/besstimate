"use client";

import React from "react";

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  required?: boolean;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  hint?: string;
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  required,
  error,
  placeholder,
  disabled,
  hint,
}: SelectFieldProps) {
  return (
    <div>
      <label className="field-label flex items-center">
        <span>{label}</span>
        {required && (
          <span className="text-red-600 font-bold ml-1 text-sm select-none" title="Required field">
            *
          </span>
        )}
      </label>
      <select
        className={`field-select ${error ? "field-error" : ""}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {hint && !error && (
        <p className="text-xs text-slate-500 mt-1">{hint}</p>
      )}
      {error && (
        <div className="inline-error">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
            <path d="M7 4.5V7.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="7" cy="9.5" r="0.6" fill="currentColor" />
          </svg>
          {error}
        </div>
      )}
    </div>
  );
}
