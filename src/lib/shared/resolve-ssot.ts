/**
 * Single Source of Truth (SSOT) Resolution Functions
 * 
 * These functions provide authoritative resolution for all survey variables
 * across the entire application. ALL report pages, tabs, and components
 * MUST use these resolvers to ensure data consistency.
 * 
 * Precedence Chain:
 * 1. Review Overrides (engineer manual adjustments)
 * 2. Record Data (saved survey values)
 * 3. Calculated/Auto-populated (from bill analysis)
 * 4. System Defaults (engineering constants)
 */

import type { SurveyRecord, Assumptions } from '@/lib/types';
import { DEFAULT_ASSUMPTIONS } from '@/lib/assumptions';

// ============================================================================
// FORMULA 1: Contract Demand Resolution
// ============================================================================

/**
 * Resolve Contract Demand (kVA) with bill-first architecture precedence
 * 
 * @param record - Survey record
 * @returns Contract demand in kVA (0 if not set)
 * 
 * @example
 * // AIET: billAnalysis.contractDemandKva = 200
 * resolveContractDemandKva(aietRecord) // Returns: 200
 */
export function resolveContractDemandKva(record: SurveyRecord | null | undefined): number {
  if (!record) return 0;
  
  // Priority 1: Bill Analysis (authoritative - from actual DISCOM bill)
  // This is Step 1 in survey flow - captures from actual electricity bill
  if (record?.billAnalysis?.contractDemandKva && 
      record.billAnalysis.contractDemandKva > 0) {
    return record.billAnalysis.contractDemandKva;
  }
  
  // Priority 2: Electrical Infrastructure (manual entry or legacy data)
  // Only used if billAnalysis not completed (backward compatibility)
  if (record?.electrical?.contractDemandKva && 
      record.electrical.contractDemandKva > 0) {
    return record.electrical.contractDemandKva;
  }
  
  // Priority 3: No valid data - return 0 (NOT a default value)
  // This signals "missing data" and should trigger validation warnings
  return 0;
}

// ============================================================================
// FORMULA 2: Sanctioned Load Resolution
// ============================================================================

/**
 * Resolve Sanctioned Load (kW) with auto-calculation from Contract Demand
 * 
 * @param record - Survey record
 * @returns Sanctioned load in kW (null if cannot be determined)
 * 
 * @example
 * // AIET: contractDemand = 200 kVA, powerFactor = 0.80
 * resolveSanctionedLoadKw(aietRecord) // Returns: 160
 */
export function resolveSanctionedLoadKw(record: SurveyRecord | null | undefined): number | null {
  if (!record) return null;
  
  // Priority 1: Explicit user input (electrical infrastructure page)
  if (record?.electrical?.sanctionedLoadKw && 
      record.electrical.sanctionedLoadKw > 0) {
    return record.electrical.sanctionedLoadKw;
  }
  
  // Priority 2: Auto-calculate from Contract Demand × Power Factor
  const contractDemand = resolveContractDemandKva(record);
  const powerFactor = record?.electrical?.powerFactor || 0.80; // Default to 0.80 if not specified
  
  if (contractDemand > 0) {
    return Math.round(contractDemand * powerFactor);
  }
  
  // Priority 3: No valid data - return null (NOT zero)
  // null indicates "not set", zero would indicate "0 kW load"
  return null;
}

// ============================================================================
// FORMULA 3: Active Assumptions Resolution
// ============================================================================

/**
 * Resolve active engineering assumptions with review override precedence
 * 
 * @param record - Survey record
 * @returns Merged assumptions (defaults + record + review overrides)
 * 
 * @example
 * // AIET: record.assumptions.installedCostPerKwh = 8851 (updated template pricing)
 * //       review.assumptions_override.installedCostPerKwh = 18500
 * resolveActiveAssumptions(aietRecord).installedCostPerKwh // Returns: 18500
 */
