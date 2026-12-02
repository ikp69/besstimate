// ============================================================
// BESStimate Shared Survey Resolvers
// Authoritative single source of truth for resolving inputs,
// critical loads, peak demands, and active engineering assumptions.
// ============================================================

import { DEFAULT_ASSUMPTIONS, DEFAULT_DIESEL_COST_PER_LITRE, type Assumptions } from "../assumptions";
import type { DgSet } from "../types";

/**
 * Resolves active assumptions with guaranteed defaults and type safety.
 * Deeply preserves any explicit engineering overrides while ensuring
 * no NaN or null values break downstream calculators.
 */
export function resolveActiveAssumptions(
  customAssumptions?: Partial<Assumptions> | null
): Assumptions {
  const merged: Assumptions = {
    ...DEFAULT_ASSUMPTIONS,
    ...(customAssumptions || {}),
  };

  // Guarantee key physical and pricing invariants
  merged.dodPercent = merged.dodPercent ?? DEFAULT_ASSUMPTIONS.dodPercent;
  merged.roundTripEfficiency = merged.roundTripEfficiency ?? DEFAULT_ASSUMPTIONS.roundTripEfficiency;
  merged.eolSoHPercent = merged.eolSoHPercent ?? DEFAULT_ASSUMPTIONS.eolSoHPercent;
  merged.installedCostPerKwh = merged.installedCostPerKwh ?? DEFAULT_ASSUMPTIONS.installedCostPerKwh;
  merged.installedCostPerKw = merged.installedCostPerKw ?? DEFAULT_ASSUMPTIONS.installedCostPerKw;
  merged.batteryGstRatePercent = merged.batteryGstRatePercent ?? DEFAULT_ASSUMPTIONS.batteryGstRatePercent ?? 18;
  merged.pcsGstRatePercent = merged.pcsGstRatePercent ?? DEFAULT_ASSUMPTIONS.pcsGstRatePercent ?? 5;
  merged.omPercent = merged.omPercent ?? DEFAULT_ASSUMPTIONS.omPercent ?? 0;
  merged.auxiliaryStandbyKw = merged.auxiliaryStandbyKw ?? DEFAULT_ASSUMPTIONS.auxiliaryStandbyKw ?? 0.328;
  merged.maxCRate = merged.maxCRate ?? DEFAULT_ASSUMPTIONS.maxCRate ?? 0.5;

  return merged;
}

/**
 * Authoritative single source of truth for resolving critical backup load (kW).
 * Standard fallback hierarchy:
 * 1. Explicit backupReq.totalCriticalKw (if > 0)
 * 2. Sum of selected items from criticalLoads array
 * 3. Sum of items from loads array marked critical
 * 4. Fallback default (0 or caller-supplied benchmark)
 */
export function resolveCriticalLoadKw(
  record?: {
    backupReq?: { totalCriticalKw?: number | null };
    criticalLoads?: Array<{ selected?: boolean; kw?: number | null }>;
    loads?: Array<{ isCritical?: boolean; kw?: number | null; peakKw?: number | null; ratedKw?: number | null; quantity?: number | null }>;
  } | null,
  fallbackKw: number = 0
): number {
  if (!record) return fallbackKw;

  if (
    typeof record.backupReq?.totalCriticalKw === "number" &&
    record.backupReq.totalCriticalKw > 0
  ) {
    return Number(record.backupReq.totalCriticalKw.toFixed(1));
  }

  if (Array.isArray(record.criticalLoads) && record.criticalLoads.length > 0) {
    const selected = record.criticalLoads.filter((cl) => cl?.selected);
    const targetList = selected.length > 0 ? selected : record.criticalLoads;
    const sum = targetList.reduce((acc, cl) => acc + (cl?.kw || 0), 0);
    if (sum > 0) {
      return Number(sum.toFixed(1));
    }
  }

  if (Array.isArray(record.loads) && record.loads.length > 0) {
    const critLoads = record.loads.filter((l) => l?.isCritical);
    if (critLoads.length > 0) {
      const sum = critLoads.reduce(
        (acc, l) => acc + (l.quantity || 1) * (l.ratedKw || (l as any).kw || l.peakKw || 0) * ((l as any).utilizationFactor ?? 1.0),
        0
      );
      if (sum > 0) {
        return Number(sum.toFixed(1));
      }
    }
  }

  return fallbackKw;
}

/**
 * Resolves facility peak demand (kW).
 * Hierarchy:
 * 1. Explicit peak override from assumptions or backupReq
 * 2. Sanctioned load kW from electrical infra
 * 3. Contract demand kVA * power factor
 * 4. Fallback default
 */
export function resolveFacilityPeakKw(
  record?: {
    electrical?: { sanctionedLoadKw?: number | null; contractDemandKva?: number | null; powerFactor?: number | null };
    backupReq?: { peakLoadKw?: number | null };
    assumptions?: Partial<Assumptions> | null;
  } | null,
  fallbackKw: number = 120
): number {
  if (!record) return fallbackKw;

  if (typeof record.assumptions?.peakLoadKw === "number" && record.assumptions.peakLoadKw > 0) {
    return record.assumptions.peakLoadKw;
  }
  if (typeof record.backupReq?.peakLoadKw === "number" && record.backupReq.peakLoadKw > 0) {
    return record.backupReq.peakLoadKw;
  }
  if (typeof record.electrical?.sanctionedLoadKw === "number" && record.electrical.sanctionedLoadKw > 0) {
    return record.electrical.sanctionedLoadKw;
  }
  if (typeof record.electrical?.contractDemandKva === "number" && record.electrical.contractDemandKva > 0) {
    const pf = record.electrical.powerFactor && record.electrical.powerFactor > 0 ? record.electrical.powerFactor : 0.9;
    return Math.round(record.electrical.contractDemandKva * pf);
  }

  return fallbackKw;
}

