"use client";

import React from "react";

interface FormFieldProps {
  label: string;
  required?: boolean;
  error?: string;
  warning?: string;
  info?: string;
  helpText?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  label,
  required,
  error,
  warning,
  info,
  helpText,
  hint,
  children,
  className = "",
}: FormFieldProps) {
  const finalHelpText = hint || helpText;
  return (
    <div className={className}>
      <label className="field-label flex items-center">
        <span>{label}</span>
        {required && (
          <span className="text-red-600 font-bold ml-1 text-sm select-none" title="Required field">
            *
          </span>
        )}
      </label>
      {children}
      {finalHelpText && !error && !warning && (
        <p className="text-xs text-surface-400 mt-1">{finalHelpText}</p>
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
      {warning && !error && (
        <div className="inline-warning">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M7 1.5L13 12.5H1L7 1.5Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M7 6V8.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="7" cy="10.25" r="0.5" fill="currentColor" />
          </svg>
          {warning}
        </div>
      )}
      {info && !error && !warning && (
        <div className="inline-info">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
            <path d="M7 6V10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="7" cy="4.25" r="0.6" fill="currentColor" />
          </svg>
          {info}
        </div>
      )}
    </div>
  );
}