export function resolveActiveAssumptions(record: SurveyRecord | null | undefined): Assumptions {
  // Priority 1: Start with system defaults
  const defaults = { ...DEFAULT_ASSUMPTIONS };
  
  if (!record) return defaults;
  
  const rawRecord = (record?.assumptions as any) || {};
  const rawOverrides = (record?.review?.assumptions_override as any) || {};

  const normalizeAssumptions = (raw: any): Partial<Assumptions> => {
    if (!raw || typeof raw !== "object") return {};
    const normalized: any = { ...raw };

    if (typeof raw.dodPct === "number") normalized.dodPercent = raw.dodPct;
    if (typeof raw.dodPercent === "number") normalized.dodPercent = raw.dodPercent;

    if (typeof raw.rtePct === "number") normalized.roundTripEfficiency = raw.rtePct;
    if (typeof raw.roundTripEfficiency === "number") normalized.roundTripEfficiency = raw.roundTripEfficiency;

    if (typeof raw.eolSoHPct === "number") normalized.eolSoHPercent = raw.eolSoHPct;
    if (typeof raw.eolSoHPercent === "number") normalized.eolSoHPercent = raw.eolSoHPercent;

    if (typeof raw.reserveMarginPct === "number") normalized.reserveMarginPercent = raw.reserveMarginPct;
    if (typeof raw.ageingReserveMargin === "number") normalized.reserveMarginPercent = raw.ageingReserveMargin;
    if (typeof raw.reserveMarginPercent === "number") normalized.reserveMarginPercent = raw.reserveMarginPercent;

    if (typeof raw.capexPerKwh === "number") normalized.installedCostPerKwh = raw.capexPerKwh;
    if (typeof raw.installedCostPerKwh === "number") normalized.installedCostPerKwh = raw.installedCostPerKwh;

    if (typeof raw.capexPerKw === "number") normalized.installedCostPerKw = raw.capexPerKw;
    if (typeof raw.installedCostPerKw === "number") normalized.installedCostPerKw = raw.installedCostPerKw;

    return normalized;
  };

  // Priority 2: Merge saved record assumptions (survey-specific)
  const recordAssumptions = normalizeAssumptions(rawRecord);
  
  // Priority 3: Merge review overrides (engineer adjustments)
  // This is the HIGHEST priority - allows engineers to negotiate pricing
  const reviewOverrides = normalizeAssumptions(rawOverrides);
  
  // Merge with precedence: defaults < record < review
  return {
    ...defaults,
    ...recordAssumptions,
    ...reviewOverrides,
  };
}

// ============================================================================
// FORMULA 4: Power Factor Resolution
// ============================================================================

/**
 * Resolve power factor with sensible defaults
 * 
 * @param record - Survey record
 * @returns Power factor (decimal, e.g., 0.80 for 80%)
 */
export function resolvePowerFactor(record: SurveyRecord | null | undefined): number {
  if (!record) return 0.80; // Default for educational institutions
  
  // Priority 1: Explicit value from electrical infrastructure
  if (record?.electrical?.powerFactor && 
      record.electrical.powerFactor > 0 && 
      record.electrical.powerFactor <= 1.0) {
    return record.electrical.powerFactor;
  }
  
  // Priority 2: Infer from connection type
  const connectionType = record?.electrical?.connectionType;
  
  if (connectionType === 'LT') {
    return 0.85; // LT connections typically have lower PF
  }
  
  // Priority 3: Default to 0.80 (typical for HT educational institutions)
  return 0.80;
}

// ============================================================================
// FORMULA 5: Transformer Capacity Resolution
// ============================================================================

/**
 * Resolve transformer capacity with auto-inference
 * 
 * @param record - Survey record
 * @returns Transformer capacity in kVA (null if LT connection)
 */
export function resolveTransformerKva(record: SurveyRecord | null | undefined): number | null {
  if (!record) return null;
  
  const connectionType = record?.electrical?.connectionType;
  
  // LT connections don't have on-site transformers
  if (connectionType === 'LT') {
    return null;
  }
  
  // Priority 1: Explicit value from survey
  if (record?.electrical?.transformerKva && 
      record.electrical.transformerKva > 0) {
    return record.electrical.transformerKva;
  }
  
  // Priority 2: Auto-infer from Contract Demand × 1.25 (DISCOM standard headroom)
  const contractDemand = resolveContractDemandKva(record);
  
  if (contractDemand > 0) {
    return Math.round(contractDemand * 1.25);
  }
  
  return null;
}

