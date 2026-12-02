"use client";

import { useState, useCallback } from "react";

export type ValidationLevel = "error" | "warning" | "info";

export interface ValidationMessage {
  field: string;
  level: ValidationLevel;
  message: string;
}

export interface ValidationRule {
  field: string;
  /** Return an error/warning/info message, or null if valid */
  validate: (value: any) => { level: ValidationLevel; message: string } | null;
}

interface UseValidationReturn {
  errors: Record<string, ValidationMessage>;
  touched: Record<string, boolean>;
  /** Mark a field as touched (typically on blur) */
  touch: (field: string) => void;
  /** Validate a single field */
  validateField: (field: string, value: any) => ValidationMessage | null;
  /** Validate all fields with their current values */
  validateAll: (values: Record<string, any>) => boolean;
  /** Get the validation message for a field (only if touched) */
  getFieldError: (field: string) => string | undefined;
  /** Get warning message for a field (only if touched) */
  getFieldWarning: (field: string) => string | undefined;
  /** Get info message for a field */
  getFieldInfo: (field: string) => string | undefined;
  /** Check if there are any blocking errors */
  hasErrors: boolean;
  /** Count of warnings */
  warningCount: number;
}

/**
 * Centralized validation hook with three levels:
 * - error: blocks navigation
 * - warning: allows navigation with flag
 * - info: no action needed
 *
 * Usage:
 * ```tsx
 * const validation = useValidation([
 *   { field: "institutionName", validate: (v) => !v?.trim() ? { level: "error", message: "Required" } : null },
 *   { field: "bills", validate: (v) => v?.length < 6 ? { level: "warning", message: "6+ months recommended" } : null },
 * ]);
 * ```
 */
export function useValidation(rules: ValidationRule[]): UseValidationReturn {
  const [errors, setErrors] = useState<Record<string, ValidationMessage>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const touch = useCallback((field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  }, []);

  const validateField = useCallback(
    (field: string, value: any): ValidationMessage | null => {
      const rule = rules.find((r) => r.field === field);
      if (!rule) return null;

      const result = rule.validate(value);
      setErrors((prev) => {
        if (result) {
          return { ...prev, [field]: { field, ...result } };
        }
        const next = { ...prev };
        delete next[field];
        return next;
      });

      return result ? { field, ...result } : null;
    },
    [rules]
  );

  const validateAll = useCallback(
    (values: Record<string, any>): boolean => {
      const newErrors: Record<string, ValidationMessage> = {};
      const newTouched: Record<string, boolean> = {};

      for (const rule of rules) {
        newTouched[rule.field] = true;
        const result = rule.validate(values[rule.field]);
        if (result) {
          newErrors[rule.field] = { field: rule.field, ...result };
        }
      }

      setErrors(newErrors);
      setTouched(newTouched);

      return !Object.values(newErrors).some((e) => e.level === "error");
    },
    [rules]
  );

  const getFieldError = useCallback(
    (field: string): string | undefined => {
      if (!touched[field]) return undefined;
      const msg = errors[field];
      return msg?.level === "error" ? msg.message : undefined;
    },
    [errors, touched]
  );

  const getFieldWarning = useCallback(
    (field: string): string | undefined => {
      if (!touched[field]) return undefined;
      const msg = errors[field];
      return msg?.level === "warning" ? msg.message : undefined;
    },
    [errors, touched]
  );

  const getFieldInfo = useCallback(
    (field: string): string | undefined => {
      const msg = errors[field];
      return msg?.level === "info" ? msg.message : undefined;
    },
    [errors]
  );

  const hasErrors = Object.values(errors).some((e) => e.level === "error");
  const warningCount = Object.values(errors).filter((e) => e.level === "warning").length;

  return {
    errors,
    touched,
    touch,
    validateField,
    validateAll,
    getFieldError,
    getFieldWarning,
    getFieldInfo,
    hasErrors,
    warningCount,
  };
}
