"use client";

import React from "react";

export type AutosaveState = "idle" | "saving" | "saved" | "error";

interface AutosaveIndicatorProps {
  state: AutosaveState;
  lastSaved?: Date | null;
}

function timeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function AutosaveIndicator({ state, lastSaved }: AutosaveIndicatorProps) {
  return (
    <div className={`autosave-status autosave-${state}`}>
      {state === "saving" && (
        <>
          <div className="autosave-spinner" />
          <span>Saving...</span>
        </>
      )}
      {state === "saved" && (
        <>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
            <path d="M4.5 7L6.5 9L9.5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>Saved {lastSaved ? timeAgo(lastSaved) : ""}</span>
        </>
      )}
      {state === "error" && (
        <>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
            <path d="M5 5L9 9M9 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span>Save failed</span>
        </>
      )}
      {state === "idle" && (
        <>
          <span className="w-1.5 h-1.5 rounded-full bg-surface-400" />
          <span>Auto-saved to local draft</span>
        </>
      )}
    </div>
  );
}