// ============================================================================
// DISPLAY HELPERS
// ============================================================================

/**
 * Format Contract Demand for display
 */
export function displayContractDemand(record: SurveyRecord | null | undefined): string {
  const kva = resolveContractDemandKva(record);
  
  if (kva === 0) {
    return "—"; // Not set
  }
  
  const isFromBillAnalysis = record?.billAnalysis?.contractDemandKva === kva;
  
  if (isFromBillAnalysis) {
    return `${kva} kVA`;
  }
  
  return `${kva} kVA (manual)`;
}

/**
 * Format Sanctioned Load for display
 */
export function displaySanctionedLoad(record: SurveyRecord | null | undefined): string {
  const kw = resolveSanctionedLoadKw(record);
  
  if (kw === null) {
    return "—"; // Not set
  }
  
  const isAutoCalculated = !record?.electrical?.sanctionedLoadKw;
  
  if (isAutoCalculated) {
    return `${kw} kW (auto-calculated)`;
  }
  
  return `${kw} kW`;
}

/**
 * Check if Contract Demand has conflict between billAnalysis and electrical
 */
export function hasContractDemandConflict(record: SurveyRecord | null | undefined): boolean {
  if (!record) return false;
  
  const billValue = record?.billAnalysis?.contractDemandKva;
  const electricalValue = record?.electrical?.contractDemandKva;
  
  // No conflict if either is missing
  if (!billValue || !electricalValue) return false;
  
  // Conflict if values differ
  return billValue !== electricalValue;
}

/**
 * Get conflict warning message
 */
export function getContractDemandConflictWarning(record: SurveyRecord | null | undefined): string | null {
  if (!hasContractDemandConflict(record)) return null;
  
  const billValue = record?.billAnalysis?.contractDemandKva;
  const electricalValue = record?.electrical?.contractDemandKva;
  
  return `⚠️ Bill Analysis shows ${billValue} kVA but Electrical page shows ${electricalValue} kVA. Bill Analysis is authoritative. Edit bill-analysis page to change.`;
}

// ============================================================================
// FORMULA 6: Real-Life Bill Peak Demand Resolution & Sanity Checks
// ============================================================================

export interface BillPeakDemandInfo {
  peakKw: number;
  peakKva: number;
  source: 'bills' | 'billAnalysis' | 'contractDemand' | 'sanctionedLoad' | 'readings' | 'none';
  sourceLabel: string;
  isAvailable: boolean;
  powerFactor: number;
}

export interface CriticalLoadPeakCheck {
  isExceeded: boolean;
  criticalKw: number;
  peakDemandKw: number;
  overshootKw: number;
  ratioPercent: number;
  billPeakInfo: BillPeakDemandInfo;
  warningMessage?: string;
}

/**
 * Resolves the historical peak demand (kW & kVA) from real-life electricity bill data.
 * Precedence:
 * 1. Historical Bills Recorded Maximum Demand (RMD / maxDemandKva)
 * 2. Bill Analysis Recorded Peak (from OCR or quick bracket)
 * 3. Contract Demand (kVA * PF)
 * 4. Sanctioned Load (kW)
 * 5. Meter readings peak (kW)
 */
