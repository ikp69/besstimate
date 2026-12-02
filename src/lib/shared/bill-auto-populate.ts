/**
 * Bill Analysis Auto-Population Utilities
 * 
 * Centralizes logic for auto-populating downstream survey fields
 * from bill analysis results. Follows DRY principle.
 */

import type { BillAnalysisResult, ElectricalInfra, TariffConfig, BackupRequirement } from "../types";

export interface AutoPopulationResult {
  electrical: Partial<ElectricalInfra>;
  tariff: Partial<TariffConfig>;
  backupReq: Partial<BackupRequirement>;
  autoPopulatedFields: {
    contractDemandKva: boolean;
    sanctionedLoadKw: boolean;
    connectionType: boolean;
    energyChargePerKwh: boolean;
    demandChargePerKva: boolean;
    recommendedBackupHours: boolean;
  };
}

/**
 * Computes auto-populated survey fields from bill analysis results
 * 
 * @param billAnalysis - Completed bill analysis result
 * @returns Partial updates for downstream survey sections
 */
export function computeAutoPopulation(
  billAnalysis: BillAnalysisResult | null | undefined
): AutoPopulationResult {
  const empty: AutoPopulationResult = {
    electrical: {},
    tariff: {},
    backupReq: {},
    autoPopulatedFields: {
      contractDemandKva: false,
      sanctionedLoadKw: false,
      connectionType: false,
      energyChargePerKwh: false,
      demandChargePerKva: false,
      recommendedBackupHours: false,
    },
  };

  if (!billAnalysis || billAnalysis.billCount === 0) {
    return empty;
  }

  const result: AutoPopulationResult = {
    electrical: {},
    tariff: {},
    backupReq: {},
    autoPopulatedFields: {
      contractDemandKva: false,
      sanctionedLoadKw: false,
      connectionType: false,
      energyChargePerKwh: false,
      demandChargePerKva: false,
      recommendedBackupHours: false,
    },
  };

  // 1. Electrical Infrastructure Auto-Population
  // NOTE: Contract Demand is NOT copied to electrical.contractDemandKva
  // It lives ONLY in billAnalysis.contractDemandKva (authoritative source)
  // The electrical page reads it via resolveContractDemandKva() from resolve-ssot.ts
  if (billAnalysis.contractDemandKva > 0) {
    result.autoPopulatedFields.contractDemandKva = true;
  }

  if (billAnalysis.recordedPeakDemandKva > 0) {
    const pf = 0.9; // Conservative power factor assumption
    const derivedSanctionedLoadKw = Math.round(billAnalysis.recordedPeakDemandKva * pf);
    result.electrical.sanctionedLoadKw = derivedSanctionedLoadKw;
    result.autoPopulatedFields.sanctionedLoadKw = true;
  }

  // Infer connection type from contract demand
  if (billAnalysis.contractDemandKva >= 55) {
    result.electrical.connectionType = "HT";
    result.autoPopulatedFields.connectionType = true;
  } else if (billAnalysis.contractDemandKva > 0) {
    result.electrical.connectionType = "LT";
    result.autoPopulatedFields.connectionType = true;
  }

  // 2. Tariff Auto-Population
  if (billAnalysis.avgBlendedTariffPerKwh > 0) {
    result.tariff.energyChargePerKwh = billAnalysis.avgBlendedTariffPerKwh;
    result.autoPopulatedFields.energyChargePerKwh = true;
  }

  // Compute demand charge rate from unused demand waste
  if (billAnalysis.avgUnusedDemandKva > 0 && billAnalysis.monthlyUnusedDemandSpend > 0) {
    const demandRate = Math.round(billAnalysis.monthlyUnusedDemandSpend / billAnalysis.avgUnusedDemandKva);
    if (demandRate > 0 && demandRate < 1000) { // Sanity check: typical range ₹350-₹600/kVA
      result.tariff.demandChargePerKvaMonth = demandRate;
      result.autoPopulatedFields.demandChargePerKva = true;
    }
  }

  // 3. Backup Requirement Auto-Population
  if (billAnalysis.bessDeliveredBackupHours > 0) {
    result.backupReq.requiredBackupHours = billAnalysis.bessDeliveredBackupHours;
    result.autoPopulatedFields.recommendedBackupHours = true;
  }

  return result;
}

/**
 * Checks if a field was auto-populated from bill analysis
 * Used to display badges and prevent accidental overwrites
 */
export function isFieldAutoPopulated(
  billAnalysis: BillAnalysisResult | null | undefined,
  fieldKey: keyof AutoPopulationResult["autoPopulatedFields"]
): boolean {
  if (!billAnalysis || !billAnalysis.autoPopulatedFields) {
    return false;
  }
  return billAnalysis.autoPopulatedFields[fieldKey] === true;
}

/**
 * Generates user-friendly message explaining auto-population source
 */
export function getAutoPopulationMessage(
  fieldKey: keyof AutoPopulationResult["autoPopulatedFields"]
): string {
  const messages: Record<keyof AutoPopulationResult["autoPopulatedFields"], string> = {
    contractDemandKva: "Auto-filled from electricity bills (Step 1: Bill Analysis)",
    sanctionedLoadKw: "Estimated from recorded peak demand in bills",
    connectionType: "Inferred from contract demand (HT if ≥55 kVA, else LT)",
    energyChargePerKwh: "Computed as blended average from historical bills",
    demandChargePerKva: "Derived from unused demand charges in bills",
    recommendedBackupHours: "Recommended based on bill-derived sizing envelope",
  };
  return messages[fieldKey] || "Auto-populated from bill analysis";
}

/**
 * Validates that bill-derived values remain consistent with manual entries
 * Returns warning messages if significant deviations detected
 */
export function validateBillConsistency(
  billAnalysis: BillAnalysisResult | null | undefined,
  manualEntry: { electricalLoad?: number; avgDailyKwh?: number }
): string[] {
  const warnings: string[] = [];

  if (!billAnalysis || billAnalysis.billCount === 0) {
    return warnings;
  }

  // Check if manually entered load diverges significantly from bill-derived load
  if (manualEntry.electricalLoad && billAnalysis.avgLoadKw > 0) {
    const deviation = Math.abs(manualEntry.electricalLoad - billAnalysis.avgLoadKw) / billAnalysis.avgLoadKw;
    if (deviation > 0.30) { // >30% deviation
      warnings.push(
        `Manual electrical load (${manualEntry.electricalLoad} kW) differs significantly from bill-derived average load (${billAnalysis.avgLoadKw} kW). Please verify.`
      );
    }
  }

  // Check if manually entered daily consumption diverges from bills
  if (manualEntry.avgDailyKwh && billAnalysis.avgDailyKwh > 0) {
    const deviation = Math.abs(manualEntry.avgDailyKwh - billAnalysis.avgDailyKwh) / billAnalysis.avgDailyKwh;
    if (deviation > 0.25) { // >25% deviation
      warnings.push(
        `Manual daily consumption (${manualEntry.avgDailyKwh} kWh/day) differs significantly from bill-derived consumption (${billAnalysis.avgDailyKwh} kWh/day). Please verify.`
      );
    }
  }

  return warnings;
}