/**
 * Resolves requested backup blackout autonomy duration (hours).
 */
export function resolveTargetBackupHours(
  record?: {
    backupReq?: { requiredBackupHours?: number | null };
  } | null,
  fallbackHours: number = 3.0
): number {
  if (
    record &&
    typeof record.backupReq?.requiredBackupHours === "number" &&
    record.backupReq.requiredBackupHours > 0
  ) {
    return record.backupReq.requiredBackupHours;
  }
  return fallbackHours;
}

export interface DgFleetMetrics {
  count: number;
  totalKva: number;
  totalKw: number;
  effectivePowerFactor: number;
  totalLitresPerHour: number;
  totalDailyLitres: number;
  totalDailyGrossSpend: number;
  totalDailyEnergyKwh: number;
  weightedAvgRunHours: number;
  maxRunHours: number;
  effectiveDieselPricePerLitre: number;
  primaryDieselPrice: number;
}

/**
 * Authoritative single source of truth for aggregating multiple diesel generators (DGs).
 * Aggregates power, fuel rates, daily energy, and weighted fuel prices across all generator sets.
 */
export function resolveDgFleetMetrics(
  dgSets?: DgSet[] | null,
  fallbackPf: number = 0.8,
  fallbackDieselCost: number = DEFAULT_DIESEL_COST_PER_LITRE,
  fallbackRunHours: number = 2.0,
  specificFuelConsumption: number = 0.25
): DgFleetMetrics {
  const safeSets = Array.isArray(dgSets) ? dgSets : [];
  if (safeSets.length === 0) {
    return {
      count: 0,
      totalKva: 0,
      totalKw: 0,
      effectivePowerFactor: fallbackPf,
      totalLitresPerHour: 0,
      totalDailyLitres: 0,
      totalDailyGrossSpend: 0,
      totalDailyEnergyKwh: 0,
      weightedAvgRunHours: fallbackRunHours,
      maxRunHours: 0,
      effectiveDieselPricePerLitre: fallbackDieselCost,
      primaryDieselPrice: fallbackDieselCost,
    };
  }

  const userEnteredDieselCost = safeSets.find((d) => d.dieselCostPerLitre && d.dieselCostPerLitre > 0)?.dieselCostPerLitre;
  const primaryDieselPrice = userEnteredDieselCost || fallbackDieselCost || DEFAULT_DIESEL_COST_PER_LITRE;

  let totalKva = 0;
  let totalKw = 0;
  let totalLitresPerHour = 0;
  let totalDailyLitres = 0;
  let totalDailyGrossSpend = 0;
  let totalDailyEnergyKwh = 0;
  let maxRunHours = 0;

  for (const dg of safeSets) {
    const kva = dg.kvaRating || 0;
    const pf = dg.powerFactor && dg.powerFactor > 0 ? dg.powerFactor : fallbackPf;
    const kw = kva * pf;
    const runHours = dg.avgRunHoursDay && dg.avgRunHoursDay > 0 ? dg.avgRunHoursDay : fallbackRunHours;
    const fuelCost = dg.dieselCostPerLitre && dg.dieselCostPerLitre > 0 ? dg.dieselCostPerLitre : primaryDieselPrice;
    const lph = dg.litresPerHour && dg.litresPerHour > 0
      ? dg.litresPerHour
      : (kw * specificFuelConsumption);

    totalKva += kva;
    totalKw += kw;
    totalLitresPerHour += lph;
    totalDailyLitres += lph * runHours;
    totalDailyGrossSpend += lph * runHours * fuelCost;
    totalDailyEnergyKwh += kw * runHours;
    if (runHours > maxRunHours) {
      maxRunHours = runHours;
    }
  }

  const effectivePowerFactor = totalKva > 0 ? Number((totalKw / totalKva).toFixed(2)) : fallbackPf;
  const weightedAvgRunHours = totalLitresPerHour > 0
    ? Number((totalDailyLitres / totalLitresPerHour).toFixed(2))
    : maxRunHours || fallbackRunHours;
  const effectiveDieselPricePerLitre = totalDailyLitres > 0
    ? Number((totalDailyGrossSpend / totalDailyLitres).toFixed(2))
    : primaryDieselPrice;

  return {
    count: safeSets.length,
    totalKva: Number(totalKva.toFixed(1)),
    totalKw: Number(totalKw.toFixed(1)),
    effectivePowerFactor,
    totalLitresPerHour: Number(totalLitresPerHour.toFixed(2)),
    totalDailyLitres: Number(totalDailyLitres.toFixed(2)),
    totalDailyGrossSpend: Number(totalDailyGrossSpend.toFixed(2)),
    totalDailyEnergyKwh: Number(totalDailyEnergyKwh.toFixed(2)),
    weightedAvgRunHours,
    maxRunHours,
    effectiveDieselPricePerLitre,
    primaryDieselPrice,
  };
}