export function resolveBillPeakDemand(
  record: SurveyRecord | Partial<SurveyRecord> | null | undefined
): BillPeakDemandInfo {
  const pf = resolvePowerFactor(record as any) || 0.90;

  // Priority 1: Actual electricity bills entered
  const bills = record?.bills || [];
  const validDemandBills = bills.filter(
    (b) => b && ((typeof b.maxDemandKva === "number" && b.maxDemandKva > 0) || (typeof b.billedDemandKva === "number" && b.billedDemandKva > 0))
  );

  if (validDemandBills.length > 0) {
    const maxKva = Math.max(...validDemandBills.map((b) => b.maxDemandKva || b.billedDemandKva || 0));
    if (maxKva > 0) {
      const peakKw = Math.round(maxKva * pf * 10) / 10;
      return {
        peakKw,
        peakKva: maxKva,
        source: "bills",
        sourceLabel: `Utility Bills Peak (${maxKva} kVA)`,
        isAvailable: true,
        powerFactor: pf,
      };
    }
  }

  // Priority 2: Bill Analysis pre-sizing intelligence
  const billAnalysis = record?.billAnalysis;
  if (billAnalysis?.recordedPeakDemandKva && billAnalysis.recordedPeakDemandKva > 0) {
    const maxKva = billAnalysis.recordedPeakDemandKva;
    const peakKw = Math.round(maxKva * pf * 10) / 10;
    return {
      peakKw,
      peakKva: maxKva,
      source: "billAnalysis",
      sourceLabel: `Bill Analysis Peak (${maxKva} kVA)`,
      isAvailable: true,
      powerFactor: pf,
    };
  }

  // Priority 3: Contract Demand (kVA * PF)
  const contractDemand = resolveContractDemandKva(record as any);
  if (contractDemand > 0) {
    const peakKw = Math.round(contractDemand * pf * 10) / 10;
    return {
      peakKw,
      peakKva: contractDemand,
      source: "contractDemand",
      sourceLabel: `Contract Demand (${contractDemand} kVA)`,
      isAvailable: true,
      powerFactor: pf,
    };
  }

  // Priority 4: Sanctioned Load (kW)
  const sanctionedKw = resolveSanctionedLoadKw(record as any);
  if (sanctionedKw && sanctionedKw > 0) {
    return {
      peakKw: sanctionedKw,
      peakKva: Math.round((sanctionedKw / pf) * 10) / 10,
      source: "sanctionedLoad",
      sourceLabel: `Sanctioned Load (${sanctionedKw} kW)`,
      isAvailable: true,
      powerFactor: pf,
    };
  }

  // Priority 5: Meter Interval Spot Readings
  const readings = record?.readings || [];
  const validReadings = readings.filter((r) => r && typeof r.kw === "number" && r.kw > 0);
  if (validReadings.length > 0) {
    const maxReadingKw = Math.max(...validReadings.map((r) => r.kw!));
    if (maxReadingKw > 0) {
      return {
        peakKw: Math.round(maxReadingKw * 10) / 10,
        peakKva: Math.round((maxReadingKw / pf) * 10) / 10,
        source: "readings",
        sourceLabel: `Meter Interval Peak (${Math.round(maxReadingKw)} kW)`,
        isAvailable: true,
        powerFactor: pf,
      };
    }
  }

  return {
    peakKw: 0,
    peakKva: 0,
    source: "none",
    sourceLabel: "No bill demand configured",
    isAvailable: false,
    powerFactor: pf,
  };
}

/**
 * Checks whether critical load exceeds the facility's historical peak load from electricity bill data.
 */
export function checkCriticalLoadVsBillPeak(
  criticalKw: number,
  record: SurveyRecord | Partial<SurveyRecord> | null | undefined
): CriticalLoadPeakCheck {
  const billPeak = resolveBillPeakDemand(record);

  if (!billPeak.isAvailable || billPeak.peakKw <= 0) {
    return {
      isExceeded: false,
      criticalKw,
      peakDemandKw: 0,
      overshootKw: 0,
      ratioPercent: 0,
      billPeakInfo: billPeak,
    };
  }

  const roundedCriticalKw = Math.round(criticalKw * 10) / 10;
  const isExceeded = roundedCriticalKw > billPeak.peakKw;
  const overshootKw = Math.max(0, Math.round((roundedCriticalKw - billPeak.peakKw) * 10) / 10);
  const ratioPercent = Math.round((roundedCriticalKw / billPeak.peakKw) * 100);

  const warningMessage = isExceeded
    ? `Critical load (${roundedCriticalKw} kW) exceeds historical peak demand (${billPeak.peakKw} kW / ${billPeak.peakKva} kVA) from electricity bill data by ${overshootKw} kW (${ratioPercent}% of bill peak). Essential circuits during a blackout should not exceed the facility's total recorded peak demand.`
    : undefined;

  return {
    isExceeded,
    criticalKw: roundedCriticalKw,
    peakDemandKw: billPeak.peakKw,
    overshootKw,
    ratioPercent,
    billPeakInfo: billPeak,
    warningMessage,
  };
}

