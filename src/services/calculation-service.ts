// ============================================================
// BESStimate Authoritative Server-Side Calculation Service
// Executes sizing, viability, and BOM exclusively in Node.js.
// Client-supplied calculations are NEVER trusted or persisted.
// ============================================================

import { createHash } from "crypto";
import { calculateViabilityAndSizing } from "@/lib/engine";
import { generateBOM } from "@/lib/bom-generator";
import { DEFAULT_ASSUMPTIONS, type Assumptions } from "@/lib/assumptions";
import type { SurveyRecord } from "@/lib/survey-context";
import type {
  CalculationInput,
  ViabilityResult,
  SizingOption,
  SizingOptionType,
  BOMSchedule,
} from "@/lib/types";

export const ENGINE_VERSION = "v1.0.0-baseline";

export class CalculationValidationError extends Error {
  public statusCode = 400;
  constructor(message: string, public errors: string[] = []) {
    super(message);
    this.name = "CalculationValidationError";
  }
}

export interface AuthoritativeCalculationOutput {
  engineVersion: string;
  inputHash: string;
  calculatedAt: string;
  appliedAssumptions: Assumptions;
  assumptions: Assumptions;
  viability: ViabilityResult;
  sizing: SizingOption[];
  boms: Record<SizingOptionType, BOMSchedule>;
}

/**
 * Normalizes survey record into canonical data inputs for calculation,
 * discarding any pre-computed client results or ephemeral timestamps.
 */
export function extractCanonicalInput(record: Partial<SurveyRecord>): CalculationInput {
  if (!record || !record.survey || !record.survey.id) {
    throw new CalculationValidationError("Invalid survey payload: Survey record and ID are required.");
  }

  return {
    survey: record.survey,
    electrical: record.electrical || ({} as any),
    dgSets: record.dgSets || [],
    solar: record.solar || ({} as any),
    outage: record.outage || ({} as any),
    loads: record.loads || [],
    readings: record.readings || [],
    bills: record.bills || [],
    tariff: record.tariff || ({} as any),
    criticalLoads: record.criticalLoads || [],
    backupReq: record.backupReq || ({} as any),
    objectives: record.objectives || [],
    feasibility: record.feasibility || ({} as any),
  };
}

/**
 * Validates engineering assumptions and numeric boundary conditions.
 */
