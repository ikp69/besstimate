"use client";

import { useState, useCallback, useRef, useEffect } from "react";

export type AutosaveState = "idle" | "saving" | "saved" | "error";

interface UseAutosaveOptions {
  /** Debounce delay in milliseconds */
  debounceMs?: number;
  /** How long "saved" state stays visible before returning to idle */
  savedDurationMs?: number;
}

interface UseAutosaveReturn {
  state: AutosaveState;
  lastSaved: Date | null;
  /**
   * Wraps a save operation with debounce and status tracking.
   * Call this whenever a field changes instead of calling updateSurveyData directly.
   */
  triggerSave: (saveFn: () => void) => void;
}

/**
 * Hook that wraps survey data saves with debounce and visual state tracking.
 *
 * Usage:
 * ```tsx
 * const { state, lastSaved, triggerSave } = useAutosave();
 *
 * const handleChange = (field, value) => {
 *   triggerSave(() => updateSurveyData(id, "survey", { ...survey, [field]: value }));
 * };
 * ```
 */
export function useAutosave({
  debounceMs = 500,
  savedDurationMs = 3000,
}: UseAutosaveOptions = {}): UseAutosaveReturn {
  const [state, setState] = useState<AutosaveState>("idle");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const triggerSave = useCallback(
    (saveFn: () => void) => {
      // Clear any pending debounce
      if (timerRef.current) clearTimeout(timerRef.current);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);

      setState("saving");

      timerRef.current = setTimeout(() => {
        try {
          saveFn();
          setState("saved");
          setLastSaved(new Date());

          // Return to idle after a duration
          savedTimerRef.current = setTimeout(() => {
            setState("idle");
          }, savedDurationMs);
        } catch {
          setState("error");
        }
      }, debounceMs);
    },
    [debounceMs, savedDurationMs]
  );

  return { state, lastSaved, triggerSave };
}
