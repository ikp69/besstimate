"use client";

import React, { useEffect, useState } from "react";

interface FormattedDateProps {
  date: string | Date | number | null | undefined;
  options?: Intl.DateTimeFormatOptions;
  locale?: string;
  fallback?: string;
  type?: "date" | "time" | "datetime";
}

/**
 * Deterministic Date/Time Formatter Component.
 *
 * Prevents React hydration mismatch caused by server/client timezone or locale differences.
 * Renders fallback/UTC string on server and initial client render, then updates smoothly if needed.
 */
export function FormattedDate({
  date,
  options,
  locale = "en-IN",
  fallback = "—",
  type = "date",
}: FormattedDateProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!date) return <>{fallback}</>;

  const dateObj = typeof date === "object" && date instanceof Date ? date : new Date(date);
  if (isNaN(dateObj.getTime())) return <>{fallback}</>;

  if (!mounted) {
    // Deterministic server ISO fallback or UTC display
    if (type === "time") {
      const hours = dateObj.getUTCHours().toString().padStart(2, "0");
      const minutes = dateObj.getUTCMinutes().toString().padStart(2, "0");
      return <>{`${hours}:${minutes} UTC`}</>;
    }
    const isoString = dateObj.toISOString().split("T")[0];
    return <>{isoString}</>;
  }

  try {
    if (type === "time") {
      return <>{dateObj.toLocaleTimeString(locale, options || { hour: "2-digit", minute: "2-digit" })}</>;
    }
    if (type === "datetime") {
      return <>{dateObj.toLocaleString(locale, options)}</>;
    }
    return <>{dateObj.toLocaleDateString(locale, options || { day: "numeric", month: "short", year: "numeric" })}</>;
  } catch {
    return <>{dateObj.toISOString().split("T")[0]}</>;
  }
}