export function validateAssumptions(assumptions: Partial<Assumptions>): string[] {
  const errors: string[] = [];

  if (assumptions.dodPercent !== undefined) {
    if (typeof assumptions.dodPercent !== "number" || isNaN(assumptions.dodPercent) || assumptions.dodPercent < 50 || assumptions.dodPercent > 100) {
      errors.push("dodPercent must be a number between 50 and 100 (%).");
    }
  }

  if (assumptions.roundTripEfficiency !== undefined) {
    if (typeof assumptions.roundTripEfficiency !== "number" || isNaN(assumptions.roundTripEfficiency) || assumptions.roundTripEfficiency < 70 || assumptions.roundTripEfficiency > 99) {
      errors.push("roundTripEfficiency must be a number between 70 and 99 (%).");
    }
  }

  if (assumptions.eolSoHPercent !== undefined) {
    if (typeof assumptions.eolSoHPercent !== "number" || isNaN(assumptions.eolSoHPercent) || assumptions.eolSoHPercent < 50 || assumptions.eolSoHPercent > 100) {
      errors.push("eolSoHPercent must be a number between 50 and 100 (%).");
    }
  }

  if (assumptions.reserveMarginPercent !== undefined) {
    if (typeof assumptions.reserveMarginPercent !== "number" || isNaN(assumptions.reserveMarginPercent) || assumptions.reserveMarginPercent < 0 || assumptions.reserveMarginPercent > 50) {
      errors.push("reserveMarginPercent must be a number between 0 and 50 (%).");
    }
  }

  if (assumptions.installedCostPerKwh !== undefined && assumptions.installedCostPerKwh !== null) {
    if (typeof assumptions.installedCostPerKwh !== "number" || isNaN(assumptions.installedCostPerKwh) || assumptions.installedCostPerKwh <= 0) {
      errors.push("installedCostPerKwh must be a positive number (> 0).");
    }
  }

  if (assumptions.installedCostPerKw !== undefined && assumptions.installedCostPerKw !== null) {
    if (typeof assumptions.installedCostPerKw !== "number" || isNaN(assumptions.installedCostPerKw) || assumptions.installedCostPerKw < 0) {
      errors.push("installedCostPerKw must be a non-negative number (>= 0).");
    }
  }

  if (assumptions.minPcsKw !== undefined && assumptions.minPcsKw !== null) {
    if (typeof assumptions.minPcsKw !== "number" || isNaN(assumptions.minPcsKw) || assumptions.minPcsKw <= 0) {
      errors.push("minPcsKw must be a positive number (> 0).");
    }
  }

  if (assumptions.annualOperatingDays !== undefined) {
    if (typeof assumptions.annualOperatingDays !== "number" || isNaN(assumptions.annualOperatingDays) || assumptions.annualOperatingDays < 1 || assumptions.annualOperatingDays > 365) {
      errors.push("annualOperatingDays must be between 1 and 365.");
    }
  }

  if (assumptions.analysisPeriodYears !== undefined && assumptions.analysisPeriodYears !== null) {
    if (typeof assumptions.analysisPeriodYears !== "number" || isNaN(assumptions.analysisPeriodYears) || assumptions.analysisPeriodYears < 1 || assumptions.analysisPeriodYears > 30) {
      errors.push("analysisPeriodYears must be between 1 and 30.");
    }
  }

  return errors;
}

/**
 * Validates survey physical and electrical boundaries.
 */
export function validateSurveyInputs(input: CalculationInput): string[] {
  const errors: string[] = [];

  if (input.electrical?.sanctionedLoadKw !== undefined && input.electrical.sanctionedLoadKw < 0) {
    errors.push("sanctionedLoadKw cannot be negative.");
  }

  if (input.solar?.kwpInstalled !== undefined && input.solar.kwpInstalled < 0) {
    errors.push("kwpInstalled solar capacity cannot be negative.");
  }

  if (input.outage?.avgOutagesPerMonth !== undefined && input.outage.avgOutagesPerMonth < 0) {
    errors.push("avgOutagesPerMonth cannot be negative.");
  }

  if (input.outage?.avgDurationMinutes !== undefined && input.outage.avgDurationMinutes < 0) {
    errors.push("avgDurationMinutes cannot be negative.");
  }

  if (input.feasibility?.areaLengthM !== undefined && input.feasibility.areaLengthM < 0) {
    errors.push("feasibility areaLengthM cannot be negative.");
  }

  if (input.feasibility?.areaWidthM !== undefined && input.feasibility.areaWidthM < 0) {
    errors.push("feasibility areaWidthM cannot be negative.");
  }

  if (input.feasibility?.distanceToPanelM !== undefined && input.feasibility.distanceToPanelM < 0) {
    errors.push("feasibility distanceToPanelM cannot be negative.");
  }

  return errors;
}

/**
 * Computes deterministic SHA-256 hash of canonical calculation inputs.
 */
