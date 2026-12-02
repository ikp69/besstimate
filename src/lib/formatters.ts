/**
 * BESStimate Shared Formatting Utilities
 *
 * Keeps full mathematical precision during calculations;
 * Formats numbers consistently at the presentation boundary.
 *
 * Smart unit scaling rules:
 *   - kW  → MW   when |value| ≥ 1000
 *   - kWh → MWh  when |value| ≥ 1000
 *   - kVA → MVA  when |value| ≥ 1000
 *   - ₹ Lakhs → ₹ Crores when ≥ 100 Lakhs (i.e. ≥ 1 Cr)
 */

// ─── Internal helpers ─────────────────────────────────────────────

function fmtNum(val: number, maxDecimals: number): string {
  if (Math.abs(val - Math.round(val)) < 1e-4 && maxDecimals === 0) {
    return Math.round(val).toLocaleString("en-IN");
  }
  return Number(val.toFixed(maxDecimals)).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

/** Returns { value, unit } for split rendering in JSX (e.g. value in big font, unit in small font). */
export interface ScaledUnit {
  value: string;
  unit: string;
}

// ─── Power (kW / MW) ─────────────────────────────────────────────

/** "1,001 kW" → "1.00 MW",  "142 kW" stays "142 kW" */
export function formatKw(val: number | null | undefined, maxDecimals = 1): string {
  if (val == null || isNaN(val)) return "— kW";
  const s = scalePower(val, maxDecimals);
  return `${s.value} ${s.unit}`;
}

/** Returns just the numeric string, auto-scaled (no unit). */
export function formatKwVal(val: number | null | undefined, maxDecimals = 1): string {
  if (val == null || isNaN(val)) return "—";
  return scalePower(val, maxDecimals).value;
}

/** Returns { value, unit } so JSX can render them in separate elements. */
export function scalePower(val: number, maxDecimals = 1): ScaledUnit {
  if (Math.abs(val) >= 1000) {
    return { value: fmtNum(val / 1000, Math.max(maxDecimals, 2)), unit: "MW" };
  }
  return { value: fmtNum(val, maxDecimals), unit: "kW" };
}

// ─── Energy (kWh / MWh) ──────────────────────────────────────────

/** "4,242 kWh" → "4.24 MWh",  "540 kWh" stays "540 kWh" */
export function formatKwh(val: number | null | undefined, maxDecimals = 0): string {
  if (val == null || isNaN(val)) return "— kWh";
  const s = scaleEnergy(val, maxDecimals);
  return `${s.value} ${s.unit}`;
}

/** Returns just the numeric string, auto-scaled (no unit). */
export function formatKwhVal(val: number | null | undefined, maxDecimals = 0): string {
  if (val == null || isNaN(val)) return "—";
  return scaleEnergy(val, maxDecimals).value;
}

/** Returns { value, unit } for split rendering. */
export function scaleEnergy(val: number, maxDecimals = 0): ScaledUnit {
  if (Math.abs(val) >= 1000) {
    return { value: fmtNum(val / 1000, Math.max(maxDecimals, 2)), unit: "MWh" };
  }
  return { value: fmtNum(val, maxDecimals), unit: "kWh" };
}

// ─── Hours ───────────────────────────────────────────────────────

export function formatHours(val: number | null | undefined, maxDecimals = 1): string {
  if (val == null || isNaN(val) || val < 0) return "0.0h";
  return `${Number(val.toFixed(maxDecimals))}h`;
}

export function formatHoursLong(val: number | null | undefined, maxDecimals = 1): string {
  if (val == null || isNaN(val) || val < 0) return "0.0 Hours";
  return `${Number(val.toFixed(maxDecimals))} Hours`;
}

// ─── Apparent Power (kVA / MVA) ──────────────────────────────────

export function formatKva(val: number | null | undefined): string {
  if (val == null || isNaN(val)) return "— kVA";
  if (Math.abs(val) >= 1000) {
    return `${fmtNum(val / 1000, 2)} MVA`;
  }
  return `${Math.round(val).toLocaleString("en-IN")} kVA`;
}

// ─── Percentage ──────────────────────────────────────────────────

export function formatPercent(val: number | null | undefined, maxDecimals = 0): string {
  if (val == null || isNaN(val)) return "—%";
  if (maxDecimals === 0 || Math.abs(val - Math.round(val)) < 1e-4) {
    return `${Math.round(val)}%`;
  }
  return `${Number(val.toFixed(maxDecimals))}%`;
}

// ─── Currency (INR) ──────────────────────────────────────────────

/** Raw INR → "₹14,25,000" (no abbreviation) */
export function formatInr(val: number | null | undefined): string {
  if (val == null || isNaN(val)) return "₹0";
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
}

/**
 * Smart INR abbreviation: auto-picks Lakhs vs Crores.
 *   ≥ 1,00,00,000 (1 Cr)  → "₹1.50 Cr"
 *   < 1 Cr                 → "₹4.92L"
 */
export function formatInrLakhs(val: number | null | undefined, decimals = 2): string {
  if (val == null || isNaN(val)) return "₹0.00L";
  const abs = Math.abs(val);
  if (abs >= 10000000) {
    // ≥ 1 Crore
    const crores = val / 10000000;
    return `₹${crores.toFixed(decimals)} Cr`;
  }
  const lakhs = val / 100000;
  return `₹${lakhs.toFixed(decimals)}L`;
}

/** Returns { value, unit } for split rendering of currency. */
export function scaleInr(val: number, decimals = 2): ScaledUnit {
  const abs = Math.abs(val);
  if (abs >= 10000000) {
    return { value: `₹${(val / 10000000).toFixed(decimals)}`, unit: "Cr" };
  }
  return { value: `₹${(val / 100000).toFixed(decimals)}`, unit: "L" };
}

// ─── Floating-point comparison ───────────────────────────────────

/**
 * Floating-point comparison with configurable tolerance.
 * Prevents IEEE 754 precision boundary errors.
 */
export function almostEqual(a: number, b: number, tolerance = 1e-4): boolean {
  return Math.abs(a - b) <= tolerance;
}

export function greaterThanOrEqualTol(a: number, b: number, tolerance = 1e-4): boolean {
  return a >= (b - tolerance);
}

/**
 * For values already denominated in Lakhs (e.g. 24.52 representing ₹24.52 Lakhs).
 * Safely guards against null, undefined, or NaN.
 */
export function formatLakhs(val: number | null | undefined, decimals = 2): string {
  if (val == null || isNaN(val)) return "₹0.00L";
  return `₹${val.toFixed(decimals)}L`;
}

/**
 * Safely formats payback periods in years, gracefully handling Infinity,
 * non-finite values, negative/zero values, and pre-formatted strings.
 */
export function formatPaybackYears(val: number | string | null | undefined): string {
  if (val == null) return "N/A";
  if (typeof val === "string") {
    if (val === "Infinity" || val === "N/A" || val.trim() === "") return "N/A";
    const num = parseFloat(val);
    if (isNaN(num)) return val;
    val = num;
  }
  if (isNaN(val) || !isFinite(val) || val <= 0) return "N/A";
  if (val > 25) return "> 25 Yrs";
  return `${Number(val.toFixed(1))} Yrs`;
}