export function computeInputHash(
  input: CalculationInput,
  assumptions: Assumptions = DEFAULT_ASSUMPTIONS
): string {
  // Extract strictly the mathematical fields to ensure invariant hashing
  const normalized = {
    institution: input.survey.institutionName?.trim() || "",
    sanctionedLoadKw: input.electrical?.sanctionedLoadKw || 0,
    contractDemandKva: input.electrical?.contractDemandKva || 0,
    supplyVoltage: input.electrical?.supplyVoltage || 0,
    dgSets: (input.dgSets || []).map((dg) => ({
      kva: dg.kvaRating || 0,
      powerFactor: dg.powerFactor || 0.8,
      avgRunHoursDay: dg.avgRunHoursDay || 0,
      litresPerHour: dg.litresPerHour || 0,
      dieselCostPerLitre: dg.dieselCostPerLitre || 0,
    })),
    solarKwp: input.solar?.kwpInstalled || 0,
    outagesPerMonth: input.outage?.avgOutagesPerMonth || 0,
    outageDurationMinutes: input.outage?.avgDurationMinutes || 0,
    tariffRate: input.tariff?.energyChargePerKwh || 0,
    criticalLoads: (input.criticalLoads || [])
      .filter((c) => c.selected)
      .map((c) => ({ name: c.customName || "", kw: c.kw })),
    requiredBackupHours: input.backupReq?.requiredBackupHours || 0,
    totalCriticalKw: input.backupReq?.totalCriticalKw || 0,
    areaLengthM: input.feasibility?.areaLengthM || 0,
    areaWidthM: input.feasibility?.areaWidthM || 0,
    assumptions: {
      dod: assumptions.dodPercent,
      rte: assumptions.roundTripEfficiency,
      eol: assumptions.eolSoHPercent,
      reserve: assumptions.reserveMarginPercent,
      capexKwh: assumptions.installedCostPerKwh,
      capexKw: assumptions.installedCostPerKw,
      minPcsKw: assumptions.minPcsKw ?? null,
    },
  };

  const serialized = JSON.stringify(normalized, Object.keys(normalized).sort());
  return createHash("sha256").update(serialized).digest("hex");
}

/**
 * Primary Authoritative Calculation Entry Point.
 * Accepts raw survey data and approved overrides; verifies all inputs;
 * executes the engine and BOM generator in Node.js; returns unified results.
 */
export async function calculateAuthoritativeResults(
  surveyRecord: Partial<SurveyRecord>,
  approvedOverrides?: Partial<Assumptions>,
  baseAssumptions?: Assumptions
): Promise<AuthoritativeCalculationOutput> {
  // 1. Extract canonical inputs (discards any client-supplied viability/sizing)
  const canonicalInput = extractCanonicalInput(surveyRecord);

  // 2. Resolve and merge assumptions
  const baseline = baseAssumptions || DEFAULT_ASSUMPTIONS;
  const mergedAssumptions: Assumptions = {
    ...baseline,
    ...(surveyRecord?.assumptions || {}),
    ...(approvedOverrides || {}),
  };

  // 3. Validate inputs & assumptions
  const assumptionErrors = validateAssumptions(mergedAssumptions);
  const inputErrors = validateSurveyInputs(canonicalInput);
  const allErrors = [...assumptionErrors, ...inputErrors];

  if (allErrors.length > 0) {
    throw new CalculationValidationError(
      `Calculation rejected: Validation failed with ${allErrors.length} errors.`,
      allErrors
    );
  }

  // 4. Compute canonical input hash
  const inputHash = computeInputHash(canonicalInput, mergedAssumptions);

  // 5. Execute authoritative sizing & viability engine (Pure Node.js execution)
  const { viability, sizing } = calculateViabilityAndSizing({
    ...canonicalInput,
    assumptions: mergedAssumptions,
  });

  // 6. Execute authoritative BOM generation for each sizing option
  const surveyId = canonicalInput.survey.id;
  const boms: Record<SizingOptionType, BOMSchedule> = {} as any;

  for (const option of sizing) {
    const bom = generateBOM(
      surveyId,
      option.optionType,
      option.powerKw,
      option.energyKwh,
      mergedAssumptions
    );
    boms[option.optionType] = bom;
  }

  return {
    engineVersion: ENGINE_VERSION,
    inputHash,
    calculatedAt: new Date().toISOString(),
    appliedAssumptions: mergedAssumptions,
    assumptions: mergedAssumptions,
    viability,
    sizing,
    boms,
  };
}
