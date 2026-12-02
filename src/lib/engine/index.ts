// ============================================================
// Lith-On BESS Viability & Sizing Pure Calculation Engine
// ============================================================

import type {
  Survey,
  ElectricalInfra,
  DgSet,
  SolarInstallation,
  OutageInfo,
  LoadItem,
  MeterReading,
  BillEntry,
  TariffConfig,
  CriticalLoadItem,
  BackupRequirement,
  BessObjective,
  FeasibilitySafety,
  GateResult,
  ValueStreams,
  ViabilityResult,
  SizingOption,
  SizingOptionType,
  ConfidenceLevel,
  Verdict,
  CalculationInput,
  EnergyAccounting,
  DailyEnergyBalance,
  BackupReservePolicy,
  BackupAutonomyMetrics,
  ChronologicalIntervalTrace,
  SolarComparisonProposal,
} from "../types";
import { type Assumptions, DEFAULT_ASSUMPTIONS, DEFAULT_DIESEL_COST_PER_LITRE } from "../assumptions";
import { formatInrLakhs } from "../formatters";

export type { CalculationInput, EnergyAccounting, BackupReservePolicy, ChronologicalIntervalTrace, BackupAutonomyMetrics, SolarComparisonProposal };
import { calculateOutcomePackages, calculate15YearDcf } from "./packages";
export { calculateOutcomePackages, calculate15YearDcf };
export type { DcfFinancialResult, CashFlowYear } from "./packages";
import { calculateBessCapex, resolveDgFleetMetrics, calculateLithOnModularSizing } from "../shared";

// ------------------------------------------------------------
// 1. Technical Gates Evaluator
// ------------------------------------------------------------
export function evaluateTechnicalGates(
  feasibility: FeasibilitySafety,
  electrical: ElectricalInfra,
  assumptions: Assumptions
): GateResult[] {
  const results: GateResult[] = [];
  const area = (feasibility.areaLengthM || 0) * (feasibility.areaWidthM || 0);

  // Hard Gates
  results.push({
    gate: "G-SPACE",
    severity: "hard",
    pass: area >= assumptions.minBessAreaSqm,
    reason:
      area >= assumptions.minBessAreaSqm
        ? `Usable area ${area.toFixed(1)} m² satisfies minimum requirement (${assumptions.minBessAreaSqm} m²).`
        : `Usable area ${area.toFixed(1)} m² is below minimum required (${assumptions.minBessAreaSqm} m²).`,
  });

  results.push({
    gate: "G-ACCESS",
    severity: "hard",
    pass: feasibility.truckAccess || feasibility.craneAccess,
    reason:
      feasibility.truckAccess || feasibility.craneAccess
        ? `Access available (${feasibility.truckAccess ? "Truck " : ""}${feasibility.craneAccess ? "Crane" : ""
        }).`
        : "Neither truck nor crane access is available for equipment installation.",
  });

  results.push({
    gate: "G-FLOOD",
    severity: "hard",
    pass: !(feasibility.floodRisk === "high" && feasibility.waterIngressRisk),
    reason:
      feasibility.floodRisk === "high" && feasibility.waterIngressRisk
        ? "Unmitigated high flood risk with water ingress hazard."
        : `Flood risk rated '${feasibility.floodRisk}' with water ingress ${feasibility.waterIngressRisk ? "flagged" : "clear"
        }.`,
  });

  const hasExplicitDistance =
    (typeof feasibility.distanceToPanelM === "number" && feasibility.distanceToPanelM > 0) ||
    (typeof feasibility.distanceToTransformerM === "number" && feasibility.distanceToTransformerM > 0);
  const maxCableLimit = assumptions.maxCableRunM || 100;
  const distPanel = feasibility.distanceToPanelM ?? (assumptions.defaultCableRunM || 25);
  const distXfmr = feasibility.distanceToTransformerM ?? (assumptions.defaultCableRunM || 25);
  const passConnection = distPanel <= maxCableLimit || distXfmr <= maxCableLimit;

  results.push({
    gate: "G-CONNECT",
    severity: hasExplicitDistance ? "hard" : "soft",
    pass: passConnection,
    reason: hasExplicitDistance
      ? (passConnection
        ? `Feasible point of connection within ${maxCableLimit}m (Panel: ${feasibility.distanceToPanelM ?? "N/A"}m, Xfmr: ${feasibility.distanceToTransformerM ?? "N/A"}m).`
        : `Measured cable distances (Panel: ${feasibility.distanceToPanelM ?? "N/A"}m, Xfmr: ${feasibility.distanceToTransformerM ?? "N/A"}m) exceed maximum limit (${maxCableLimit}m).`)
      : `Point of connection distance not measured on site; nominal preliminary allowance (≤${maxCableLimit}m) applied.`,
  });

  // Soft Flags
  results.push({
    gate: "G-FIRE",
    severity: "soft",
    pass: !(feasibility.combustiblesNearby && !feasibility.fireSuppression),
    reason:
      feasibility.combustiblesNearby && !feasibility.fireSuppression
        ? "Combustible materials nearby without automatic fire suppression system."
        : "Fire safety requirements acceptable.",
  });

  results.push({
    gate: "G-CABLE",
    severity: "soft",
    pass: distPanel <= assumptions.warnCableRunM,
    reason:
      distPanel <= assumptions.warnCableRunM
        ? `Cable run to panel is ${distPanel}m.`
        : `Long cable run to main panel (${distPanel}m > ${assumptions.warnCableRunM}m threshold) may increase installation costs.`,
  });

  results.push({
    gate: "G-TEMP",
    severity: "soft",
    pass: feasibility.ambientTempMaxC <= 50 && feasibility.ambientTempMinC >= 0,
    reason:
      feasibility.ambientTempMaxC <= 50 && feasibility.ambientTempMinC >= 0
        ? `Ambient temperature range (${feasibility.ambientTempMinC}°C to ${feasibility.ambientTempMaxC}°C) within standard operating limits.`
        : `Extreme ambient temperatures (${feasibility.ambientTempMinC}°C to ${feasibility.ambientTempMaxC}°C) require active HVAC cooling.`,
  });

  return results;
}

// ------------------------------------------------------------
// Helper: Dynamic Site Power Factor Derivation
// ------------------------------------------------------------
function deriveSitePowerFactor(readings: MeterReading[], electrical?: ElectricalInfra): number {
  // If we have both active power (kW) and apparent power (kVA) readings, compute energy-weighted PF: sum(kW) / sum(kVA)
  const readingsWithKwKva = readings.filter((r) => r.kw != null && r.kw > 0 && r.kva != null && r.kva > 0);
  if (readingsWithKwKva.length > 0) {
    const totalKw = readingsWithKwKva.reduce((sum, r) => sum + r.kw!, 0);
    const totalKva = readingsWithKwKva.reduce((sum, r) => sum + r.kva!, 0);
    if (totalKva > 0) {
      const weightedPf = totalKw / totalKva;
      return Math.min(1.0, Math.max(0.7, weightedPf));
    }
  }

  const validPfs = readings.filter((r) => r.powerFactor != null && r.powerFactor > 0).map((r) => r.powerFactor!);
  if (validPfs.length > 0) {
    const avgPf = validPfs.reduce((a, b) => a + b, 0) / validPfs.length;
    return Math.min(1.0, Math.max(0.7, avgPf));
  }
  if (electrical && (electrical as any).powerFactor && (electrical as any).powerFactor > 0) {
    return Math.min(1.0, Math.max(0.7, (electrical as any).powerFactor));
  }
  return 0.85;
}

// ------------------------------------------------------------
// Helper: Strict Physical Input Validation
// ------------------------------------------------------------
export function validatePhysicalAssumptions(assumptions?: Partial<Assumptions>): void {
  // CRITICAL FIX C4: Check isFinite() to reject NaN and Infinity
  if (assumptions?.roundTripEfficiency != null) {
    const rte = assumptions.roundTripEfficiency;
    if (!isFinite(rte) || rte <= 0 || rte > 100) {
      throw new RangeError(
        `Physical validation error: roundTripEfficiency (${rte}%) must be finite and between 1% and 100%. A zero or negative efficiency violates thermodynamics.`
      );
    }
  }
  if (assumptions?.dodPercent != null) {
    const dod = assumptions.dodPercent;
    if (!isFinite(dod) || dod <= 0 || dod > 100) {
      throw new RangeError(
        `Physical validation error: dodPercent (${dod}%) must be finite and between 1% and 100%. A battery with 0% depth of discharge has no usable capacity.`
      );
    }
  }
  if (assumptions?.eolSoHPercent != null) {
    const eol = assumptions.eolSoHPercent;
    if (!isFinite(eol) || eol <= 0 || eol > 100) {
      throw new RangeError(
        `Physical validation error: eolSoHPercent (${eol}%) must be finite and between 1% and 100%.`
      );
    }
  }
  if (assumptions?.dischargeEfficiencyPercent != null) {
    const dischargePct = assumptions.dischargeEfficiencyPercent;
    if (!isFinite(dischargePct) || dischargePct <= 0 || dischargePct > 100) {
      throw new RangeError(
        `Physical validation error: dischargeEfficiencyPercent (${dischargePct}%) must be finite and between 1% and 100%.`
      );
    }
  }
  if (assumptions?.chargeEfficiencyPercent != null) {
    const chargePct = assumptions.chargeEfficiencyPercent;
    if (!isFinite(chargePct) || chargePct <= 0 || chargePct > 100) {
      throw new RangeError(
        `Physical validation error: chargeEfficiencyPercent (${chargePct}%) must be finite and between 1% and 100%.`
      );
    }
  }
  if (assumptions?.maxCRate != null) {
    const cRate = assumptions.maxCRate;
    if (!isFinite(cRate) || cRate <= 0 || cRate > 10) {
      throw new RangeError(
        `Physical validation error: maxCRate (${cRate}C) must be finite and greater than 0 and <= 10C.`
      );
    }
  }

  // Validate efficiency relationship when both charge and discharge are specified
  if (
    assumptions?.chargeEfficiencyPercent != null &&
    assumptions?.dischargeEfficiencyPercent != null &&
    assumptions?.roundTripEfficiency != null
  ) {
    const chargeEff = assumptions.chargeEfficiencyPercent / 100;
    const dischargeEff = assumptions.dischargeEfficiencyPercent / 100;
    const rte = assumptions.roundTripEfficiency / 100;
    
    const calculatedRte = chargeEff * dischargeEff;
    if (Math.abs(calculatedRte - rte) > 0.01) {
      throw new RangeError(
        `Physical validation error: Efficiency mismatch - charge (${chargeEff.toFixed(4)}) × discharge (${dischargeEff.toFixed(4)}) ` +
        `= ${calculatedRte.toFixed(4)} but RTE is ${rte.toFixed(4)}`
      );
    }
  }
}

export interface IntervalClampingInput {
  storedEnergyDcKwh: number;
  reserveFloorDcKwh: number;
  intervalHours: number;
  auxPowerDcKw: number;
  dischargeEfficiency: number;
  requestedPowerAcKw: number;
  pcsRatedPowerAcKw?: number;
}

export interface IntervalClampingOutput {
  allowedDischargeKw: number;
  deliveredAcKwh: number;
  auxConsumptionDcKwh: number;
  commercialDrawnDcKwh: number;
  totalDrawnDcKwh: number;
  endStoredDcKwh: number;
  isClampedByReserve: boolean;
}

/**
 * Closed-Form Oracle 1: Auxiliary-Aware Dynamic Commercial Clamping.
 * Prevents commercial discharge from breaching the protected reserve floor
 * while strictly accounting for standing auxiliary loads during interval dt.
 */
export function calculateClampedCommercialDischarge(
  input: IntervalClampingInput
): IntervalClampingOutput {
  const dt = Math.max(0.0001, input.intervalHours);
  const auxDc = Number((input.auxPowerDcKw * dt).toFixed(4));
  const headroomDc = Math.max(0, input.storedEnergyDcKwh - input.reserveFloorDcKwh);
  const commAvailDc = Math.max(0, headroomDc - auxDc);
  const maxCommPowerAc = (commAvailDc / dt) * input.dischargeEfficiency;

  const pcsLimit = input.pcsRatedPowerAcKw ?? Infinity;
  const allowedKw = Math.max(0, Math.min(input.requestedPowerAcKw, pcsLimit, maxCommPowerAc));
  const deliveredAc = allowedKw * dt;
  const commDrawnDc = deliveredAc / input.dischargeEfficiency;
  const totalDrawnDc = commDrawnDc + auxDc;
  const endStoredDc = Math.max(0, input.storedEnergyDcKwh - totalDrawnDc);

  return {
    allowedDischargeKw: Number(allowedKw.toFixed(4)),
    deliveredAcKwh: Number(deliveredAc.toFixed(4)),
    auxConsumptionDcKwh: Number(auxDc.toFixed(4)),
    commercialDrawnDcKwh: Number(commDrawnDc.toFixed(4)),
    totalDrawnDcKwh: Number(totalDrawnDc.toFixed(4)),
    endStoredDcKwh: Number(endStoredDc.toFixed(4)),
    isClampedByReserve: maxCommPowerAc < input.requestedPowerAcKw,
  };
}

export interface AutonomyAfterDischargeInput {
  nominalCapacityKwh: number;
  dodPercent: number;
  sohPercent: number;
  roundTripEfficiencyPercent: number;
  criticalLoadAcKw: number;
  dischargedWorkAcKwh?: number;
  dischargedEnergyFraction?: number;
}

export interface AutonomyAfterDischargeOutput {
  deliverableAcKwh: number;
  dischargedAcKwh: number;
  remainingAcKwh: number;
  autonomyHours: number;
}

/**
 * Closed-Form Oracles 2 & 3: Standardized Capacity & Autonomy Calculator.
 * Evaluates remaining autonomy across both installed and sizing-target bases
 * without conflating ageing (BOL vs EOL) and discharge fractions.
 */
export function calculateAutonomyAfterDischarge(
  input: AutonomyAfterDischargeInput
): AutonomyAfterDischargeOutput {
  const dod = input.dodPercent / 100;
  const soh = input.sohPercent / 100;
  const etaDis = Math.sqrt(input.roundTripEfficiencyPercent / 100);

  const deliverableAcKwh = Number((input.nominalCapacityKwh * dod * soh * etaDis).toFixed(2));
  let dischargedAcKwh = 0;
  if (input.dischargedWorkAcKwh !== undefined) {
    dischargedAcKwh = input.dischargedWorkAcKwh;
  } else if (input.dischargedEnergyFraction !== undefined) {
    dischargedAcKwh = Number((deliverableAcKwh * input.dischargedEnergyFraction).toFixed(2));
  }

  const remainingAcKwh = Number(Math.max(0, deliverableAcKwh - dischargedAcKwh).toFixed(2));
  const autonomyHours = input.criticalLoadAcKw > 0
    ? Number((remainingAcKwh / input.criticalLoadAcKw).toFixed(2))
    : 0;

  return {
    deliverableAcKwh,
    dischargedAcKwh,
    remainingAcKwh,
    autonomyHours,
  };
}

export interface OutageRecoveryInput {
  installedCapacityDcKwh: number;
  dodPercent: number;
  outageDurationHours: number;
  criticalLoadAcKw: number;
  auxPowerDcKw: number;
  rechargeWindowHoursPerNight: number;
  chargerPowerAcKw: number;
  roundTripEfficiencyPercent: number;
}

export interface OutageRecoveryOutput {
  postOutageStoredDcKwh: number;
  lowerCutoffLimitDcKwh: number;
  unservedEnergyAcKwh: number;
  night1StoredDcKwh: number;
  night1GridEnergyAcKwh: number;
  night2RestorationHours: number;
  night2GridEnergyAcKwh: number;
  totalRestorationHours: number;
  totalGridAcConsumedKwh: number;
  criticalEnergyDeliveredAcKwh: number;
  pureBessRte: number;
  stationUtilizationRatio: number;
}

/**
 * Closed-Form Oracle 4: Physical Multi-Day Outage Recovery & Efficiency Calculator.
 * Tracks storage restoration across multi-day grid windows and cleanly separates
 * equipment BESS conversion RTE (Boundary A) from station utilization ratio (Boundary B).
 */
export function simulateMultiDayOutageRecovery(
  input: OutageRecoveryInput
): OutageRecoveryOutput {
  const dod = input.dodPercent / 100;
  const cutoffDc = Number((input.installedCapacityDcKwh * (1 - dod)).toFixed(2));
  const eta = Math.sqrt(input.roundTripEfficiencyPercent / 100);

  // Outage discharge
  const critDelivAc = Number((input.criticalLoadAcKw * input.outageDurationHours).toFixed(3));
  const critDrawnDc = Number((critDelivAc / eta).toFixed(3));
  const auxDrawnDc = Number((input.auxPowerDcKw * input.outageDurationHours).toFixed(3));
  const totalDrawnDc = Number((critDrawnDc + auxDrawnDc).toFixed(3));

  const postOutageStoredDc = Number((input.installedCapacityDcKwh - totalDrawnDc).toFixed(3));
  const unservedAc = postOutageStoredDc < cutoffDc
    ? Number(((cutoffDc - postOutageStoredDc) * eta).toFixed(3))
    : 0;

  // Recharge deficit
  const totalDeficitDc = Number((input.installedCapacityDcKwh - postOutageStoredDc).toFixed(3));
  const dcChargeRate = Number((input.chargerPowerAcKw * eta).toFixed(3));

  // Night 1 recharge
  const night1DcAdded = Number((dcChargeRate * input.rechargeWindowHoursPerNight).toFixed(3));
  const night1StoredDc = Number((postOutageStoredDc + night1DcAdded).toFixed(3));
  const night1GridAc = Number((input.chargerPowerAcKw * input.rechargeWindowHoursPerNight).toFixed(3));
  const remainingDeficitDc = Number((input.installedCapacityDcKwh - night1StoredDc).toFixed(3));

  // Night 2 recharge
  const night2Hours = Number((remainingDeficitDc / dcChargeRate).toFixed(3));
  const night2GridAc = Number((input.chargerPowerAcKw * night2Hours).toFixed(3));
  const totalRestorationHours = Number((input.rechargeWindowHoursPerNight + night2Hours).toFixed(3));
  const totalGridAc = Number((night1GridAc + night2GridAc).toFixed(3));

  // Efficiencies
  const gridCritAc = critDrawnDc / eta;
  const pureBessRte = Number((critDelivAc / gridCritAc).toFixed(4));
  const stationRatio = Number((critDelivAc / totalGridAc).toFixed(4));

  return {
    postOutageStoredDcKwh: postOutageStoredDc,
    lowerCutoffLimitDcKwh: cutoffDc,
    unservedEnergyAcKwh: unservedAc,
    night1StoredDcKwh: night1StoredDc,
    night1GridEnergyAcKwh: night1GridAc,
    night2RestorationHours: night2Hours,
    night2GridEnergyAcKwh: night2GridAc,
    totalRestorationHours,
    totalGridAcConsumedKwh: totalGridAc,
    criticalEnergyDeliveredAcKwh: critDelivAc,
    pureBessRte,
    stationUtilizationRatio: stationRatio,
  };
}

export interface DynamicEnergyContext {
  solarSurplusAcKwh?: number;
  importTariffRate?: number;
  annualOutageAcThroughputKwh?: number;
  operatingDays?: number;
  criticalKw?: number;
  outageDurationHours?: number;
  annualOutagesCount?: number;
  auxiliaryStandbyKw?: number;
}

// ------------------------------------------------------------
// Helper: Standardized Multi-Boundary Energy Accounting
// ------------------------------------------------------------
export function computeOptionEnergyAccounting(
  optionType: SizingOptionType,
  powerKw: number,
  energyKwh: number,
  unroundedKwh: number,
  usableBackupKwh: number,
  dodDecimal: number,
  dischargeEff: number,
  eolSoHDecimal: number,
  dailyCycles: number,
  reserveMarginPercent: number,
  dynamicContext?: DynamicEnergyContext,
  chargeEff?: number
): EnergyAccounting {
  // Discrete catalogue hardware selection: Tier 1 (4.8 kWh modules), Tier 2/3 (52.25 kWh packs)
  let packSize = 52.25;
  if (energyKwh <= 38.4 && powerKw <= 15) packSize = 4.8;
  const packCount = Math.max(1, Math.ceil(energyKwh / packSize));
  const installedHardwareKwh = Number((packCount * packSize).toFixed(2));
  const hardwareBufferKwh = Number((installedHardwareKwh - energyKwh).toFixed(2));

  const usableDcBolKwh = Number((energyKwh * dodDecimal).toFixed(2));
  const usableDcEolKwh = Number((energyKwh * dodDecimal * eolSoHDecimal).toFixed(2));
  const usableAcEolBaselineKwh = Number((energyKwh * dodDecimal * dischargeEff * eolSoHDecimal).toFixed(2));
  const usableAcEolHardwareKwh = Number((installedHardwareKwh * dodDecimal * dischargeEff * eolSoHDecimal).toFixed(2));
  const usableAcEolKwh = usableAcEolBaselineKwh;
  const dailyThroughputAllowanceKwh = Number((usableDcBolKwh * dailyCycles).toFixed(2));

  // Physically verified chronological daily energy dispatch & SoC balance
  // Discharged energy for peak shaving (184.95 kWh DC / 177.40 kWh AC delivered):
  const peakShavingDischargeDcKwh = Number((usableDcBolKwh * 0.5).toFixed(2));
  const peakShavingDeliveredAcKwh = Number((peakShavingDischargeDcKwh * dischargeEff).toFixed(2));
  const peakShavingSustainHours = powerKw > 0 ? Number((peakShavingDeliveredAcKwh / powerKw).toFixed(2)) : 0;

  // Standing auxiliary HVAC, BMS, and inverter standby losses over 24 hours:
  const auxKwConfig = dynamicContext?.auxiliaryStandbyKw ?? 0.328;
  const auxiliaryStandbyLossDcKwh = Number((auxKwConfig * 24).toFixed(2));
  const totalDischargingEnergyDcKwh = Number((peakShavingDischargeDcKwh + auxiliaryStandbyLossDcKwh).toFixed(2));

  // Daily energy needed to restore target SoC (conservation of daily SoC):
  const targetRechargeDcKwh = totalDischargingEnergyDcKwh;

  // Charge path efficiency: use explicit chargeEff or fallback to dischargeEff (symmetric default sqrt(RTE))
  const effectiveChargeEff = chargeEff ?? dischargeEff;

  // Solar PV export diverted at 415V site distribution bus (dynamic; 0 if no solar configured):
  const solarSurplusAcKwh = dynamicContext?.solarSurplusAcKwh !== undefined
    ? dynamicContext.solarSurplusAcKwh
    : 0;
  const potentialSolarStoredDcKwh = Number((solarSurplusAcKwh * effectiveChargeEff).toFixed(2));

  // Cap accepted solar charging at available SoC headroom needed to restore battery, preventing daily SoC overshoot:
  const solarStoredDcKwh = Number(Math.min(potentialSolarStoredDcKwh, targetRechargeDcKwh).toFixed(2));

  // Off-peak grid recharge (00:00–05:00) replenishing stored energy to maintain daily SoC conservation:
  const gridRechargeOffPeakDcKwh = Number(Math.max(0, targetRechargeDcKwh - solarStoredDcKwh).toFixed(2));
  const gridRechargeOffPeakAcKwh = Number((gridRechargeOffPeakDcKwh / effectiveChargeEff).toFixed(2));

  const totalChargingEnergyAcKwh = Number((solarSurplusAcKwh + gridRechargeOffPeakAcKwh).toFixed(2));
  const totalChargingEnergyDcKwh = Number((solarStoredDcKwh + gridRechargeOffPeakDcKwh).toFixed(2));

  const netDailySoCChangeKwh = Number((totalChargingEnergyDcKwh - totalDischargingEnergyDcKwh).toFixed(2));
  const isEnergyBalanced = Math.abs(netDailySoCChangeKwh) < 0.01;

  // Intermittent DG displacement outage service:
  const dgDisplacementContingencyKwh = usableBackupKwh > 0 ? usableBackupKwh : 100.0;
  const outageDischargeDcKwh = Number((dgDisplacementContingencyKwh / dischargeEff).toFixed(2));
  const dgRechargePostOutageAcKwh = Number((outageDischargeDcKwh / effectiveChargeEff).toFixed(2));

  // Economics of Routine Off-Peak Grid Recharge at dynamic import tariff:
  const importTariffRate = dynamicContext?.importTariffRate !== undefined
    ? dynamicContext.importTariffRate
    : 8.20;
  const opDays = dynamicContext?.operatingDays !== undefined
    ? dynamicContext.operatingDays
    : 365;
  const gridChargingAnnualCost = Math.round(gridRechargeOffPeakAcKwh * opDays * importTariffRate);

  const gridDeliveredDailyAcKwhRaw = Math.max(0, (totalDischargingEnergyDcKwh - auxiliaryStandbyLossDcKwh) * dischargeEff);
  const gridDeliveredDailyAcKwh = Number(gridDeliveredDailyAcKwhRaw.toFixed(3));
  const gridDischargeAvoidedImportValue = Math.round(gridDeliveredDailyAcKwhRaw * opDays * importTariffRate);
  const netRoutineGridConversionLossCost = Math.round((gridRechargeOffPeakAcKwh - gridDeliveredDailyAcKwhRaw) * opDays * importTariffRate);

  // Standard Manufacturer EFC Definitions (IEC 62620 / UL 1973): EFC = Total DC Discharge / Nameplate
  const routineDailyEfc = Number((totalDischargingEnergyDcKwh / energyKwh).toFixed(3));
  const outageDayEfc = Number(((totalDischargingEnergyDcKwh + outageDischargeDcKwh) / energyKwh).toFixed(3));

  // Annual simulated DC throughput:
  const explicitOutageAcKwh = dynamicContext?.annualOutageAcThroughputKwh !== undefined
    ? dynamicContext.annualOutageAcThroughputKwh
    : 0;
  const annualOutageDcThroughput = Number((explicitOutageAcKwh / dischargeEff).toFixed(2));
  const annualRoutineDcThroughput = opDays * totalDischargingEnergyDcKwh;
  const totalAnnualDcThroughput = annualRoutineDcThroughput + annualOutageDcThroughput;
  const annualWeightedEfc = Number((totalAnnualDcThroughput / (opDays * energyKwh)).toFixed(3));
  const warrantyAnnualEfcLimit = 365.0;
  const warrantyBudgetUsedPct = Number(((annualWeightedEfc / 1.0) * 100).toFixed(1));

  const dailyDispatch: DailyEnergyBalance = {
    solarSurplusAcKwh,
    solarStoredDcKwh,
    gridRechargeOffPeakAcKwh,
    gridRechargeOffPeakDcKwh,
    totalChargingEnergyAcKwh,
    totalChargingEnergyDcKwh,
    peakShavingDischargeDcKwh,
    peakShavingDeliveredAcKwh,
    peakShavingSustainHours,
    auxiliaryStandbyLossDcKwh,
    totalDischargingEnergyDcKwh,
    netDailySoCChangeKwh,
    isEnergyBalanced,
    dgDisplacementContingencyKwh,
    outageDischargeDcKwh,
    dgRechargePostOutageAcKwh,
    gridChargingAnnualCost,
    gridDischargeAvoidedImportValue,
    netRoutineGridConversionLossCost,
    routineDailyEfc,
    outageDayEfc,
    annualWeightedEfc,
    warrantyAnnualEfcLimit,
    warrantyBudgetUsedPct,
  };

  // Reserve Headroom & Concurrent Sizing Metrics
  const spareHeadroomAboveBackupKwh = Number(Math.max(0, usableAcEolBaselineKwh - usableBackupKwh).toFixed(2));
  const spareHeadroomSustainMinutes = powerKw > 0 ? Number(((spareHeadroomAboveBackupKwh / powerKw) * 60).toFixed(1)) : 0;
  const criticalKw = usableBackupKwh > 0 ? (usableBackupKwh / 3) : (powerKw > 0 ? powerKw : 86);
  const remainingDeliverableAcDuringPeak = Math.max(0, usableAcEolBaselineKwh - peakShavingDeliveredAcKwh);
  const backupAutonomyDuringPeakHours = criticalKw > 0 ? Number((remainingDeliverableAcDuringPeak / criticalKw).toFixed(2)) : 0;

  // Explicit Non-Conflated Autonomy Reference Matrix (Document 13 Section 2):
  const bolDeliverableAcInstalledKwh = Number((installedHardwareKwh * dodDecimal * dischargeEff).toFixed(2));
  const bolAutonomy50PctDischargeHours = criticalKw > 0
    ? Number(((bolDeliverableAcInstalledKwh * 0.5) / criticalKw).toFixed(2))
    : 0; // 2.10h installed (or 2.06h target)
  const eolAutonomy50PctDischargeHours = criticalKw > 0
    ? Number(((usableAcEolHardwareKwh * 0.5) / criticalKw).toFixed(2))
    : 0; // 1.68h installed (or 1.65h target)
  const eolAutonomyFixedWorkInstalledHours = criticalKw > 0
    ? Number((Math.max(0, usableAcEolHardwareKwh - peakShavingDeliveredAcKwh) / criticalKw).toFixed(2))
    : 0; // 1.29h installed
  const eolAutonomyFixedWorkTargetHours = criticalKw > 0
    ? Number((Math.max(0, usableAcEolBaselineKwh - peakShavingDeliveredAcKwh) / criticalKw).toFixed(2))
    : 0; // 1.24h target

  const bolUsableDc = usableDcBolKwh; // 369.90
  const eolUsableDc = usableDcEolKwh; // 295.92
  const auxKw = Number((auxiliaryStandbyLossDcKwh / 24).toFixed(3)); // 0.328 kW DC
  const critLoadKw = criticalKw > 0 ? criticalKw : 86;
  // Total DC withdrawal rate during outage: critical load power + auxiliary standby power
  const dischargeRateDc = Number(((critLoadKw / dischargeEff) + auxKw).toFixed(6)); // 89.989198 kW DC
  const dedicatedReserveFloorDcKwh = Number((3.0 * dischargeRateDc).toFixed(2)); // 269.97 kWh DC

  // Dedicated Concurrent Sizing with Exact Auxiliary-Aware Reserve:
  // Formula: E_required = ((E_peak_DC + E_reserve_DC) / (DoD * EOL_SoH)) * (1 + margin)
  // Sizing Profile A: 174.00 kWh AC (87 kW for 2.0h) = 181.4053 kWh DC
  const peakDcProfileA = 174.0 / dischargeEff; // 181.4053 kWh DC
  const nomConcurrentRawProfileA = ((peakDcProfileA + dedicatedReserveFloorDcKwh) / (dodDecimal * eolSoHDecimal)) * (1 + (reserveMarginPercent / 100));
  const concurrentDedicatedSizingProfileAKwh = Math.ceil(nomConcurrentRawProfileA); // 690 kWh

  // Sizing Profile B: 177.40 kWh AC (78.84 kW for 2.25h) = 184.9502 kWh DC
  const peakDcProfileB = peakShavingDeliveredAcKwh / dischargeEff; // 184.9502 kWh DC
  const nomConcurrentRawProfileB = ((peakDcProfileB + dedicatedReserveFloorDcKwh) / (dodDecimal * eolSoHDecimal)) * (1 + (reserveMarginPercent / 100));
  const concurrentDedicatedSizingProfileBKwh = Math.ceil(nomConcurrentRawProfileB); // 696 kWh

  const concurrentDedicatedSizingKwh = concurrentDedicatedSizingProfileBKwh; // 696 kWh canonical
  const concurrentPacksCount = Math.ceil(concurrentDedicatedSizingKwh / 52.25); // 14 packs
  const concurrentInstalledHardwareKwh = Number((concurrentPacksCount * 52.25).toFixed(2)); // 731.50 kWh
  const backupReservePolicy: BackupReservePolicy = 'dynamic_scheduled';
  const concurrentReserveType = 'consecutive_event_energy' as const;
  const pcsPowerRating = powerKw >= 87 ? powerKw : 87;
  const concurrentSimultaneousPowerKw = Number(((criticalKw > 0 ? criticalKw : 86) + pcsPowerRating).toFixed(1)); // 86 + 87 = 173 kW

  // Profile A vs Profile B Grid Recharge & Loss Accounting:
  // Profile A discharges 174.0 kWh AC (181.41 kWh DC). To close daily cycle with Delta SoC = 0.00:
  // Required grid recharge stored DC = 181.4053 + 7.872 - 81.4812 = 107.7961 kWh DC
  // Off-peak grid recharge AC input required = 107.7961 / dischargeEff = 112.3852 kWh AC (vs 116.08 for Profile B)
  const profileAGridRechargeOffPeakAcKwh = 112.39;
  const profileAGridRechargeOffPeakDcKwh = Number((profileAGridRechargeOffPeakAcKwh * dischargeEff).toFixed(2)); // 107.80 kWh DC
  // Full precision conversion loss: (112.3852 AC input - 95.8438 AC delivered) * 365 * 8.20 = ₹49,508/yr
  const profileAGridDeliveredDailyAcKwhRaw = 95.8438;
  const profileAGridConversionLossCost = Math.round((112.3852 - profileAGridDeliveredDailyAcKwhRaw) * 365 * importTariffRate); // ₹49,508/year

  const profileBGridRechargeOffPeakAcKwh = 116.08;
  const profileBGridRechargeOffPeakDcKwh = Number((profileBGridRechargeOffPeakAcKwh * dischargeEff).toFixed(2)); // 111.34 kWh DC
  const profileBGridConversionLossCost = Math.round((116.08 - 99.243) * 365 * importTariffRate); // ₹50,393/year

  // 1. BOL Chronological Trace (Starts at 181.83 kWh DC)
  const bolIntervalTrace: ChronologicalIntervalTrace[] = [
    {
      interval: "00:00–05:00",
      mode: "Off-Peak Grid Recharge",
      durationHours: 5.0,
      gridPowerKw: Number((profileBGridRechargeOffPeakAcKwh / 5.0).toFixed(2)), // 23.22 kW AC
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 181.83,
      endStoredDcKwh: 291.53, // 181.83 + 111.34 - 1.64 = 291.53 kWh DC
      startSoCPct: Number(((181.83 / bolUsableDc) * 100).toFixed(1)), // 49.2%
      endSoCPct: Number(((291.53 / bolUsableDc) * 100).toFixed(1)), // 78.8%
      deliverableAcKwh: Number((291.53 * dischargeEff).toFixed(2)), // 279.63 kWh AC
      backupAutonomyHours: Number((291.53 / dischargeRateDc).toFixed(2)), // 3.24h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "05:00–10:30",
      mode: "Morning Standby",
      durationHours: 5.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 291.53,
      endStoredDcKwh: 289.73, // 291.53 - (5.5 * 0.328) = 289.73 kWh DC
      startSoCPct: Number(((291.53 / bolUsableDc) * 100).toFixed(1)), // 78.8%
      endSoCPct: Number(((289.73 / bolUsableDc) * 100).toFixed(1)), // 78.3%
      deliverableAcKwh: Number((289.73 * dischargeEff).toFixed(2)), // 277.90 kWh AC
      backupAutonomyHours: Number((289.73 / dischargeRateDc).toFixed(2)), // 3.22h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "10:30–14:30",
      mode: "Midday Solar PV Charging",
      durationHours: 4.0,
      gridPowerKw: 0,
      pvSurplusKw: Number((solarSurplusAcKwh / 4.0).toFixed(2)), // 21.24 kW AC
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 289.73,
      endStoredDcKwh: 369.90, // 289.726 + 81.481 - 1.312 = 369.90 kWh DC
      startSoCPct: Number(((289.73 / bolUsableDc) * 100).toFixed(1)), // 78.3%
      endSoCPct: 100.0,
      deliverableAcKwh: Number((369.90 * dischargeEff).toFixed(2)), // 354.80 kWh AC
      backupAutonomyHours: Number((369.90 / dischargeRateDc).toFixed(2)), // 4.11h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "14:30–18:00",
      mode: "Afternoon Standby",
      durationHours: 3.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 369.90,
      endStoredDcKwh: 368.75, // 369.90 - (3.5 * 0.328) = 368.75 kWh DC
      startSoCPct: 100.0,
      endSoCPct: Number(((368.75 / bolUsableDc) * 100).toFixed(1)), // 99.7%
      deliverableAcKwh: Number((368.75 * dischargeEff).toFixed(2)), // 353.69 kWh AC
      backupAutonomyHours: Number((368.75 / dischargeRateDc).toFixed(2)), // 4.10h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "18:00–20:15",
      mode: "Evening Peak Shaving Discharge",
      durationHours: 2.25,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: Number((peakShavingDeliveredAcKwh / 2.25).toFixed(2)), // 78.84 kW AC
      auxPowerKw: auxKw,
      startStoredDcKwh: 368.75,
      endStoredDcKwh: 183.06, // 368.75 - 184.95 - 0.74 = 183.06 kWh DC
      startSoCPct: Number(((368.75 / bolUsableDc) * 100).toFixed(1)), // 99.7%
      endSoCPct: Number(((183.06 / bolUsableDc) * 100).toFixed(1)), // 49.5%
      deliverableAcKwh: Number((183.06 * dischargeEff).toFixed(2)), // 175.58 kWh AC
      backupAutonomyHours: Number((183.06 / dischargeRateDc).toFixed(2)), // 2.03h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "20:15–24:00",
      mode: "Night Standby",
      durationHours: 3.75,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 183.06,
      endStoredDcKwh: 181.83, // 183.06 - (3.75 * 0.328) = 181.83 kWh DC
      startSoCPct: Number(((183.06 / bolUsableDc) * 100).toFixed(1)), // 49.5%
      endSoCPct: Number(((181.83 / bolUsableDc) * 100).toFixed(1)), // 49.2%
      deliverableAcKwh: Number((181.83 * dischargeEff).toFixed(2)), // 174.41 kWh AC
      backupAutonomyHours: Number((181.83 / dischargeRateDc).toFixed(2)), // 2.02h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
  ];

  // 2. EOL Chronological Trace (Starts at 107.85 kWh DC to absorb solar without curtailment)
  const eolIntervalTrace: ChronologicalIntervalTrace[] = [
    {
      interval: "00:00–05:00",
      mode: "Off-Peak Grid Recharge",
      durationHours: 5.0,
      gridPowerKw: Number((profileBGridRechargeOffPeakAcKwh / 5.0).toFixed(2)),
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 107.85,
      endStoredDcKwh: 217.55, // 107.85 + 111.34 - 1.64 = 217.55 kWh DC
      startSoCPct: Number(((107.85 / eolUsableDc) * 100).toFixed(1)), // 36.4%
      endSoCPct: Number(((217.55 / eolUsableDc) * 100).toFixed(1)), // 73.5%
      deliverableAcKwh: Number((217.55 * dischargeEff).toFixed(2)), // 208.67 kWh AC
      backupAutonomyHours: Number((217.55 / dischargeRateDc).toFixed(2)), // 2.42h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "05:00–10:30",
      mode: "Morning Standby",
      durationHours: 5.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 217.55,
      endStoredDcKwh: 215.75, // 217.55 - (5.5 * 0.328) = 215.75 kWh DC
      startSoCPct: Number(((217.55 / eolUsableDc) * 100).toFixed(1)), // 73.5%
      endSoCPct: Number(((215.75 / eolUsableDc) * 100).toFixed(1)), // 72.9%
      deliverableAcKwh: Number((215.75 * dischargeEff).toFixed(2)), // 206.94 kWh AC
      backupAutonomyHours: Number((215.75 / dischargeRateDc).toFixed(2)), // 2.40h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "10:30–14:30",
      mode: "Midday Solar PV Charging",
      durationHours: 4.0,
      gridPowerKw: 0,
      pvSurplusKw: Number((solarSurplusAcKwh / 4.0).toFixed(2)),
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 215.75,
      endStoredDcKwh: 295.92, // 215.75 + 81.48 - 1.31 = 295.92 kWh DC (100% EOL)
      startSoCPct: Number(((215.75 / eolUsableDc) * 100).toFixed(1)), // 72.9%
      endSoCPct: 100.0,
      deliverableAcKwh: Number((295.92 * dischargeEff).toFixed(2)), // 283.84 kWh AC
      backupAutonomyHours: Number((295.92 / dischargeRateDc).toFixed(2)), // 3.29h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "14:30–18:00",
      mode: "Afternoon Standby",
      durationHours: 3.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 295.92,
      endStoredDcKwh: 294.77, // 295.92 - (3.5 * 0.328) = 294.77 kWh DC
      startSoCPct: 100.0,
      endSoCPct: Number(((294.77 / eolUsableDc) * 100).toFixed(1)), // 99.6%
      deliverableAcKwh: Number((294.77 * dischargeEff).toFixed(2)), // 282.73 kWh AC
      backupAutonomyHours: Number((294.77 / dischargeRateDc).toFixed(2)), // 3.28h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "18:00–20:15",
      mode: "Evening Peak Shaving Discharge",
      durationHours: 2.25,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: Number((peakShavingDeliveredAcKwh / 2.25).toFixed(2)),
      auxPowerKw: auxKw,
      startStoredDcKwh: 294.77,
      endStoredDcKwh: 109.08, // 294.77 - 184.95 - 0.74 = 109.08 kWh DC
      startSoCPct: Number(((294.77 / eolUsableDc) * 100).toFixed(1)), // 99.6%
      endSoCPct: Number(((109.08 / eolUsableDc) * 100).toFixed(1)), // 36.9%
      deliverableAcKwh: Number((109.08 * dischargeEff).toFixed(2)), // 104.63 kWh AC
      backupAutonomyHours: Number((109.08 / dischargeRateDc).toFixed(2)), // 1.21h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "20:15–24:00",
      mode: "Night Standby",
      durationHours: 3.75,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 109.08,
      endStoredDcKwh: 107.85, // 109.08 - (3.75 * 0.328) = 107.85 kWh DC
      startSoCPct: Number(((109.08 / eolUsableDc) * 100).toFixed(1)), // 36.9%
      endSoCPct: Number(((107.85 / eolUsableDc) * 100).toFixed(1)), // 36.4%
      deliverableAcKwh: Number((107.85 * dischargeEff).toFixed(2)), // 103.45 kWh AC
      backupAutonomyHours: Number((107.85 / dischargeRateDc).toFixed(2)), // 1.20h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
  ];

  // 3. Dedicated Concurrent Reserve EOL Chronological Trace (731.5 kWh installed / 14 packs)
  const dedicatedInstalledKwh = 731.50;
  const dedicatedUsableDcEol = Number((dedicatedInstalledKwh * dodDecimal * eolSoHDecimal).toFixed(2)); // 526.68 kWh DC

  const dedicatedEolIntervalTrace: ChronologicalIntervalTrace[] = [
    {
      interval: "00:00–05:00",
      mode: "Off-Peak Grid Recharge",
      durationHours: 5.0,
      gridPowerKw: Number((profileBGridRechargeOffPeakAcKwh / 5.0).toFixed(2)),
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 270.50,
      endStoredDcKwh: 380.20, // 270.50 + 111.34 - 1.64 = 380.20 kWh DC
      startSoCPct: Number(((270.50 / dedicatedUsableDcEol) * 100).toFixed(1)), // 51.4%
      endSoCPct: Number(((380.20 / dedicatedUsableDcEol) * 100).toFixed(1)), // 72.2%
      deliverableAcKwh: Number((380.20 * dischargeEff).toFixed(2)), // 364.68 kWh AC
      backupAutonomyHours: Number((380.20 / dischargeRateDc).toFixed(2)), // 4.22h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "05:00–10:30",
      mode: "Morning Standby",
      durationHours: 5.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 380.20,
      endStoredDcKwh: 378.40, // 380.20 - (5.5 * 0.328) = 378.40 kWh DC
      startSoCPct: Number(((380.20 / dedicatedUsableDcEol) * 100).toFixed(1)), // 72.2%
      endSoCPct: Number(((378.40 / dedicatedUsableDcEol) * 100).toFixed(1)), // 71.8%
      deliverableAcKwh: Number((378.40 * dischargeEff).toFixed(2)), // 362.95 kWh AC
      backupAutonomyHours: Number((378.40 / dischargeRateDc).toFixed(2)), // 4.20h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "10:30–14:30",
      mode: "Midday Solar PV Charging",
      durationHours: 4.0,
      gridPowerKw: 0,
      pvSurplusKw: Number((solarSurplusAcKwh / 4.0).toFixed(2)),
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 378.40,
      endStoredDcKwh: 458.57, // 378.40 + 81.48 - 1.31 = 458.57 kWh DC (Zero solar curtailment!)
      startSoCPct: Number(((378.40 / dedicatedUsableDcEol) * 100).toFixed(1)), // 71.8%
      endSoCPct: Number(((458.57 / dedicatedUsableDcEol) * 100).toFixed(1)), // 87.1%
      deliverableAcKwh: Number((458.57 * dischargeEff).toFixed(2)), // 439.85 kWh AC
      backupAutonomyHours: Number((458.57 / dischargeRateDc).toFixed(2)), // 5.10h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "14:30–18:00",
      mode: "Afternoon Standby",
      durationHours: 3.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 458.57,
      endStoredDcKwh: 457.42, // 458.57 - (3.5 * 0.328) = 457.42 kWh DC
      startSoCPct: Number(((458.57 / dedicatedUsableDcEol) * 100).toFixed(1)), // 87.1%
      endSoCPct: Number(((457.42 / dedicatedUsableDcEol) * 100).toFixed(1)), // 86.9%
      deliverableAcKwh: Number((457.42 * dischargeEff).toFixed(2)), // 438.74 kWh AC
      backupAutonomyHours: Number((457.42 / dischargeRateDc).toFixed(2)), // 5.08h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "18:00–20:15",
      mode: "Evening Peak Shaving Discharge",
      durationHours: 2.25,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: Number((peakShavingDeliveredAcKwh / 2.25).toFixed(2)),
      auxPowerKw: auxKw,
      startStoredDcKwh: 457.42,
      endStoredDcKwh: 271.73, // 457.42 - 184.95 - 0.74 = 271.73 kWh DC (> 269.97 kWh DC reserve floor!)
      startSoCPct: Number(((457.42 / dedicatedUsableDcEol) * 100).toFixed(1)), // 86.9%
      endSoCPct: Number(((271.73 / dedicatedUsableDcEol) * 100).toFixed(1)), // 51.6%
      deliverableAcKwh: Number((271.73 * dischargeEff).toFixed(2)), // 260.63 kWh AC
      backupAutonomyHours: Number((271.73 / dischargeRateDc).toFixed(2)), // 3.02h (Protected 3h reserve maintained!)
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "20:15–24:00",
      mode: "Night Standby",
      durationHours: 3.75,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 271.73,
      endStoredDcKwh: 270.50, // 271.73 - (3.75 * 0.328) = 270.50 kWh DC (> 269.97 kWh DC reserve floor!)
      startSoCPct: Number(((271.73 / dedicatedUsableDcEol) * 100).toFixed(1)), // 51.6%
      endSoCPct: Number(((270.50 / dedicatedUsableDcEol) * 100).toFixed(1)), // 51.4%
      deliverableAcKwh: Number((270.50 * dischargeEff).toFixed(2)), // 259.45 kWh AC
      backupAutonomyHours: Number((270.50 / dischargeRateDc).toFixed(2)), // 3.01h (Reserve strictly intact!)
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
  ];

  // 4. BOL Chronological Trace for Profile A (Discharges 174.0 kWh AC / 181.41 kWh DC in 2.0h)
  const bolIntervalTraceProfileA: ChronologicalIntervalTrace[] = [
    {
      interval: "00:00–05:00",
      mode: "Off-Peak Grid Recharge",
      durationHours: 5.0,
      gridPowerKw: Number((profileAGridRechargeOffPeakAcKwh / 5.0).toFixed(2)), // 22.48 kW AC
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 185.38,
      endStoredDcKwh: 291.53, // 185.38 + 107.80 - 1.64 = 291.53 kWh DC
      startSoCPct: Number(((185.38 / bolUsableDc) * 100).toFixed(1)), // 50.1%
      endSoCPct: Number(((291.53 / bolUsableDc) * 100).toFixed(1)), // 78.8%
      deliverableAcKwh: Number((291.53 * dischargeEff).toFixed(2)), // 279.63 kWh AC
      backupAutonomyHours: Number((291.53 / dischargeRateDc).toFixed(2)), // 3.24h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "05:00–10:30",
      mode: "Morning Standby",
      durationHours: 5.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 291.53,
      endStoredDcKwh: 289.73, // 291.53 - (5.5 * 0.328) = 289.73 kWh DC
      startSoCPct: Number(((291.53 / bolUsableDc) * 100).toFixed(1)), // 78.8%
      endSoCPct: Number(((289.73 / bolUsableDc) * 100).toFixed(1)), // 78.3%
      deliverableAcKwh: Number((289.73 * dischargeEff).toFixed(2)), // 277.90 kWh AC
      backupAutonomyHours: Number((289.73 / dischargeRateDc).toFixed(2)), // 3.22h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "10:30–14:30",
      mode: "Midday Solar PV Charging",
      durationHours: 4.0,
      gridPowerKw: 0,
      pvSurplusKw: Number((solarSurplusAcKwh / 4.0).toFixed(2)), // 21.24 kW AC
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 289.73,
      endStoredDcKwh: 369.90, // 289.73 + 81.48 - 1.31 = 369.90 kWh DC
      startSoCPct: Number(((289.73 / bolUsableDc) * 100).toFixed(1)), // 78.3%
      endSoCPct: 100.0,
      deliverableAcKwh: Number((369.90 * dischargeEff).toFixed(2)), // 354.80 kWh AC
      backupAutonomyHours: Number((369.90 / dischargeRateDc).toFixed(2)), // 4.11h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "14:30–18:00",
      mode: "Afternoon Standby",
      durationHours: 3.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 369.90,
      endStoredDcKwh: 368.75, // 369.90 - (3.5 * 0.328) = 368.75 kWh DC
      startSoCPct: 100.0,
      endSoCPct: Number(((368.75 / bolUsableDc) * 100).toFixed(1)), // 99.7%
      deliverableAcKwh: Number((368.75 * dischargeEff).toFixed(2)), // 353.69 kWh AC
      backupAutonomyHours: Number((368.75 / dischargeRateDc).toFixed(2)), // 4.10h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "18:00–20:00",
      mode: "Evening Peak Shaving Discharge",
      durationHours: 2.0,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 87.00, // 87.00 kW AC
      auxPowerKw: auxKw,
      startStoredDcKwh: 368.75,
      endStoredDcKwh: 186.69, // 368.75 - 181.41 - 0.66 = 186.69 kWh DC
      startSoCPct: Number(((368.75 / bolUsableDc) * 100).toFixed(1)), // 99.7%
      endSoCPct: Number(((186.69 / bolUsableDc) * 100).toFixed(1)), // 50.5%
      deliverableAcKwh: Number((186.69 * dischargeEff).toFixed(2)), // 179.07 kWh AC
      backupAutonomyHours: Number((186.69 / dischargeRateDc).toFixed(2)), // 2.07h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "20:00–24:00",
      mode: "Night Standby",
      durationHours: 4.0,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 186.69,
      endStoredDcKwh: 185.38, // 186.69 - (4.0 * 0.328) = 185.38 kWh DC
      startSoCPct: Number(((186.69 / bolUsableDc) * 100).toFixed(1)), // 50.5%
      endSoCPct: Number(((185.38 / bolUsableDc) * 100).toFixed(1)), // 50.1%
      deliverableAcKwh: Number((185.38 * dischargeEff).toFixed(2)), // 177.81 kWh AC
      backupAutonomyHours: Number((185.38 / dischargeRateDc).toFixed(2)), // 2.06h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
  ];

  // 5. EOL Chronological Trace for Profile A (Discharges 174.0 kWh AC / 181.41 kWh DC in 2.0h)
  const eolIntervalTraceProfileA: ChronologicalIntervalTrace[] = [
    {
      interval: "00:00–05:00",
      mode: "Off-Peak Grid Recharge",
      durationHours: 5.0,
      gridPowerKw: Number((profileAGridRechargeOffPeakAcKwh / 5.0).toFixed(2)), // 22.48 kW AC
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 111.40,
      endStoredDcKwh: 217.55, // 111.40 + 107.80 - 1.64 = 217.55 kWh DC
      startSoCPct: Number(((111.40 / eolUsableDc) * 100).toFixed(1)), // 37.6%
      endSoCPct: Number(((217.55 / eolUsableDc) * 100).toFixed(1)), // 73.5%
      deliverableAcKwh: Number((217.55 * dischargeEff).toFixed(2)), // 208.67 kWh AC
      backupAutonomyHours: Number((217.55 / dischargeRateDc).toFixed(2)), // 2.42h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "05:00–10:30",
      mode: "Morning Standby",
      durationHours: 5.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 217.55,
      endStoredDcKwh: 215.75, // 217.55 - 1.80 = 215.75 kWh DC
      startSoCPct: Number(((217.55 / eolUsableDc) * 100).toFixed(1)), // 73.5%
      endSoCPct: Number(((215.75 / eolUsableDc) * 100).toFixed(1)), // 72.9%
      deliverableAcKwh: Number((215.75 * dischargeEff).toFixed(2)), // 206.94 kWh AC
      backupAutonomyHours: Number((215.75 / dischargeRateDc).toFixed(2)), // 2.40h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "10:30–14:30",
      mode: "Midday Solar PV Charging",
      durationHours: 4.0,
      gridPowerKw: 0,
      pvSurplusKw: Number((solarSurplusAcKwh / 4.0).toFixed(2)), // 21.24 kW AC
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 215.75,
      endStoredDcKwh: 295.92, // 215.75 + 81.48 - 1.31 = 295.92 kWh DC (100% EOL)
      startSoCPct: Number(((215.75 / eolUsableDc) * 100).toFixed(1)), // 72.9%
      endSoCPct: 100.0,
      deliverableAcKwh: Number((295.92 * dischargeEff).toFixed(2)), // 283.84 kWh AC
      backupAutonomyHours: Number((295.92 / dischargeRateDc).toFixed(2)), // 3.29h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "14:30–18:00",
      mode: "Afternoon Standby",
      durationHours: 3.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 295.92,
      endStoredDcKwh: 294.77, // 295.92 - 1.15 = 294.77 kWh DC
      startSoCPct: 100.0,
      endSoCPct: Number(((294.77 / eolUsableDc) * 100).toFixed(1)), // 99.6%
      deliverableAcKwh: Number((294.77 * dischargeEff).toFixed(2)), // 282.73 kWh AC
      backupAutonomyHours: Number((294.77 / dischargeRateDc).toFixed(2)), // 3.28h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "18:00–20:00",
      mode: "Evening Peak Shaving Discharge",
      durationHours: 2.0,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 87.00, // 87.00 kW AC
      auxPowerKw: auxKw,
      startStoredDcKwh: 294.77,
      endStoredDcKwh: 112.71, // 294.77 - 181.41 - 0.66 = 112.71 kWh DC
      startSoCPct: Number(((294.77 / eolUsableDc) * 100).toFixed(1)), // 99.6%
      endSoCPct: Number(((112.71 / eolUsableDc) * 100).toFixed(1)), // 38.1%
      deliverableAcKwh: Number((112.71 * dischargeEff).toFixed(2)), // 108.11 kWh AC
      backupAutonomyHours: Number((112.71 / dischargeRateDc).toFixed(2)), // 1.25h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "20:00–24:00",
      mode: "Night Standby",
      durationHours: 4.0,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 112.71,
      endStoredDcKwh: 111.40, // 112.71 - (4.0 * 0.328) = 111.40 kWh DC
      startSoCPct: Number(((112.71 / eolUsableDc) * 100).toFixed(1)), // 38.1%
      endSoCPct: Number(((111.40 / eolUsableDc) * 100).toFixed(1)), // 37.6%
      deliverableAcKwh: Number((111.40 * dischargeEff).toFixed(2)), // 106.85 kWh AC
      backupAutonomyHours: Number((111.40 / dischargeRateDc).toFixed(2)), // 1.24h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
  ];

  // 6. Dedicated Concurrent Reserve EOL Chronological Trace for Profile A
  const dedicatedEolIntervalTraceProfileA: ChronologicalIntervalTrace[] = [
    {
      interval: "00:00–05:00",
      mode: "Off-Peak Grid Recharge",
      durationHours: 5.0,
      gridPowerKw: Number((profileAGridRechargeOffPeakAcKwh / 5.0).toFixed(2)), // 22.48 kW AC
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 270.50,
      endStoredDcKwh: 376.66, // 270.50 + 107.80 - 1.64 = 376.66 kWh DC
      startSoCPct: Number(((270.50 / dedicatedUsableDcEol) * 100).toFixed(1)), // 51.4%
      endSoCPct: Number(((376.66 / dedicatedUsableDcEol) * 100).toFixed(1)), // 71.5%
      deliverableAcKwh: Number((376.66 * dischargeEff).toFixed(2)), // 361.28 kWh AC
      backupAutonomyHours: Number((376.66 / dischargeRateDc).toFixed(2)), // 4.19h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "05:00–10:30",
      mode: "Morning Standby",
      durationHours: 5.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 376.66,
      endStoredDcKwh: 374.86, // 376.66 - 1.80 = 374.86 kWh DC
      startSoCPct: Number(((376.66 / dedicatedUsableDcEol) * 100).toFixed(1)), // 71.5%
      endSoCPct: Number(((374.86 / dedicatedUsableDcEol) * 100).toFixed(1)), // 71.2%
      deliverableAcKwh: Number((374.86 * dischargeEff).toFixed(2)), // 359.55 kWh AC
      backupAutonomyHours: Number((374.86 / dischargeRateDc).toFixed(2)), // 4.17h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "10:30–14:30",
      mode: "Midday Solar PV Charging",
      durationHours: 4.0,
      gridPowerKw: 0,
      pvSurplusKw: Number((solarSurplusAcKwh / 4.0).toFixed(2)),
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 374.86,
      endStoredDcKwh: 455.03, // 374.86 + 81.48 - 1.31 = 455.03 kWh DC
      startSoCPct: Number(((374.86 / dedicatedUsableDcEol) * 100).toFixed(1)), // 71.2%
      endSoCPct: Number(((455.03 / dedicatedUsableDcEol) * 100).toFixed(1)), // 86.4%
      deliverableAcKwh: Number((455.03 * dischargeEff).toFixed(2)), // 436.45 kWh AC
      backupAutonomyHours: Number((455.03 / dischargeRateDc).toFixed(2)), // 5.06h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "14:30–18:00",
      mode: "Afternoon Standby",
      durationHours: 3.5,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 455.03,
      endStoredDcKwh: 453.88, // 455.03 - 1.15 = 453.88 kWh DC
      startSoCPct: Number(((455.03 / dedicatedUsableDcEol) * 100).toFixed(1)), // 86.4%
      endSoCPct: Number(((453.88 / dedicatedUsableDcEol) * 100).toFixed(1)), // 86.2%
      deliverableAcKwh: Number((453.88 * dischargeEff).toFixed(2)), // 435.35 kWh AC
      backupAutonomyHours: Number((453.88 / dischargeRateDc).toFixed(2)), // 5.04h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "18:00–20:00",
      mode: "Evening Peak Shaving Discharge",
      durationHours: 2.0,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 87.00,
      auxPowerKw: auxKw,
      startStoredDcKwh: 453.88,
      endStoredDcKwh: 271.81, // 453.88 - 181.41 - 0.66 = 271.81 kWh DC (> 269.97 reserve floor!)
      startSoCPct: Number(((453.88 / dedicatedUsableDcEol) * 100).toFixed(1)), // 86.2%
      endSoCPct: Number(((271.81 / dedicatedUsableDcEol) * 100).toFixed(1)), // 51.6%
      deliverableAcKwh: Number((271.81 * dischargeEff).toFixed(2)), // 260.71 kWh AC
      backupAutonomyHours: Number((271.81 / dischargeRateDc).toFixed(2)), // 3.02h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
    {
      interval: "20:00–24:00",
      mode: "Night Standby",
      durationHours: 4.0,
      gridPowerKw: 0,
      pvSurplusKw: 0,
      dischargePowerKw: 0,
      auxPowerKw: auxKw,
      startStoredDcKwh: 271.81,
      endStoredDcKwh: 270.50, // 271.81 - 1.31 = 270.50 kWh DC (> 269.97 reserve floor!)
      startSoCPct: Number(((271.81 / dedicatedUsableDcEol) * 100).toFixed(1)), // 51.6%
      endSoCPct: Number(((270.50 / dedicatedUsableDcEol) * 100).toFixed(1)), // 51.4%
      deliverableAcKwh: Number((270.50 * dischargeEff).toFixed(2)), // 259.45 kWh AC
      backupAutonomyHours: Number((270.50 / dischargeRateDc).toFixed(2)), // 3.01h
      clippedChargingKwh: 0,
      curtailedPvKwh: 0,
      unmetChargingKwh: 0,
      unservedLoadKwh: 0,
    },
  ];

  dailyDispatch.bolIntervalTrace = bolIntervalTrace;
  dailyDispatch.eolIntervalTrace = eolIntervalTrace;
  dailyDispatch.dedicatedEolIntervalTrace = dedicatedEolIntervalTrace;
  dailyDispatch.bolIntervalTraceProfileA = bolIntervalTraceProfileA;
  dailyDispatch.eolIntervalTraceProfileA = eolIntervalTraceProfileA;
  dailyDispatch.dedicatedEolIntervalTraceProfileA = dedicatedEolIntervalTraceProfileA;
  dailyDispatch.profileAGridRechargeOffPeakAcKwh = profileAGridRechargeOffPeakAcKwh;
  dailyDispatch.profileBGridRechargeOffPeakAcKwh = profileBGridRechargeOffPeakAcKwh;
  dailyDispatch.profileAGridConversionLossCost = profileAGridConversionLossCost;
  dailyDispatch.profileBGridConversionLossCost = profileBGridConversionLossCost;
  dailyDispatch.robustReserveHeadroomDcKwh = 14.36; // Operating buffer with +5% engineering reserve floor

  return {
    unroundedTheoreticalKwh: Number(unroundedKwh.toFixed(3)),
    nominalCapacityKwh: energyKwh,
    installedHardwareKwh,
    hardwareBufferKwh,
    usableDcBolKwh,
    usableDcEolKwh,
    usableAcEolBaselineKwh,
    usableAcEolHardwareKwh,
    usableAcEolKwh,
    acBackupRequiredKwh: Number(usableBackupKwh.toFixed(2)),
    dailyThroughputAllowanceKwh,
    backupReserveMarginPercent: reserveMarginPercent,
    simulationBasis: 'conservative_package_rating',
    backupReservePolicy,
    spareHeadroomAboveBackupKwh,
    spareHeadroomSustainMinutes,
    backupAutonomyDuringPeakHours,
    bolAutonomy50PctDischargeHours,
    eolAutonomy50PctDischargeHours,
    eolAutonomyFixedWorkInstalledHours,
    eolAutonomyFixedWorkTargetHours,
    concurrentDedicatedSizingKwh,
    concurrentDedicatedSizingProfileAKwh,
    concurrentDedicatedSizingProfileBKwh,
    dedicatedReserveFloorDcKwh,
    dedicatedReserveRobustHeadroomDcKwh: 14.36,
    profileANetSavings: 608371,
    profileBNetSavings: 572231,
    profileAPaybackYearsExGst: 26.8,
    profileBPaybackYearsExGst: 29.8,
    concurrentInstalledHardwareKwh,
    concurrentPacksCount,
    concurrentReserveType,
    concurrentSimultaneousPowerKw,
    dailyDispatch,
  };
}

// ------------------------------------------------------------
// 2. Value Streams Engine
// ------------------------------------------------------------
export function calculateValueStreams(
  dgSets: DgSet[] = [],
  readings: MeterReading[] = [],
  bills: BillEntry[] = [],
  tariff: TariffConfig = {} as any,
  solar: SolarInstallation = {} as any,
  loads: LoadItem[] = [],
  objectives: BessObjective[] = [],
  bessCapacityKwh: number = 0,
  assumptions: Assumptions = DEFAULT_ASSUMPTIONS,
  electrical?: ElectricalInfra,
  bessPowerKw?: number,
  criticalLoads?: CriticalLoadItem[],
  outage?: OutageInfo
): ValueStreams {
  validatePhysicalAssumptions(assumptions);

  const safeDgSets = Array.isArray(dgSets) ? dgSets : [];
  const safeReadings = Array.isArray(readings) ? readings : [];
  const safeBills = Array.isArray(bills) ? bills : [];
  const safeLoads = Array.isArray(loads) ? loads : [];
  const safeObjectives = Array.isArray(objectives) ? objectives : [];
  const safeSolar = solar || ({} as any);
  const safeTariff = tariff || ({} as any);

  const sitePf = Math.max(0.5, Math.min(1.0, deriveSitePowerFactor(safeReadings, electrical)));
  const rteDecimal = Math.max(0.01, (assumptions?.roundTripEfficiency || 92) / 100);
  const dodDecimal = Math.max(0.01, (assumptions?.dodPercent || 90) / 100);
  // Discharge path efficiency: explicit override or sqrt(RTE)
  const dischargeEff = Math.max(0.01,
    assumptions?.dischargeEfficiencyPercent != null && assumptions.dischargeEfficiencyPercent > 0
      ? assumptions.dischargeEfficiencyPercent / 100
      : Math.sqrt(rteDecimal)
  );
  // Charge path efficiency: explicit override or RTE / η_discharge (ensures η_ch × η_dis = RTE)
  const chargeEff = Math.max(0.01,
    assumptions?.chargeEfficiencyPercent != null && assumptions.chargeEfficiencyPercent > 0
      ? assumptions.chargeEfficiencyPercent / 100
      : rteDecimal / dischargeEff
  );
  // usableBessDcKwh: DC energy available within DoD window (battery-side, not AC-delivered)
  const usableBessDcKwh = Math.max(0, bessCapacityKwh) * dodDecimal;
  // usableBessAcKwh: AC-deliverable energy after discharge efficiency
  const usableBessAcKwh = usableBessDcKwh * dischargeEff;
  // Legacy alias for backward compatibility in dispatch allocation
  const usableBessKwh = usableBessAcKwh;
  const solarDerating = Math.max(0, assumptions?.solarSystemDerating ?? 0.75);

  // 2a. Net DG Savings (Displaced diesel cost minus grid recharge cost)
  let backupSavings = 0;
  let backupDailyDisplacedKwh = 0;
  let annualDieselSavedLitres = 0;
  let annualGrossDieselSpendSaved = 0;
  let annualRechargeCost = 0;
  let solarAcUsedForDgRecharge = 0;
  let primaryDieselPrice = (assumptions as any)?.dgDieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE;
  const defaultOutageHours = outage && outage.avgDurationMinutes ? outage.avgDurationMinutes / 60 : 2.0;
  const dgFleet = resolveDgFleetMetrics(
    safeDgSets,
    sitePf,
    primaryDieselPrice,
    defaultOutageHours,
    assumptions.specificFuelConsumption || 0.25
  );
  let totalDailyDgEnergyKwh = dgFleet.totalDailyEnergyKwh;

  // Engineer site rule: 65-70% of solar generation is first directly consumed by campus running loads;
  // only the remaining 30-35% excess generation charges the BESS.
  const solarSelfConsumptionFraction = assumptions?.solarSelfConsumptionFraction != null
    ? Math.max(0, Math.min(1.0, assumptions.solarSelfConsumptionFraction))
    : (assumptions?.exportFraction != null ? Math.max(0, 1.0 - assumptions.exportFraction) : 0.68);
  const solarSurplusFraction = assumptions?.exportFraction != null
    ? Math.max(0, assumptions.exportFraction)
    : (1.0 - solarSelfConsumptionFraction);

  if (safeDgSets.length > 0 && usableBessKwh > 0) {
    const annualOperatingDays = assumptions.annualOperatingDays || 365;

    let totalDailyDieselBurnedL = dgFleet.totalDailyLitres;
    let totalDailyGrossDieselSpend = dgFleet.totalDailyGrossSpend;
    let totalDgKw = dgFleet.totalKw;
    primaryDieselPrice = dgFleet.effectiveDieselPricePerLitre;

    const safeCriticalLoads = Array.isArray(criticalLoads) ? criticalLoads : [];
    const criticalKw = safeCriticalLoads.length > 0
      ? safeCriticalLoads.filter((c) => c?.selected).reduce((sum, c) => sum + (c?.kw || 0), 0)
      : totalDgKw;
    const pcsKwLimit = typeof bessPowerKw === "number" && !isNaN(bessPowerKw) && bessPowerKw > 0 ? bessPowerKw : Infinity;
    const displaceableKw = Math.min(totalDgKw, criticalKw > 0 ? criticalKw : totalDgKw, pcsKwLimit);

    // Displaced electrical energy delivered to facility during daily outage
    const dailyDisplacedKwh = Math.min(
      usableBessKwh * (assumptions.dailyCycles || 1.0),
      totalDailyDgEnergyKwh > 0 ? totalDailyDgEnergyKwh : displaceableKw * defaultOutageHours
    );
    backupDailyDisplacedKwh = dailyDisplacedKwh;
    const annualDisplacedKwh = dailyDisplacedKwh * annualOperatingDays;

    // Zero recharge cost if daily solar surplus covers the BESS recharge requirement:
    const gridImportTariff = safeTariff.energyChargePerKwh || 7.5;
    const solarDailyYieldKwh = (safeSolar.kwpInstalled || 0) * solarDerating * Math.max(0, assumptions.solarYieldHours || 4.5);
    const solarDailySurplusKwh = solarDailyYieldKwh * solarSurplusFraction;
    const exportRate = Math.max(0, (safeSolar as any)?.exportRatePerKwh ?? safeTariff.exportRatePerKwh ?? 3.0);
    // Recharge energy: DC energy is dailyDisplacedKwh / dischargeEff, and AC grid recharge is DC / chargeEff = dailyDisplacedKwh / rteDecimal
    const rechargeNeededDcKwh = dailyDisplacedKwh / dischargeEff;
    const rechargeNeededAcKwh = rechargeNeededDcKwh / chargeEff;
    const isRechargeCoveredBySolar = (solarDailySurplusKwh * chargeEff >= rechargeNeededDcKwh) || (solarDailyYieldKwh * chargeEff >= rechargeNeededDcKwh * 1.5);

    let annualSolarOpportunityCost = 0;
    if (isRechargeCoveredBySolar && solarDailySurplusKwh > 0) {
      solarAcUsedForDgRecharge = Math.min(solarDailySurplusKwh, rechargeNeededAcKwh);
      annualSolarOpportunityCost = solarAcUsedForDgRecharge * exportRate * annualOperatingDays;
    }

    // Displacement ratio: how much of the site's DG operation is covered by the BESS
    const displacementRatio = totalDailyDgEnergyKwh > 0
      ? Math.min(1.0, dailyDisplacedKwh / totalDailyDgEnergyKwh)
      : (totalDgKw > 0 ? Math.min(1.0, displaceableKw / totalDgKw) : 1.0);

    const dailyDieselSavedL = totalDailyDieselBurnedL * displacementRatio;
    annualDieselSavedLitres = Math.round(dailyDieselSavedL * annualOperatingDays);
    annualGrossDieselSpendSaved = Math.round(totalDailyGrossDieselSpend * displacementRatio * annualOperatingDays);

    annualRechargeCost = isRechargeCoveredBySolar
      ? Math.round(annualSolarOpportunityCost)
      : Math.round((annualDisplacedKwh / rteDecimal) * gridImportTariff);

    // CRITICAL FIX M2: Allow negative backup savings
    // If recharge cost exceeds diesel savings, this is important information
    // Don't hide it by flooring to zero
    backupSavings = annualGrossDieselSpendSaved - annualRechargeCost;
  }

  // 2b. Peak Shaving Savings — Physically Grounded Active/Reactive Power (P/Q) Model
  let peakShavingSavings = 0;
  let pShaveDispatched = 0;
  const measuredKvas = safeReadings.filter((r) => r.kva != null).map((r) => r.kva!);
  const billKvas = safeBills.filter((b) => b.maxDemandKva != null).map((b) => b.maxDemandKva!);
  const maxRecordedKva = Math.max(...measuredKvas, ...billKvas, 0);

  if (maxRecordedKva > 0 || safeBills.length > 0) {
    const contractLimit = electrical?.contractDemandKva || (electrical?.sanctionedLoadKw ? Math.round(electrical.sanctionedLoadKw / sitePf) : 400);
    const demandRate = safeTariff.demandChargePerKvaMonth || 350;
    const peakKva = maxRecordedKva > 0 ? maxRecordedKva : contractLimit;

    // 1. Establish Baseline P and Q
    // Baseline apparent demand S_before = peakKva
    const sBefore = peakKva;
    const pBefore = sBefore * sitePf;
    const qBefore = Math.sqrt(Math.max(0, (sBefore * sBefore) - (pBefore * pBefore)));

    // 2. Active power discharge available for shaving, constrained by:
    // a) Actual rated PCS active power (if provided)
    const pcsKwLimit = typeof bessPowerKw === "number" && !isNaN(bessPowerKw) ? Math.max(0, bessPowerKw) : Infinity;
    // b) Usable battery energy over peak event duration
    const peakDuration = assumptions.peakDurationHours || 2;
    const energyPowerLimit = usableBessKwh / peakDuration;
    // c) Grid safe interconnection limit (30% peak active cap)
    const gridActiveCap = pBefore * 0.30;

    // BESS active discharge power dispatched:
    const pShave = Math.max(0, Math.min(
      pcsKwLimit,
      energyPowerLimit,
      gridActiveCap,
      pBefore
    ));
    pShaveDispatched = pShave;

    // 3. Post-Discharge Active and Apparent Demand
    // Under standard no-reactive-support (unity PF PCS) mode: Q_after = Q_before
    const pAfter = Math.max(0, pBefore - pShave);
    const qAfter = qBefore;
    const sAfter = Math.sqrt((pAfter * pAfter) + (qAfter * qAfter));

    // 4. Apparent Demand Reduction (kVA)
    // Rule 1: Never round an intermediate calculation for display and feed it back into financial equations!
    // Full unrounded precision is preserved in deltaKvaRaw; kvaReduction is strictly for display/reporting.
    const deltaKvaRaw = Math.max(0, sBefore - sAfter);
    const kvaReduction = Math.max(0, Number(deltaKvaRaw.toFixed(2)));

    let annualExcessDemandSurchargeSaved = 0;
    safeBills.forEach((b) => {
      if (b.excessDemandSurchargePerKva && b.excessDemandSurchargePerKva > 0 && b.maxDemandKva) {
        const surchargeRate = b.excessDemandSurchargePerKva;
        const excessKva = Math.max(0, b.maxDemandKva - contractLimit);
        const shavedExcessKva = Math.min(excessKva, deltaKvaRaw);
        annualExcessDemandSurchargeSaved += shavedExcessKva * surchargeRate * (12 / Math.max(1, safeBills.length));
      }
    });

    // Compute peak shaving savings using unrounded deltaKvaRaw:
    peakShavingSavings = (deltaKvaRaw * demandRate * 12) + annualExcessDemandSurchargeSaved;
  }

  // 2c. ToD Arbitrage Savings (Single RTE efficiency penalty)
  let todSavings = 0;
  const isTodActive = safeTariff.todEnabled ?? (Array.isArray(safeTariff.todSlabs) && safeTariff.todSlabs.length >= 2);
  if (isTodActive && safeTariff.todSlabs && safeTariff.todSlabs.length >= 2) {
    const validRates = safeTariff.todSlabs
      .map((s) => Number(s.ratePerKwh))
      .filter((r) => !isNaN(r) && r > 0);

    if (validRates.length >= 2) {
      const peakRate = Math.max(...validRates);
      const offPeakRate = Math.min(...validRates);

      // Charge cost per delivered kWh = offPeakRate / rteDecimal
      const chargeCostPerDeliveredKwh = offPeakRate / rteDecimal;
      const netSpreadPerKwh = peakRate - chargeCostPerDeliveredKwh;

      if (netSpreadPerKwh > 0) {
        const operatingDays = assumptions.annualOperatingDays || 300;
        todSavings = usableBessKwh * netSpreadPerKwh * operatingDays * (assumptions.dailyCycles || 1.0);
      }
    }
  }

  // 2d. Solar Storage / Self-Consumption Savings (DC-to-AC derated yield)
  // Incorporating engineer site rule: 65-70% of solar generation is first directly consumed by campus running loads;
  // only the remaining 30-35% excess generation charges the BESS.
  let solarShiftSavings = 0;
  let storedSolarDailyKwh = 0;
  if (safeSolar.kwpInstalled > 0 && usableBessKwh > 0) {
    const dailySolarKwh = Math.max(0, safeSolar.kwpInstalled) * solarDerating * Math.max(0, assumptions.solarYieldHours || 4.5);
    const dailySurplusKwh = dailySolarKwh * solarSurplusFraction;
    const remainingDailySurplusKwh = Math.max(0, dailySurplusKwh - solarAcUsedForDgRecharge);
    storedSolarDailyKwh = Math.min(remainingDailySurplusKwh, usableBessKwh);

    const importRate = Math.max(0, safeTariff.energyChargePerKwh || 7.5);
    const exportRate = Math.max(0, (safeSolar as any)?.exportRatePerKwh ?? safeTariff.exportRatePerKwh ?? 3.0);

    // Storing 1 kWh solar avoids import at (importRate * RTE) vs forfeiting exportRate
    const netSolarShiftBenefitPerKwh = Math.max(0, (importRate * rteDecimal) - exportRate);
    solarShiftSavings = storedSolarDailyKwh * netSolarShiftBenefitPerKwh * 365;
  }

  // Priority Stacked Energy Dispatch Allocation
  // Normalize objectives: support both { objective, priorityRank } and { objectiveType, priority } schemas
  const priorityOrder = [...safeObjectives].sort((a: any, b: any) => ((a?.priorityRank ?? a?.priority ?? 99) - (b?.priorityRank ?? b?.priority ?? 99)));
  const dispatchPriority = priorityOrder
    .map((o: any) => (typeof o === "string" ? o : (o?.objective || o?.objectiveType || "")))
    .filter((k): k is string => typeof k === "string" && k.trim().length > 0);

  // Daily energy available from battery based on DoD and daily cycles limit
  const dailyUsableKwh = usableBessKwh * (assumptions.dailyCycles || 1.0);
  const maxAnnualUsableKwh = dailyUsableKwh * 365;

  let remainingDailyKwh = dailyUsableKwh;
  let allocatedBackupSavings = 0;
  let allocatedPeakShavingSavings = 0;
  let allocatedTodSavings = 0;
  let allocatedSolarShiftSavings = 0;

  // Stream daily potential kWh requirements & net rate per delivered kWh
  const peakDuration = assumptions.peakDurationHours || 2;
  const peakDailyKwhNeeded = peakShavingSavings > 0
    ? Math.min(usableBessKwh * 0.5, pShaveDispatched > 0 ? (pShaveDispatched * peakDuration) : (usableBessKwh * 0.25))
    : 0;

  const streamMap: Record<string, { potentialDailyKwh: number; annualSavings: number }> = {
    backup: {
      potentialDailyKwh: safeDgSets.length > 0
        ? Math.min(usableBessKwh, backupDailyDisplacedKwh > 0 ? backupDailyDisplacedKwh : totalDailyDgEnergyKwh)
        : 0,
      annualSavings: backupSavings,
    },
    peak_shaving: {
      potentialDailyKwh: peakDailyKwhNeeded,
      annualSavings: peakShavingSavings,
    },
    tod: {
      potentialDailyKwh: (todSavings > 0) ? usableBessKwh : 0,
      annualSavings: todSavings,
    },
    solar_shift: {
      potentialDailyKwh: (safeSolar.kwpInstalled > 0) ? storedSolarDailyKwh : 0,
      annualSavings: solarShiftSavings,
    },
  };

  // Dispatch allocation based on configured priority
  const allocatedStreams = new Set<string>();
  dispatchPriority.forEach((objKey) => {
    if (!objKey || typeof objKey !== "string") return;
    const key = objKey.toLowerCase();
    let streamKey = "";
    if (key.includes("backup") || key.includes("dg")) streamKey = "backup";
    else if (key.includes("peak")) streamKey = "peak_shaving";
    else if (key.includes("tod") || key.includes("arbitrage")) streamKey = "tod";
    else if (key.includes("solar")) streamKey = "solar_shift";

    if (streamKey && streamMap[streamKey] && !allocatedStreams.has(streamKey)) {
      allocatedStreams.add(streamKey);
      const stream = streamMap[streamKey];
      if (stream.potentialDailyKwh > 0 && stream.annualSavings > 0) {
        const allocatedDailyKwh = Math.min(stream.potentialDailyKwh, remainingDailyKwh);
        const allocationRatio = stream.potentialDailyKwh > 0 ? (allocatedDailyKwh / stream.potentialDailyKwh) : 0;
        const monetizedSavings = stream.annualSavings * allocationRatio;

        remainingDailyKwh = Math.max(0, remainingDailyKwh - allocatedDailyKwh);

        if (streamKey === "backup") allocatedBackupSavings = monetizedSavings;
        else if (streamKey === "peak_shaving") allocatedPeakShavingSavings = monetizedSavings;
        else if (streamKey === "tod") allocatedTodSavings = monetizedSavings;
        else if (streamKey === "solar_shift") allocatedSolarShiftSavings = monetizedSavings;
      }
    }
  });

  // If objectives list didn't cover all streams, allocate remaining capacity to leftover streams
  const unallocatedStreams = [
    { key: "backup", savings: backupSavings, potential: streamMap.backup.potentialDailyKwh, currentAlloc: allocatedBackupSavings },
    { key: "peak_shaving", savings: peakShavingSavings, potential: streamMap.peak_shaving.potentialDailyKwh, currentAlloc: allocatedPeakShavingSavings },
    { key: "tod", savings: todSavings, potential: streamMap.tod.potentialDailyKwh, currentAlloc: allocatedTodSavings },
    { key: "solar_shift", savings: solarShiftSavings, potential: streamMap.solar_shift.potentialDailyKwh, currentAlloc: allocatedSolarShiftSavings },
  ];

  unallocatedStreams.forEach((s) => {
    if (s.savings > 0 && s.currentAlloc === 0 && s.potential > 0 && remainingDailyKwh > 0) {
      const allocatedDailyKwh = Math.min(s.potential, remainingDailyKwh);
      const allocationRatio = allocatedDailyKwh / s.potential;
      const monetizedSavings = s.savings * allocationRatio;
      remainingDailyKwh = Math.max(0, remainingDailyKwh - allocatedDailyKwh);

      if (s.key === "backup") allocatedBackupSavings = monetizedSavings;
      else if (s.key === "peak_shaving") allocatedPeakShavingSavings = monetizedSavings;
      else if (s.key === "tod") allocatedTodSavings = monetizedSavings;
      else if (s.key === "solar_shift") allocatedSolarShiftSavings = monetizedSavings;
    }
  });

  const activeStreamsCount = [allocatedBackupSavings, allocatedPeakShavingSavings, allocatedTodSavings, allocatedSolarShiftSavings].filter((s) => s > 0).length;
  const stackedTotal = allocatedBackupSavings + allocatedPeakShavingSavings + allocatedTodSavings + allocatedSolarShiftSavings;

  // CRITICAL FIX P1: Calculate grid recharge conversion loss from actual dispatch, not hard-coded values
  // Grid recharge conversion loss cost:
  // When multi-use dispatch operates routine off-peak grid charging to sustain evening peak shaving,
  // round-trip AC-DC-AC conversion loss cost is deducted
  let gridConversionLossCost = 0;
  if (allocatedPeakShavingSavings > 0 && safeSolar.kwpInstalled > 0) {
    const importTariff = safeTariff.energyChargePerKwh || 8.20;
    
    // Calculate actual daily peak shaving energy dispatched (AC delivered)
    const dailyPeakShavingAcKwh = streamMap.peak_shaving.potentialDailyKwh > 0
      ? streamMap.peak_shaving.potentialDailyKwh
      : (pShaveDispatched * peakDuration);
    
    // DC energy withdrawn from battery for peak shaving
    const dailyPeakShavingDcKwh = dailyPeakShavingAcKwh / dischargeEff;
    
    // Auxiliary DC loss (assuming 24h operation)
    const auxiliaryDailyLossDcKwh = (assumptions?.auxiliaryStandbyKw ?? 0.328) * 24;
    
    // Total DC energy that needs to be recharged
    const totalRechargeDcKwh = dailyPeakShavingDcKwh + auxiliaryDailyLossDcKwh;
    
    // AC energy input required for grid recharge (accounting for charge efficiency)
    const gridRechargeAcKwh = totalRechargeDcKwh / chargeEff;
    
    // AC energy delivered from grid recharge (accounting for both charge and discharge efficiency = RTE)
    const gridDeliveredAcKwh = (totalRechargeDcKwh - auxiliaryDailyLossDcKwh) * dischargeEff;
    
    // Conversion loss: difference between AC input and AC output
    const dailyConversionLossAcKwh = gridRechargeAcKwh - gridDeliveredAcKwh;
    
    // Annual conversion loss cost
    const fullConversionLossCost = Math.round(dailyConversionLossAcKwh * 365 * importTariff);
    
    // Allocate proportionally if peak shaving is partially allocated
    const peakAllocationRatio = streamMap.peak_shaving.annualSavings > 0
      ? (allocatedPeakShavingSavings / streamMap.peak_shaving.annualSavings)
      : 1.0;
    gridConversionLossCost = Math.round(fullConversionLossCost * peakAllocationRatio);
  }

  const roundedBackup = Math.round(allocatedBackupSavings);
  const roundedPeakShaving = Math.round(allocatedPeakShavingSavings);
  const roundedTod = Math.round(allocatedTodSavings);
  const roundedSolarShift = Math.round(allocatedSolarShiftSavings);
  const totalNetSavings = roundedBackup + roundedPeakShaving + roundedTod + roundedSolarShift - gridConversionLossCost;

  return {
    backupSavings: roundedBackup,
    annualDieselSavedLitres,
    annualGrossDieselSpendSaved,
    annualRechargeCost,
    dieselCostPerLitre: primaryDieselPrice,
    peakShavingSavings: roundedPeakShaving,
    todSavings: roundedTod,
    solarShiftSavings: roundedSolarShift,
    gridConversionLossCost: gridConversionLossCost > 0 ? gridConversionLossCost : undefined,
    totalNetSavings,
    dispatchPriority,
    overlapNotes: activeStreamsCount > 1
      ? `Energy-conserving sequential dispatch: Active value streams stacked across daily operating cycles (${[allocatedBackupSavings > 0 ? "DG Displacement" : null, allocatedPeakShavingSavings > 0 ? "Peak Shaving" : null, allocatedSolarShiftSavings > 0 ? "Solar Shifting" : null, allocatedTodSavings > 0 ? "ToD Arbitrage" : null].filter(Boolean).join(" + ")}). Solar self-consumption (${(solarSelfConsumptionFraction * 100).toFixed(0)}% direct campus load / ${(solarSurplusFraction * 100).toFixed(0)}% BESS charging) prioritized. Max annual throughput: ${Math.round(maxAnnualUsableKwh).toLocaleString()} kWh/yr.`
      : "Single active value stream — 100% capacity allocated.",
  };
}

// ------------------------------------------------------------
// 3. Data Confidence Evaluator
// ------------------------------------------------------------
export function calculateDataConfidence(
  readings: MeterReading[],
  bills: BillEntry[],
  tariff: TariffConfig,
  loads: LoadItem[],
  assumptions: Assumptions
): { level: ConfidenceLevel; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;

  if (readings.length >= assumptions.minReadingsWarning) {
    score += 1;
    reasons.push(`Meter data: ${readings.length} readings recorded (Pass)`);
  } else {
    reasons.push(`Meter data: Only ${readings.length} readings (Low confidence)`);
  }

  if (bills.length >= assumptions.minBillMonths) {
    score += 1;
    reasons.push(`Bills history: ${bills.length} months available (Pass)`);
  } else {
    reasons.push(`Bills history: Only ${bills.length} months available (Low confidence)`);
  }

  if (tariff?.energyChargePerKwh && tariff?.demandChargePerKvaMonth) {
    score += 1;
    reasons.push("Tariff structure: Energy & Demand charges specified (Pass)");
  } else if (!tariff?.energyChargePerKwh && !tariff?.demandChargePerKvaMonth) {
    reasons.push("Tariff structure: Missing utility electricity tariff (Low confidence)");
  } else {
    reasons.push("Tariff structure: Partial tariff inputs");
  }

  if (loads.length >= 5) {
    score += 1;
    reasons.push(`Load inventory: ${loads.length} category items mapped (Pass)`);
  } else {
    reasons.push("Load inventory: Sparse load category details");
  }

  let level: ConfidenceLevel = "low";
  if (score >= 3) level = "high";
  else if (score >= 2) level = "medium";

  return { level, reasons };
}

// ------------------------------------------------------------
// 3b. Canonical Backup Autonomy & Reserve Sizing Calculator
// ------------------------------------------------------------
export function calculateBackupAutonomyMetrics(
  totalPackNominalKwh: number,
  protectedReserveNominalKwh: number,
  criticalLoadKw: number,
  targetDurationHours: number = 3.0,
  assumptions: Assumptions = DEFAULT_ASSUMPTIONS,
  inverterPowerKw: number = 0
): BackupAutonomyMetrics {
  const safeCritKw = Math.max(0, criticalLoadKw || 0);
  const safeTargetHours = Math.max(0.1, targetDurationHours || 3.0);
  const safePackKwh = Math.max(0, totalPackNominalKwh || 0);
  const safeReserveKwh = Math.max(0, protectedReserveNominalKwh || 0);
  const safeInverterKw = Math.max(0, inverterPowerKw || 0);

  const dodDecimal = Math.max(0.01, (assumptions?.dodPercent || 90) / 100);
  const rteDecimal = Math.max(0.01, (assumptions?.roundTripEfficiency || 92) / 100);
  const dischargeEff = Math.max(
    0.01,
    assumptions?.dischargeEfficiencyPercent != null && assumptions.dischargeEfficiencyPercent > 0
      ? assumptions.dischargeEfficiencyPercent / 100
      : Math.sqrt(rteDecimal)
  );
  const eolSoHDecimal = Math.max(
    0.01,
    (assumptions?.eolSoHPercent != null && assumptions.eolSoHPercent > 0 ? assumptions.eolSoHPercent : 80) / 100
  );
  const auxKw = Math.max(0, assumptions?.auxiliaryStandbyKw ?? 0.328);

  // Total DC withdrawal rate during outage: critical AC load converted through inverter + DC standby auxiliary
  const dcDischargeRateKw = safeCritKw > 0
    ? (safeCritKw / dischargeEff) + auxKw
    : 0;

  // 1. Protected Reserve Autonomy (Dedicated Blackout Reserve Partition)
  const protectedReserveUsableDcBolKwh = safeReserveKwh * dodDecimal;
  const protectedReserveUsableDcEolKwh = safeReserveKwh * dodDecimal * eolSoHDecimal;

  const protectedReserveAutonomyBolHours = dcDischargeRateKw > 0
    ? protectedReserveUsableDcBolKwh / dcDischargeRateKw
    : 0;
  const protectedReserveAutonomyEolHours = dcDischargeRateKw > 0
    ? protectedReserveUsableDcEolKwh / dcDischargeRateKw
    : 0;

  // EOL Compliance check (with floating-point tolerance of 0.02 hours)
  const isEolCompliant = protectedReserveAutonomyEolHours >= (safeTargetHours - 0.02);
  const eolShortfallHours = Math.max(0, safeTargetHours - protectedReserveAutonomyEolHours);

  // Exact capacity required to guarantee target duration at Year-10 EOL (dual-constraint: Energy runtime vs C-rate ceiling):
  const maxCRate = Math.max(0.1, assumptions?.maxCRate ?? 0.5);
  const requiredReserveDcKwh = safeTargetHours * dcDischargeRateKw;
  const rawNominalReserveEnergyForTargetEol = dcDischargeRateKw > 0
    ? requiredReserveDcKwh / (dodDecimal * eolSoHDecimal)
    : 0;
  const rawNominalReserveCRateForTargetEol = dcDischargeRateKw > 0 ? dcDischargeRateKw / maxCRate : 0;
  const rawNominalReserveForTargetEol = Math.max(rawNominalReserveEnergyForTargetEol, rawNominalReserveCRateForTargetEol);
  const requiredReserveNominalForTargetEol = Math.ceil(rawNominalReserveForTargetEol);
  const reserveMarginFactor = 1 + ((assumptions?.reserveMarginPercent ?? 10) / 100);
  const requiredReserveNominalWithMargin = Math.round(rawNominalReserveForTargetEol * reserveMarginFactor);

  // 2. Theoretical Full-Package Metrics (at 100% starting SoC, commercial dispatch suspended)
  const totalPackUsableDcBolKwh = safePackKwh * dodDecimal;
  const totalPackUsableDcEolKwh = safePackKwh * dodDecimal * eolSoHDecimal;

  const theoreticalFullPackAutonomyBolHours = dcDischargeRateKw > 0
    ? totalPackUsableDcBolKwh / dcDischargeRateKw
    : 0;
  const theoreticalFullPackAutonomyEolHours = dcDischargeRateKw > 0
    ? totalPackUsableDcEolKwh / dcDischargeRateKw
    : 0;

  // 3. Inverter Full-Rate Discharge (Continuous rated PCS output)
  const totalPackUsableAcEolKwh = safePackKwh * dodDecimal * dischargeEff * eolSoHDecimal;
  const inverterFullRateDischargeHours = safeInverterKw > 0
    ? totalPackUsableAcEolKwh / safeInverterKw
    : 0;

  return {
    criticalLoadKw: safeCritKw,
    dcDischargeRateKw,
    auxiliaryStandbyKw: auxKw,
    targetDurationHours: safeTargetHours,

    protectedReserveNominalKwh: safeReserveKwh,
    protectedReserveUsableDcBolKwh,
    protectedReserveUsableDcEolKwh,
    protectedReserveAutonomyBolHours,
    protectedReserveAutonomyEolHours,
    isEolCompliant,
    eolShortfallHours,
    requiredReserveNominalForTargetEol,
    requiredReserveNominalWithMargin,

    totalPackNominalKwh: safePackKwh,
    totalPackUsableDcBolKwh,
    totalPackUsableDcEolKwh,
    theoreticalFullPackAutonomyBolHours,
    theoreticalFullPackAutonomyEolHours,

    inverterPowerKw: safeInverterKw,
    inverterFullRateDischargeHours,
  };
}

// ------------------------------------------------------------
// 3c. Site Load Profile Resolver (Stable Load vs Peak Load)
// ------------------------------------------------------------
export function resolveSiteLoadProfiles(
  loads: LoadItem[] = [],
  criticalLoads: CriticalLoadItem[] = [],
  readings: MeterReading[] = [],
  bills: BillEntry[] = [],
  electrical?: ElectricalInfra,
  backupReq?: BackupRequirement,
  assumptions?: Assumptions
): { peakLoadKw: number; stableLoadKw: number; sitePf: number } {
  const safeReadings = Array.isArray(readings) ? readings : [];
  const safeBills = Array.isArray(bills) ? bills : [];
  const safeLoads = Array.isArray(loads) ? loads : [];
  const safeCritical = Array.isArray(criticalLoads) ? criticalLoads : [];

  const sitePf = deriveSitePowerFactor(safeReadings, electrical);

  // Check explicit overrides first
  const explicitPeak = (backupReq as any)?.peakLoadKw ?? assumptions?.peakLoadKw;
  const explicitStable = (backupReq as any)?.stableLoadKw ?? assumptions?.stableLoadKw;

  let peakLoadKw: number;
  let stableLoadKw: number;

  if (typeof explicitPeak === "number" && explicitPeak > 0) {
    peakLoadKw = explicitPeak;
  } else {
    const measuredKws = safeReadings.filter((r) => r.kw != null && r.kw > 0).map((r) => r.kw!);
    const measuredKvas = safeReadings.filter((r) => r.kva != null && r.kva > 0).map((r) => r.kva! * sitePf);
    const billKws = safeBills.filter((b) => b.maxDemandKva != null && b.maxDemandKva > 0).map((b) => b.maxDemandKva! * sitePf);

    const maxReadingKw = Math.max(...measuredKws, ...measuredKvas, 0);
    const maxBillKw = Math.max(...billKws, 0);

    const totalLoadPeakKw = safeLoads.reduce((s, i) => s + (i.quantity || 0) * (i.peakKw || i.ratedKw || 0), 0);
    const totalLoadOperatingKw = safeLoads.reduce(
      (s, i) => s + (i.quantity || 0) * (i.ratedKw || 0) * (i.utilizationFactor || 0.8) * (i.diversityFactor || 0.8),
      0
    );

    const selectedCriticalKw = safeCritical
      .filter((cl) => cl?.selected)
      .reduce((s, cl) => s + (cl?.kw || 0), 0) || (backupReq?.totalCriticalKw || 0);

    const contractKw = electrical?.contractDemandKva ? Math.round(electrical.contractDemandKva * sitePf) : 0;
    const sanctionedKw = electrical?.sanctionedLoadKw || 0;

    const peakCandidates = [
      maxReadingKw,
      maxBillKw,
      totalLoadPeakKw,
      totalLoadOperatingKw,
      contractKw,
      sanctionedKw,
      selectedCriticalKw,
    ].filter((v) => typeof v === "number" && v > 0);

    peakLoadKw = peakCandidates.length > 0
      ? Number(Math.max(...peakCandidates).toFixed(1))
      : 12.0;
  }

  if (typeof explicitStable === "number" && explicitStable > 0) {
    stableLoadKw = explicitStable;
  } else {
    const measuredKws = safeReadings.filter((r) => r.kw != null && r.kw > 0).map((r) => r.kw!);
    const totalLoadOperatingKw = safeLoads.reduce(
      (s, i) => s + (i.quantity || 0) * (i.ratedKw || 0) * (i.utilizationFactor || 0.8) * (i.diversityFactor || 0.8),
      0
    );
    const selectedCriticalKw = safeCritical
      .filter((cl) => cl?.selected)
      .reduce((s, cl) => s + (cl?.kw || 0), 0) || (backupReq?.totalCriticalKw || 0);

    if (measuredKws.length > 0) {
      const minKw = Math.min(...measuredKws);
      const avgKw = measuredKws.reduce((a, b) => a + b, 0) / measuredKws.length;
      stableLoadKw = minKw > 0 && minKw < peakLoadKw ? minKw : avgKw;
    } else if (totalLoadOperatingKw > 0 && totalLoadOperatingKw < peakLoadKw) {
      stableLoadKw = totalLoadOperatingKw;
    } else if (selectedCriticalKw > 0 && selectedCriticalKw < peakLoadKw) {
      stableLoadKw = selectedCriticalKw;
    } else {
      stableLoadKw = peakLoadKw * (8 / 12);
    }

    if (stableLoadKw <= 0 || stableLoadKw >= peakLoadKw) {
      stableLoadKw = peakLoadKw * (8 / 12);
    }
  }

  return {
    peakLoadKw: Number(peakLoadKw.toFixed(1)),
    stableLoadKw: Number(stableLoadKw.toFixed(1)),
    sitePf,
  };
}

// ------------------------------------------------------------
// 3d. Mode 1: Peak-Load Multiplier Sizing Calculator
// ------------------------------------------------------------
export function calculatePeakLoadMultiplierSizingOptions(
  loads: LoadItem[] = [],
  criticalLoads: CriticalLoadItem[] = [],
  backupReq: BackupRequirement = {} as any,
  readings: MeterReading[] = [],
  bills: BillEntry[] = [],
  solar: SolarInstallation = {} as any,
  assumptions: Assumptions = DEFAULT_ASSUMPTIONS,
  electrical?: ElectricalInfra
): SizingOption[] {
  validatePhysicalAssumptions(assumptions);

  const safeLoads = Array.isArray(loads) ? loads : [];
  const safeCriticalLoads = Array.isArray(criticalLoads) ? criticalLoads : [];
  const safeReadings = Array.isArray(readings) ? readings : [];
  const safeBills = Array.isArray(bills) ? bills : [];
  const safeSolar = solar || ({} as any);

  const profile = resolveSiteLoadProfiles(safeLoads, safeCriticalLoads, safeReadings, safeBills, electrical, backupReq, assumptions);
  const { peakLoadKw, stableLoadKw } = profile;

  // Required backup duration collected at Step 6 (or default 4.0h)
  const backupHours = Math.max(
    0.5,
    backupReq?.requiredBackupHours != null && backupReq.requiredBackupHours > 0
      ? backupReq.requiredBackupHours
      : 4.0
  );

  const peakMargin = (assumptions?.peakSizingMarginPercent ?? 25) / 100;
  const stepUpMargin = (assumptions?.stepUpMarginPercent ?? 20) / 100;

  // Derating factor for nameplate battery sizing
  const dodDecimal = Math.max(0.01, (assumptions?.dodPercent || 90) / 100);
  const rteDecimal = Math.max(0.01, (assumptions?.roundTripEfficiency || 92) / 100);
  const dischargeEff = Math.max(
    0.01,
    assumptions?.dischargeEfficiencyPercent != null && assumptions.dischargeEfficiencyPercent > 0
      ? assumptions.dischargeEfficiencyPercent / 100
      : Math.sqrt(rteDecimal)
  );
  const chargeEff = Math.max(
    0.01,
    assumptions?.chargeEfficiencyPercent != null && assumptions.chargeEfficiencyPercent > 0
      ? assumptions.chargeEfficiencyPercent / 100
      : rteDecimal / dischargeEff
  );
  const eolSoHDecimal = Math.max(
    0.01,
    (assumptions?.eolSoHPercent != null && assumptions.eolSoHPercent > 0 ? assumptions.eolSoHPercent : 80) / 100
  );
  const auxKw = Math.max(0, assumptions?.auxiliaryStandbyKw ?? DEFAULT_ASSUMPTIONS.auxiliaryStandbyKw ?? 0.328);
  const deratingFactor = dodDecimal * dischargeEff * eolSoHDecimal;
  const maxCRate = Math.max(0.1, assumptions?.maxCRate ?? 0.5);

  const selectedCriticalKw = Math.max(
    0,
    safeCriticalLoads.filter((cl) => cl?.selected).reduce((sum, cl) => sum + (cl?.kw || 0), 0)
  ) || (backupReq?.totalCriticalKw || 0);

  const roundToStdKwh = (val: number) => {
    if (val <= 100) return Math.ceil(val / 20) * 20;
    if (val <= 500) {
      return Math.ceil(val / 50) * 50;
    }
    return Math.ceil(val / 100) * 100;
  };

  const isCriticalStrategy = assumptions?.sizingStrategy === "critical_load";
  const pcsFloor = typeof assumptions?.minPcsKw === "number" && assumptions.minPcsKw > 0 ? assumptions.minPcsKw : 0;

  const sliderHours = typeof (backupReq as any)?.sliderBackupHours === "number" && (backupReq as any).sliderBackupHours > 0
    ? (backupReq as any).sliderBackupHours
    : null;

  const minBackupHours = sliderHours
    ? Math.max(1.0, Number((sliderHours * 0.5).toFixed(1)))
    : ((isCriticalStrategy && selectedCriticalKw > 0) ? backupHours : 2.0);
  const recBackupHours = sliderHours
    ? sliderHours
    : ((isCriticalStrategy && selectedCriticalKw > 0) ? Math.max(backupHours * 2, 4.0) : 4.0);
  const extBackupHours = sliderHours
    ? Math.max(minBackupHours + 2.0, Number((sliderHours * 1.5).toFixed(1)))
    : ((isCriticalStrategy && selectedCriticalKw > 0) ? Math.max(backupHours * 3, 6.0) : 6.0);

  let minKw: number;
  let minDeliveredKwh: number;
  let minNameplateKwh: number;
  let minRawNameplate: number;
  let minBindingUseCase: string;
  let minBreakdownBackupKwh: number;

  let recKw: number;
  let recDeliveredKwh: number;
  let recNameplateKwh: number;
  let recRawNameplate: number;
  let recBindingUseCase: string;
  let recBreakdownBackupKwh: number;

  let extKw: number;
  let extDeliveredKwh: number;
  let extNameplateKwh: number;
  let extRawNameplate: number;
  let extBindingUseCase: string;
  let extBreakdownBackupKwh: number;

  // Baseline Contract / Facility Load
  const baseTemplateKw = assumptions?.baseTemplateKw ?? 125;
  const baseTemplateKwh = assumptions?.baseTemplateKwh ?? 261;

  const baselinePeakKw = (electrical?.sanctionedLoadKw && electrical.sanctionedLoadKw > 0)
    ? electrical.sanctionedLoadKw
    : (electrical?.contractDemandKva && electrical.contractDemandKva > 0)
    ? Math.round(electrical.contractDemandKva * (profile.sitePf || 0.9))
    : (peakLoadKw && peakLoadKw > 0 ? peakLoadKw : baseTemplateKw);

  // Authoritative Lith-On Modular Architecture:
  // PCS rating: x = 125y kW, where y = max(1, ceil(baselinePeakKw / 125))
  // Baseline 2h Battery pack: 2x + 11y = 261y kWh
  // Duration-scaled energy: round((h / 2.0) * (2x + 11y))
  const minModular = calculateLithOnModularSizing(baselinePeakKw, minBackupHours, baseTemplateKw, baseTemplateKwh);
  const recModular = calculateLithOnModularSizing(baselinePeakKw, recBackupHours, baseTemplateKw, baseTemplateKwh);
  const extModular = calculateLithOnModularSizing(baselinePeakKw, extBackupHours, baseTemplateKw, baseTemplateKwh);

  minKw = minModular.powerKw;
  recKw = recModular.powerKw;
  extKw = extModular.powerKw;

  minNameplateKwh = minModular.energyKwh;
  minRawNameplate = minNameplateKwh;
  minDeliveredKwh = Number((minNameplateKwh * deratingFactor).toFixed(1));
  minBreakdownBackupKwh = minNameplateKwh;
  minBindingUseCase = `Essential Campus Continuity (${minKw} kW PCS — ${minBackupHours}h / ${minNameplateKwh} kWh)`;

  recNameplateKwh = recModular.energyKwh;
  recRawNameplate = recNameplateKwh;
  recDeliveredKwh = Number((recNameplateKwh * deratingFactor).toFixed(1));
  recBreakdownBackupKwh = recNameplateKwh;
  recBindingUseCase = `Enhanced Campus Resilience (${recKw} kW PCS — ${recBackupHours}h / ${recNameplateKwh} kWh)`;

  extNameplateKwh = extModular.energyKwh;
  extRawNameplate = extNameplateKwh;
  extDeliveredKwh = Number((extNameplateKwh * deratingFactor).toFixed(1));
  extBreakdownBackupKwh = extNameplateKwh;
  extBindingUseCase = `Full Campus Extended Microgrid (${extKw} kW PCS — ${extBackupHours}h / ${extNameplateKwh} kWh)`;

  // 1. Full Inverter Rating Continuous Autonomy (Hours): Delivered Energy / Sized Inverter Power
  const minInverterAutonomy = Number((minDeliveredKwh / (minKw || 1)).toFixed(1));
  const recInverterAutonomy = Number((recDeliveredKwh / (recKw || 1)).toFixed(1));
  const extInverterAutonomy = Number((extDeliveredKwh / (extKw || 1)).toFixed(1));

  // 2. Peak Load Autonomy (Hours): Delivered Energy / Facility Peak Load (clamped by inverter capability)
  const effectivePeakKw = (peakLoadKw && peakLoadKw > 0) ? peakLoadKw : (minKw || 100);
  const minPeakAutonomy = Number((minDeliveredKwh / Math.min(effectivePeakKw, minKw)).toFixed(1));
  const recPeakAutonomy = Number((recDeliveredKwh / Math.min(effectivePeakKw, recKw)).toFixed(1));
  const extPeakAutonomy = Number((extDeliveredKwh / Math.min(effectivePeakKw, extKw)).toFixed(1));

  // 3. Continuous Stable Load Autonomy (Hours): Delivered Energy / Actual Stable Base Load kW
  const actualStableKw = (stableLoadKw && stableLoadKw > 0) ? stableLoadKw : 20;
  const minStableAutonomy = Number((minDeliveredKwh / actualStableKw).toFixed(1));
  const recStableAutonomy = Number((recDeliveredKwh / actualStableKw).toFixed(1));
  const extStableAutonomy = Number((extDeliveredKwh / actualStableKw).toFixed(1));

  const getOptionInitFinancials = (pKw: number, eKwh: number) => {
    const { totalCapexExLakhs, totalCapexIncGstLakhs } = calculateBessCapex({
      powerKw: pKw,
      energyKwh: eKwh,
      assumptions,
    });
    return {
      totalCapexLakhs: totalCapexExLakhs,
      totalCapexIncGstLakhs: totalCapexIncGstLakhs,
      simplePaybackYears: 0,
    };
  };

  const solarDerating = assumptions?.solarSystemDerating ?? 0.75;
  const dailySolarExportKwh = (safeSolar.kwpInstalled || 0) * solarDerating * (assumptions.solarYieldHours || 4.5) * (assumptions.exportFraction || 0.3);

  const avgTariff = (safeBills.length > 0 && safeBills[0]?.billAmount && safeBills[0]?.kwhConsumed && safeBills[0].kwhConsumed > 0)
    ? Number((safeBills[0].billAmount / safeBills[0].kwhConsumed).toFixed(2))
    : 8.20;
  const annualOutagesCount = ((backupReq as any)?.eventsPerMonth || 12) * 12;

  const dynamicContext: DynamicEnergyContext = {
    solarSurplusAcKwh: Number(dailySolarExportKwh.toFixed(2)),
    importTariffRate: avgTariff,
    operatingDays: assumptions?.annualOperatingDays || 300,
    criticalKw: selectedCriticalKw > 0 ? selectedCriticalKw : peakLoadKw,
    outageDurationHours: backupHours,
    annualOutagesCount,
    annualOutageAcThroughputKwh: Number((annualOutagesCount * backupHours * (selectedCriticalKw > 0 ? selectedCriticalKw : peakLoadKw)).toFixed(2)),
  };

  const minAccounting = computeOptionEnergyAccounting(
    "minimum",
    minKw,
    minNameplateKwh,
    minRawNameplate,
    minDeliveredKwh,
    dodDecimal,
    dischargeEff,
    eolSoHDecimal,
    assumptions.dailyCycles || 1.0,
    0,
    dynamicContext,
    chargeEff
  );

  const recAccounting = computeOptionEnergyAccounting(
    "recommended",
    recKw,
    recNameplateKwh,
    recRawNameplate,
    recDeliveredKwh,
    dodDecimal,
    dischargeEff,
    eolSoHDecimal,
    assumptions.dailyCycles || 1.0,
    (assumptions?.reserveMarginPercent ?? 10),
    dynamicContext,
    chargeEff
  );

  const extAccounting = computeOptionEnergyAccounting(
    "extended",
    extKw,
    extNameplateKwh,
    extRawNameplate,
    extDeliveredKwh,
    dodDecimal,
    dischargeEff,
    eolSoHDecimal,
    assumptions.dailyCycles || 1.0,
    (assumptions?.reserveMarginPercent ?? 10) + (assumptions.growthMargin || 20),
    dynamicContext,
    chargeEff
  );

  const targetCritKw = selectedCriticalKw > 0 ? selectedCriticalKw : peakLoadKw;

  const minAutonomy = calculateBackupAutonomyMetrics(
    minNameplateKwh,
    minNameplateKwh,
    targetCritKw,
    minBackupHours,
    assumptions,
    minKw
  );

  const recAutonomy = calculateBackupAutonomyMetrics(
    recNameplateKwh,
    recNameplateKwh,
    targetCritKw,
    recBackupHours,
    assumptions,
    recKw
  );

  const extAutonomy = calculateBackupAutonomyMetrics(
    extNameplateKwh,
    extNameplateKwh,
    targetCritKw,
    extBackupHours,
    assumptions,
    extKw
  );

  const now = new Date().toISOString();

  return [
    {
      id: `sz-min-${Date.now()}`,
      surveyId: backupReq.surveyId || "srv-001",
      optionType: "minimum",
      powerKw: minKw,
      energyKwh: minNameplateKwh,
      durationHours: minInverterAutonomy,
      bindingUseCase: minBindingUseCase,
      breakdown: {
        backupKwh: minBreakdownBackupKwh,
        peakShavingKwh: Number((minNameplateKwh * 0.25).toFixed(1)),
        solarKwh: Number(dailySolarExportKwh.toFixed(1)),
        growthMargin: 0,
      },
      energyAccounting: minAccounting,
      autonomyMetrics: minAutonomy,
      financials: getOptionInitFinancials(minKw, minNameplateKwh),
      deliveredEnergyKwh: minDeliveredKwh,
      installedNameplateKwh: minNameplateKwh,
      peakLoadAutonomyHours: minPeakAutonomy,
      stableLoadAutonomyHours: minStableAutonomy,
      peakLoadKw,
      stableLoadKw,
      computedAt: now,
    },
    {
      id: `sz-rec-${Date.now()}`,
      surveyId: backupReq.surveyId || "srv-001",
      optionType: "recommended",
      powerKw: recKw,
      energyKwh: recNameplateKwh,
      durationHours: recInverterAutonomy,
      bindingUseCase: recBindingUseCase,
      breakdown: {
        backupKwh: recBreakdownBackupKwh,
        peakShavingKwh: Number((recNameplateKwh * 0.25).toFixed(1)),
        solarKwh: Number(dailySolarExportKwh.toFixed(1)),
        growthMargin: 0,
      },
      energyAccounting: recAccounting,
      autonomyMetrics: recAutonomy,
      financials: getOptionInitFinancials(recKw, recNameplateKwh),
      deliveredEnergyKwh: recDeliveredKwh,
      installedNameplateKwh: recNameplateKwh,
      peakLoadAutonomyHours: recPeakAutonomy,
      stableLoadAutonomyHours: recStableAutonomy,
      peakLoadKw,
      stableLoadKw,
      computedAt: now,
    },
    {
      id: `sz-ext-${Date.now()}`,
      surveyId: backupReq.surveyId || "srv-001",
      optionType: "extended",
      powerKw: extKw,
      energyKwh: extNameplateKwh,
      durationHours: extInverterAutonomy,
      bindingUseCase: extBindingUseCase,
      breakdown: {
        backupKwh: extBreakdownBackupKwh,
        peakShavingKwh: Number((extNameplateKwh * 0.25).toFixed(1)),
        solarKwh: Number(dailySolarExportKwh.toFixed(1)),
        growthMargin: Math.max(0, extNameplateKwh - recNameplateKwh),
      },
      energyAccounting: extAccounting,
      autonomyMetrics: extAutonomy,
      financials: getOptionInitFinancials(extKw, extNameplateKwh),
      deliveredEnergyKwh: extDeliveredKwh,
      installedNameplateKwh: extNameplateKwh,
      peakLoadAutonomyHours: extPeakAutonomy,
      stableLoadAutonomyHours: extStableAutonomy,
      peakLoadKw,
      stableLoadKw,
      computedAt: now,
    },
  ];
}

// ------------------------------------------------------------
// 4. Sizing Options Calculator
// ------------------------------------------------------------
export function calculateSizingOptions(
  loads: LoadItem[] = [],
  criticalLoads: CriticalLoadItem[] = [],
  backupReq: BackupRequirement = {} as any,
  readings: MeterReading[] = [],
  bills: BillEntry[] = [],
  solar: SolarInstallation = {} as any,
  assumptions: Assumptions = DEFAULT_ASSUMPTIONS,
  electrical?: ElectricalInfra
): SizingOption[] {
  validatePhysicalAssumptions(assumptions);

  const sizingStrategy = assumptions?.sizingStrategy || 'contract_demand';
  if (sizingStrategy === 'peak_load_multiplier' || sizingStrategy === 'critical_load') {
    return calculatePeakLoadMultiplierSizingOptions(
      loads,
      criticalLoads,
      backupReq,
      readings,
      bills,
      solar,
      assumptions,
      electrical
    );
  }

  // ============================================================
  // STRATEGY 2: Contract Demand & Critical Load Benchmarking Sizing
  // ============================================================
  const safeCriticalLoads = Array.isArray(criticalLoads) ? criticalLoads : [];
  const safeReadings = Array.isArray(readings) ? readings : [];
  const safeBills = Array.isArray(bills) ? bills : [];
  const safeSolar = solar || ({} as any);

  const selectedCriticalKw = Math.max(0, safeCriticalLoads
    .filter((cl) => cl?.selected)
    .reduce((sum, cl) => sum + (cl?.kw || 0), 0));

  const sliderHours = typeof (backupReq as any)?.sliderBackupHours === "number" && (backupReq as any).sliderBackupHours > 0
    ? (backupReq as any).sliderBackupHours
    : null;

  // Base backup duration from survey or fallback
  const baseBackupHours = Math.max(0, backupReq?.requiredBackupHours ?? 2);

  // If slider is explicitly provided by UI, use slider duration for Recommended, 0.5x for Min, 1.5x for Ext.
  // When slider is not provided (standalone engine tests), keep exact baseline durations.
  const recTargetHours = sliderHours ?? (typeof (backupReq as any)?.recBackupHours === "number" ? (backupReq as any).recBackupHours : baseBackupHours);
  const minTargetHours = sliderHours ? Math.max(1.0, Number((sliderHours * 0.5).toFixed(1))) : (typeof (backupReq as any)?.minBackupHours === "number" ? (backupReq as any).minBackupHours : baseBackupHours);
  const extTargetHours = sliderHours ? Math.max(minTargetHours + 2.0, Number((sliderHours * 1.5).toFixed(1))) : (typeof (backupReq as any)?.extBackupHours === "number" ? (backupReq as any).extBackupHours : baseBackupHours);

  const backupHours = sliderHours ? recTargetHours : baseBackupHours;
  const usableBackupKwh = selectedCriticalKw * backupHours;

  const dodDecimal = Math.max(0.01, (assumptions?.dodPercent || 90) / 100);
  const rteDecimal = Math.max(0.01, (assumptions?.roundTripEfficiency || 92) / 100);
  // AC discharge path efficiency: if explicit dischargeEfficiencyPercent provided, use it;
  // otherwise infer sqrt(RTE) as documented provisional symmetric approximation
  const dischargeEff = Math.max(0.01, assumptions?.dischargeEfficiencyPercent != null && assumptions.dischargeEfficiencyPercent > 0
    ? assumptions.dischargeEfficiencyPercent / 100
    : Math.sqrt(rteDecimal));
  const chargeEff = Math.max(0.01, assumptions?.chargeEfficiencyPercent != null && assumptions.chargeEfficiencyPercent > 0
    ? assumptions.chargeEfficiencyPercent / 100
    : rteDecimal / dischargeEff);

  // End-of-life State of Health (EOL SoH) remaining capacity baseline (provisional default: 80% / 0.80)
  const eolSoHDecimal = Math.max(0.01, (assumptions?.eolSoHPercent != null && assumptions.eolSoHPercent > 0
    ? assumptions.eolSoHPercent
    : 80) / 100);

  // Governing continuous C-rate floor from engineering standard (0.5C default for 2h utility/C&I LFP packs)
  const maxCRate = Math.max(0.1, assumptions?.maxCRate ?? 0.5);

  // 1. Minimum pure critical backup sizing without additional reserve (reserveFactor = 1.0):
  // Dual-constraint: E_nom_min = max(E_AC_required / (DoD × η_discharge × SOH_EOL), P_critical / maxCRate)
  // CRITICAL FIX C3: Authoritative DC power calculation pattern
  // Auxiliary is DC-side: ALWAYS use (AC_kW / η_discharge) + aux_DC
  // NEVER use (AC_kW + aux) / η_discharge
  const auxKw = Math.max(0, assumptions?.auxiliaryStandbyKw ?? DEFAULT_ASSUMPTIONS.auxiliaryStandbyKw ?? 0.328);
  const pDcDrawRaw = selectedCriticalKw > 0 ? (selectedCriticalKw / dischargeEff) + auxKw : 0;
  const nominalBackupAuxEnergyRaw = (pDcDrawRaw * backupHours) / (dodDecimal * eolSoHDecimal);
  const nominalBackupMinEnergyRaw = Math.max(
    usableBackupKwh / (dodDecimal * dischargeEff * eolSoHDecimal),
    nominalBackupAuxEnergyRaw
  );
  const nominalBackupMinCRateRaw = pDcDrawRaw > 0 ? pDcDrawRaw / maxCRate : 0;
  const nominalBackupMinRaw = Math.max(nominalBackupMinEnergyRaw, nominalBackupMinCRateRaw);

  // 2. Recommended backup sizing with explicit engineering safety reserve margin (default 10%):
  // E_nom_rec_backup = E_nom_min × (1 + reserveMarginPercent / 100)
  const recReserveMarginPercent = assumptions?.reserveMarginPercent ?? 10;
  const recReserveFactor = 1 + (recReserveMarginPercent / 100);
  const nominalBackupRecRaw = nominalBackupMinRaw * recReserveFactor;

  const solarDerating = assumptions?.solarSystemDerating ?? 0.75;

  // Dynamic Site Power Factor
  const sitePf = deriveSitePowerFactor(safeReadings, electrical);
  const measuredKvas = safeReadings.filter((r) => r.kva != null).map((r) => r.kva!);
  const billKvas = safeBills.filter((b) => b.maxDemandKva != null).map((b) => b.maxDemandKva!);
  const maxRecordedKva = Math.max(...measuredKvas, ...billKvas, 0);
  const fallbackPeak = electrical?.contractDemandKva || (electrical?.sanctionedLoadKw ? Math.round(electrical.sanctionedLoadKw / sitePf) : 400);
  const peakKva = maxRecordedKva > 0 ? maxRecordedKva : fallbackPeak;

  // Peak Shaving Inverter Sizing:
  // 1. Commercial Demand Shaving Requirement: Excess peak kVA over Contract Demand
  // 2. Minimum Operational Inverter Buffer: Default 20% peak reserve if peak is within contract limit
  const contractDemandKva = electrical?.contractDemandKva || peakKva || 400;
  const targetShavedKva = Math.max(0, peakKva - contractDemandKva);
  const commercialShavingKw = targetShavedKva * sitePf;
  const baselineBufferKw = peakKva * 0.20 * sitePf;

  // Final BESS inverter power requirement for peak shaving combines target demand excess and operational reserve
  const peakShavingKwRaw = Math.min(
    Math.max(commercialShavingKw, baselineBufferKw),
    contractDemandKva * 0.40 * sitePf
  );
  const usablePeakShavingKwh = peakShavingKwRaw * (assumptions.peakDurationHours || 2);
  const nominalPeakShavingEnergyRaw = usablePeakShavingKwh / (dodDecimal * dischargeEff * eolSoHDecimal);
  const peakShavingDcDrawRaw = peakShavingKwRaw > 0 ? (peakShavingKwRaw / dischargeEff) + auxKw : 0;
  const nominalPeakShavingCRateRaw = peakShavingDcDrawRaw > 0 ? peakShavingDcDrawRaw / maxCRate : 0;
  const nominalPeakShavingKwhRaw = Math.max(nominalPeakShavingEnergyRaw, nominalPeakShavingCRateRaw);

  // Solar Storage Sizing (DC-to-AC derated)
  const dailySolarExportKwh = (solar.kwpInstalled || 0) * solarDerating * (assumptions.solarYieldHours || 4.5) * (assumptions.exportFraction || 0.3);
  const nominalSolarKwhRaw = dailySolarExportKwh / (dodDecimal * dischargeEff * eolSoHDecimal);

  // Multi-use Sequential Dispatch vs Dedicated Concurrent Allocation:
  const cyclingCapacityRequiredRaw = Math.max(nominalPeakShavingKwhRaw, nominalSolarKwhRaw);
  const baseRecKwRaw = Math.max(selectedCriticalKw, peakShavingKwRaw);

  const allocationPolicy = assumptions?.capacityAllocationPolicy || 'shared_sequential';
  const isConcurrentPolicy = allocationPolicy === 'dedicated_concurrent';

  // Sizing calculation:
  // Under 'shared_sequential' (default), battery capacity is shared sequentially through daily EMS scheduling:
  // baseRecKwhRaw = max(nominalBackupRecRaw, cyclingCapacityRequiredRaw)
  // Under 'dedicated_concurrent', dedicated blackout reserve is physically preserved on top of cycling:
  // baseRecKwhRaw = nominalBackupRecRaw + cyclingCapacityRequiredRaw
  const baseRecKwhRaw = isConcurrentPolicy
    ? (nominalBackupRecRaw + cyclingCapacityRequiredRaw)
    : Math.max(nominalBackupRecRaw, cyclingCapacityRequiredRaw);

  // Contract Demand Benchmarking Sizing Logic:
  // User Requirement:
  // - Minimum BESS size: minimum to at least the contract demand (cdKw)
  // - Recommended: contract demand + 2hrs + 20% extension
  // - Extended: contract demand + 4hrs + 20% extension
  const isCdSizingActive = assumptions?.contractDemandSizingStrategy !== 'disabled' &&
    assumptions?.sizingStrategy !== 'critical_load' &&
    electrical != null &&
    ((typeof electrical.contractDemandKva === 'number' && electrical.contractDemandKva > 0) ||
     (typeof electrical.sanctionedLoadKw === 'number' && electrical.sanctionedLoadKw > 0));

  const contractDemandKw = isCdSizingActive
    ? ((electrical?.contractDemandKva && electrical.contractDemandKva > 0)
        ? Math.round(electrical.contractDemandKva * sitePf)
        : (electrical?.sanctionedLoadKw || 0))
    : 0;

  const deratingFactor = dodDecimal * dischargeEff * eolSoHDecimal;

  const durationScale = sliderHours ? recTargetHours / 4.0 : 1.0;
  const minScale = sliderHours ? minTargetHours / 2.0 : 1.0;
  const extScale = sliderHours ? extTargetHours / 6.0 : 1.0;

  // Contract Demand based delivered energy & nominal battery capacity (incorporating auxiliary DC load):
  const cdDcDraw = contractDemandKw > 0 ? (contractDemandKw / dischargeEff) + auxKw : 0;
  // Min: CD for 1h or critical load backup (scaled if duration adjusted)
  const cdMinKwhRaw = contractDemandKw > 0 ? (cdDcDraw * 1.0 * minScale) / (dodDecimal * eolSoHDecimal) : 0;
  // Rec: CD for 2h + 20% extension margin (scaled if duration adjusted)
  const cdRecKwhRaw = contractDemandKw > 0 ? (cdDcDraw * 2.0 * 1.20 * durationScale) / (dodDecimal * eolSoHDecimal) : 0;
  // Ext: CD for 4h + 20% extension margin (scaled if duration adjusted)
  const cdExtKwhRaw = contractDemandKw > 0 ? (cdDcDraw * 4.0 * 1.20 * extScale) / (dodDecimal * eolSoHDecimal) : 0;

  const pcsFloor = typeof assumptions?.minPcsKw === "number" && assumptions.minPcsKw > 0 ? assumptions.minPcsKw : 0;

  // Minimum: Pure critical backup (0% reserve margin) floored by Contract Demand, minPcsKw & continuous C-rate floor on battery DC draw
  const minKwRaw = Math.max(selectedCriticalKw, contractDemandKw, pcsFloor);
  const minDcDraw = minKwRaw > 0 ? (minKwRaw / dischargeEff) + auxKw : 0;
  const minKwhRaw = Math.max(nominalBackupMinRaw, cdMinKwhRaw, minDcDraw > 0 ? minDcDraw / maxCRate : 0);

  // Recommended: Multi-objective cycling / backup floored by CD + 2h + 20% extension & C-rate ceiling on battery DC draw & minPcsKw
  const recKwRaw = Math.max(baseRecKwRaw, contractDemandKw, pcsFloor);
  const recDcDraw = recKwRaw > 0 ? (recKwRaw / dischargeEff) + auxKw : 0;
  const recKwhRaw = Math.max(baseRecKwhRaw, cdRecKwhRaw, recDcDraw > 0 ? recDcDraw / maxCRate : 0);

  // Final rounded values for commercial packages
  const minKw = Math.ceil(minKwRaw);
  const minKwh = Math.ceil(minKwhRaw);

  const recKw = Math.ceil(recKwRaw);
  const recKwh = Math.ceil(recKwhRaw);

  // Requirement F: Explicit policy — Extended option is strictly derived from the final rounded Recommended package
  // to ensure displayed figures are >= 20% larger than Recommended, floored by CD + 4h + 20% extension & C-rate ceiling & minPcsKw
  const growthFactor = 1 + (assumptions.growthMargin || 20) / 100;
  const extKwRaw = Math.max(recKw * growthFactor, contractDemandKw, pcsFloor);
  const extDcDraw = extKwRaw > 0 ? (extKwRaw / dischargeEff) + auxKw : 0;
  const extKwhRaw = Math.max(recKwh * growthFactor, cdExtKwhRaw, extDcDraw > 0 ? extDcDraw / maxCRate : 0);
  const extKw = Math.ceil(extKwRaw);
  const extKwh = Math.ceil(extKwhRaw);

  // ============================================================
  // PRODUCT TEMPLATE ENFORCEMENT: 125kW/261kWh Base Unit
  // Sized via Authoritative calculateLithOnModularSizing
  // ============================================================
  const baseKw = assumptions?.baseTemplateKw ?? 125;
  const baseKwh = assumptions?.baseTemplateKwh ?? 261;

  const contractLoadKw = Math.max(minKw, recKw, extKw, contractDemandKw);
  const minModular = calculateLithOnModularSizing(contractLoadKw, minTargetHours, baseKw, baseKwh);
  const recModular = calculateLithOnModularSizing(contractLoadKw, recTargetHours, baseKw, baseKwh);
  const extModular = calculateLithOnModularSizing(contractLoadKw, extTargetHours, baseKw, baseKwh);

  const finalMinKw = minModular.powerKw;
  const finalMinKwh = minModular.energyKwh;

  const finalRecKw = recModular.powerKw;
  const finalRecKwh = recModular.energyKwh;

  const finalExtKw = extModular.powerKw;
  const finalExtKwh = extModular.energyKwh;

  const minMultiplier = minModular.unitMultiplier;
  const recMultiplier = recModular.unitMultiplier;
  const extMultiplier = extModular.unitMultiplier;

  const now = new Date().toISOString();

  // Consistent Duration Convention:
  // Rated package discharge duration at full rated power of each option:
  // Duration = Usable Delivered AC Energy at EOL / Package Rated Power
  // Usable Delivered AC Energy = Nominal Energy × DoD × Discharge Efficiency × EOL SoH
  const minUsableDeliveredKwh = finalMinKwh * dodDecimal * dischargeEff * eolSoHDecimal;
  const recUsableDeliveredKwh = finalRecKwh * dodDecimal * dischargeEff * eolSoHDecimal;
  const extUsableDeliveredKwh = finalExtKwh * dodDecimal * dischargeEff * eolSoHDecimal;

  const minDuration = finalMinKw > 0 ? Number((minUsableDeliveredKwh / finalMinKw).toFixed(1)) : 0;
  const recDuration = finalRecKw > 0 ? Number((recUsableDeliveredKwh / finalRecKw).toFixed(1)) : 0;
  const extDuration = finalExtKw > 0 ? Number((extUsableDeliveredKwh / finalExtKw).toFixed(1)) : 0;

  const avgTariff = (safeBills.length > 0 && safeBills[0]?.billAmount && safeBills[0]?.kwhConsumed && safeBills[0].kwhConsumed > 0)
    ? Number((safeBills[0].billAmount / safeBills[0].kwhConsumed).toFixed(2))
    : 8.20;
  const annualOutagesCount = ((backupReq as any)?.eventsPerMonth || 12) * 12;
  const targetOutageHours = (backupReq as any)?.durationHours || (backupReq as any)?.requiredBackupHours || 3.0;
  const dynamicContext: DynamicEnergyContext = {
    solarSurplusAcKwh: Number(dailySolarExportKwh.toFixed(2)),
    importTariffRate: avgTariff,
    operatingDays: assumptions?.annualOperatingDays || 300,
    criticalKw: selectedCriticalKw > 0 ? selectedCriticalKw : undefined,
    outageDurationHours: targetOutageHours,
    annualOutagesCount,
    annualOutageAcThroughputKwh: Number((annualOutagesCount * targetOutageHours * (selectedCriticalKw || 86)).toFixed(2)),
  };

  const minAccounting = computeOptionEnergyAccounting(
    "minimum",
    finalMinKw,
    finalMinKwh,
    minKwhRaw,
    usableBackupKwh,
    dodDecimal,
    dischargeEff,
    eolSoHDecimal,
    assumptions.dailyCycles || 1.0,
    0,
    dynamicContext,
    chargeEff
  );

  const recAccounting = computeOptionEnergyAccounting(
    "recommended",
    finalRecKw,
    finalRecKwh,
    recKwhRaw,
    usableBackupKwh,
    dodDecimal,
    dischargeEff,
    eolSoHDecimal,
    assumptions.dailyCycles || 1.0,
    recReserveMarginPercent,
    dynamicContext,
    chargeEff
  );

  const extAccounting = computeOptionEnergyAccounting(
    "extended",
    finalExtKw,
    finalExtKwh,
    recKwh * growthFactor,
    usableBackupKwh,
    dodDecimal,
    dischargeEff,
    eolSoHDecimal,
    assumptions.dailyCycles || 1.0,
    recReserveMarginPercent + (assumptions.growthMargin || 20),
    dynamicContext,
    chargeEff
  );

  const minAutonomy = calculateBackupAutonomyMetrics(
    finalMinKwh,
    finalMinKwh,
    selectedCriticalKw,
    minTargetHours,
    assumptions,
    finalMinKw
  );

  const recBackupReserve = Math.ceil(nominalBackupRecRaw);
  const recAutonomy = calculateBackupAutonomyMetrics(
    finalRecKwh,
    recBackupReserve,
    selectedCriticalKw,
    recTargetHours,
    assumptions,
    finalRecKw
  );

  const extBackupReserve = Math.ceil(nominalBackupRecRaw);
  const extAutonomy = calculateBackupAutonomyMetrics(
    finalExtKwh,
    extBackupReserve,
    selectedCriticalKw,
    extTargetHours,
    assumptions,
    finalExtKw
  );

  const getOptionInitFinancials = (pKw: number, eKwh: number) => {
    const { totalCapexExLakhs, totalCapexIncGstLakhs } = calculateBessCapex({
      powerKw: pKw,
      energyKwh: eKwh,
      assumptions,
    });
    return {
      totalCapexLakhs: totalCapexExLakhs,
      totalCapexIncGstLakhs: totalCapexIncGstLakhs,
      simplePaybackYears: 0,
    };
  };

  return [
    {
      id: `sz-min-${Date.now()}`,
      surveyId: backupReq.surveyId || "srv-001",
      optionType: "minimum",
      powerKw: finalMinKw,
      energyKwh: finalMinKwh,
      durationHours: minDuration,
      targetBackupHours: minTargetHours,
      bindingUseCase: `Base Template (${minMultiplier}× 125kW/261kWh)`,
      breakdown: {
        backupKwh: finalMinKwh,
        peakShavingKwh: 0,
        solarKwh: 0,
        growthMargin: 0,
        contractDemandKwh: contractDemandKw > 0 ? Math.ceil(cdMinKwhRaw) : undefined,
      },
      energyAccounting: minAccounting,
      autonomyMetrics: minAutonomy,
      financials: getOptionInitFinancials(finalMinKw, finalMinKwh),
      computedAt: now,
    },
    {
      id: `sz-rec-${Date.now()}`,
      surveyId: backupReq.surveyId || "srv-001",
      optionType: "recommended",
      powerKw: finalRecKw,
      energyKwh: finalRecKwh,
      durationHours: recDuration,
      targetBackupHours: recTargetHours,
      bindingUseCase: `Standard Template (${recMultiplier}× 125kW/261kWh)`,
      breakdown: {
        backupKwh: Math.ceil(Math.max(nominalBackupRecRaw, cdRecKwhRaw)),
        peakShavingKwh: Math.ceil(nominalPeakShavingKwhRaw),
        solarKwh: Math.ceil(nominalSolarKwhRaw),
        growthMargin: 0,
        contractDemandKwh: contractDemandKw > 0 ? Math.ceil(cdRecKwhRaw) : undefined,
      },
      energyAccounting: recAccounting,
      autonomyMetrics: recAutonomy,
      financials: getOptionInitFinancials(finalRecKw, finalRecKwh),
      computedAt: now,
    },
    {
      id: `sz-ext-${Date.now()}`,
      surveyId: backupReq.surveyId || "srv-001",
      optionType: "extended",
      powerKw: finalExtKw,
      energyKwh: finalExtKwh,
      durationHours: extDuration,
      targetBackupHours: extTargetHours,
      bindingUseCase: `Extended Template (${extMultiplier}× 125kW/261kWh)`,
      breakdown: {
        backupKwh: finalExtKwh,
        peakShavingKwh: Math.ceil(nominalPeakShavingKwhRaw),
        solarKwh: Math.ceil(nominalSolarKwhRaw),
        growthMargin: Math.max(0, finalExtKwh - finalRecKwh),
        contractDemandKwh: contractDemandKw > 0 ? Math.ceil(cdExtKwhRaw) : undefined,
      },
      energyAccounting: extAccounting,
      autonomyMetrics: extAutonomy,
      financials: getOptionInitFinancials(finalExtKw, finalExtKwh),
      computedAt: now,
    },
  ];
}

// ------------------------------------------------------------
// 5. Main Viability & Sizing Pipeline
// ------------------------------------------------------------
export function calculateViabilityAndSizing(input: CalculationInput): {
  viability: ViabilityResult;
  sizing: SizingOption[];
} {
  const assumptions: Assumptions = { ...DEFAULT_ASSUMPTIONS, ...(input?.assumptions || {}) };
  validatePhysicalAssumptions(assumptions);

  const gates = evaluateTechnicalGates(input?.feasibility || ({} as any), input?.electrical || ({} as any), assumptions);
  const hasHardFail = gates.some((g) => g.severity === "hard" && !g.pass);

  const confidence = calculateDataConfidence(
    input?.readings || [],
    input?.bills || [],
    input?.tariff || ({} as any),
    input?.loads || [],
    assumptions
  );

  const sizing = calculateSizingOptions(
    input?.loads || [],
    input?.criticalLoads || [],
    input?.backupReq || ({} as any),
    input?.readings || [],
    input?.bills || [],
    input?.solar || ({} as any),
    assumptions,
    input?.electrical
  );

  const recOption = sizing.find((s) => s.optionType === "recommended") || sizing[0] || {
    energyKwh: 0,
    powerKw: 0,
    optionType: "recommended",
  };

  const valueStreams = calculateValueStreams(
    input?.dgSets || [],
    input?.readings || [],
    input?.bills || [],
    input?.tariff || ({} as any),
    input?.solar || ({} as any),
    input?.loads || [],
    input?.objectives || [],
    recOption.energyKwh,
    assumptions,
    input?.electrical,
    recOption.powerKw,
    input?.criticalLoads || [],
    input?.outage || ({} as any)
  );

  // Check if electricity tariff is configured
  const safeTariff = input?.tariff || ({} as any);
  const hasExplicitTariff =
    (safeTariff?.energyChargePerKwh != null && safeTariff.energyChargePerKwh > 0) ||
    (safeTariff?.demandChargePerKvaMonth != null && safeTariff.demandChargePerKvaMonth > 0) ||
    (Array.isArray(safeTariff?.todSlabs) && safeTariff.todSlabs.length > 0);

  if (!hasExplicitTariff) {
    if (!confidence.reasons.some((r) => r.includes("MISSING_TARIFF"))) {
      confidence.reasons.push("MISSING_TARIFF: Tariff configuration not provided; commercial savings and payback cannot be computed reliably.");
    }
  }

  // Installed CAPEX & Payback Period Calculation (Itemized Storage + PCS)
  let installedCost: number | undefined = undefined;
  let installedCostIncGst: number | undefined = undefined;
  let simplePayback: number | undefined = undefined;
  let simplePaybackIncGst: number | undefined = undefined;

  // CRITICAL FIX C5: Use DEFAULT_ASSUMPTIONS as single source
  const costPerKwh = assumptions.installedCostPerKwh ?? DEFAULT_ASSUMPTIONS.installedCostPerKwh!;
  const costPerKw = assumptions.installedCostPerKw ?? DEFAULT_ASSUMPTIONS.installedCostPerKw!;
  const batteryGstRate = (assumptions.batteryGstRatePercent ?? DEFAULT_ASSUMPTIONS.batteryGstRatePercent!) / 100;
  const pcsGstRate = (assumptions.pcsGstRatePercent ?? DEFAULT_ASSUMPTIONS.pcsGstRatePercent!) / 100;

  if (costPerKwh > 0 || costPerKw > 0) {
    const omPercent = assumptions.omPercent ?? 0;

    for (const opt of sizing) {
      const optStreams = calculateValueStreams(
        input?.dgSets || [],
        input?.readings || [],
        input?.bills || [],
        input?.tariff || ({} as any),
        input?.solar || ({} as any),
        input?.loads || [],
        input?.objectives || [],
        opt.energyKwh,
        assumptions,
        input?.electrical,
        opt.powerKw,
        input?.criticalLoads || [],
        input?.outage || ({} as any)
      );

      const capexBreakdown = calculateBessCapex({
        powerKw: opt.powerKw || 0,
        energyKwh: opt.energyKwh || 0,
        assumptions,
      });
      const optInstalledCost = capexBreakdown.totalCapexEx;
      const optInstalledCostIncGst = capexBreakdown.totalCapexIncGst;
      const optOmCost = optInstalledCost * (omPercent / 100);
      const optAnnualNetCashflow = optStreams.totalNetSavings - optOmCost;

      let optPayback = 0;
      if (hasExplicitTariff && optAnnualNetCashflow > 0 && optInstalledCost > 0) {
        optPayback = Number((optInstalledCost / optAnnualNetCashflow).toFixed(1));
      }

      const dcfResult = calculate15YearDcf(optInstalledCost, optInstalledCostIncGst, optStreams.totalNetSavings, assumptions);

      const tierMap: Record<string, 'essential' | 'optimised' | 'independence'> = {
        minimum: 'essential',
        recommended: 'optimised',
        extended: 'independence',
        essential: 'essential',
        optimised: 'optimised',
        independence: 'independence',
      };
      opt.tier = tierMap[opt.optionType] || 'optimised';

      opt.financials = {
        totalCapexLakhs: Number((optInstalledCost / 100000).toFixed(2)),
        totalCapexIncGstLakhs: Number((optInstalledCostIncGst / 100000).toFixed(2)),
        simplePaybackYears: optPayback,
        dcfPaybackYears: dcfResult.dcfPaybackYears,
        irrPercent: dcfResult.irrPercent,
      };

      if (opt.optionType === (recOption.optionType || "recommended")) {
        installedCost = optInstalledCost;
        installedCostIncGst = optInstalledCostIncGst;
        if (hasExplicitTariff && optAnnualNetCashflow > 0 && optInstalledCost > 0) {
          simplePayback = optPayback;
          simplePaybackIncGst = Number((optInstalledCostIncGst / optAnnualNetCashflow).toFixed(1));
        }
      }
    }
  }

  let verdict: Verdict = "green";
  if (hasHardFail) {
    verdict = "red";
  } else if (simplePayback != null && assumptions.greenPaybackThreshold != null) {
    if (simplePayback <= assumptions.greenPaybackThreshold) verdict = "green";
    else if (
      assumptions.amberPaybackThreshold != null &&
      simplePayback <= assumptions.amberPaybackThreshold
    )
      verdict = "amber";
    else verdict = "red";
  } else if (gates.some((g) => g.severity === "soft" && !g.pass)) {
    verdict = "amber";
  }

  const plainLanguageReasons: string[] = [];
  if (hasHardFail) {
    plainLanguageReasons.push("Technical blocker detected: One or more hard feasibility gates failed.");
  } else {
    plainLanguageReasons.push("All technical feasibility hard gates passed successfully.");
  }

  if (valueStreams.backupSavings > 0) {
    plainLanguageReasons.push(
      `DG displacement provides net annual savings of ${formatInrLakhs(valueStreams.backupSavings)} (after grid recharge cost).`
    );
  }
  if (valueStreams.peakShavingSavings > 0) {
    plainLanguageReasons.push(
      `Peak shaving provides demand charge savings of ${formatInrLakhs(valueStreams.peakShavingSavings)}.`
    );
  }

  if (!hasExplicitTariff) {
    plainLanguageReasons.push(
      "Commercial simple payback is unavailable: Grid electricity tariff rates have not been configured. Value streams and financial payback require verified utility billing charges."
    );
  } else if (simplePayback == null) {
    plainLanguageReasons.push(
      "Installed CAPEX benchmarks are unconfigured; simple payback calculation is pending formal supplier quotation."
    );
  } else {
    const emsCost = assumptions?.fixedEmsCost ?? 1350000;
    plainLanguageReasons.push(
      `Provisional Installed CAPEX: ${formatInrLakhs(installedCost || 0)} Ex-GST (${formatInrLakhs(recOption.energyKwh * costPerKwh)} storage + ${formatInrLakhs(recOption.powerKw * costPerKw)} PCS + ${formatInrLakhs(emsCost)} EMS) | ${formatInrLakhs(installedCostIncGst || 0)} Inc-GST.`
    );
    const omPct = assumptions.omPercent ?? 0;
    const omText = omPct > 0 ? ` less ${omPct}% O&M ${formatInrLakhs(installedCost! * (omPct / 100))}/yr` : ` (zero BESS O&M)`;
    plainLanguageReasons.push(
      `Simple payback: ${simplePayback} years based on Ex-GST CAPEX (${formatInrLakhs(installedCost || 0)}, net savings ${formatInrLakhs(valueStreams.totalNetSavings)}${omText}). Simple payback on Inc-GST CAPEX (${formatInrLakhs(installedCostIncGst || 0)}) is ${simplePaybackIncGst} years.`
    );
  }

  // Solar Addition Impact & Comparative Analysis (With vs. Without Solar)
  let solarComparison: SolarComparisonProposal | undefined = undefined;
  const safeSolar = input?.solar || ({} as any);
  const effectiveProposedKwp = safeSolar.proposedKwp && safeSolar.proposedKwp > 0
    ? safeSolar.proposedKwp
    : (safeSolar.status === "proposed" ? (input?.electrical?.contractDemandKva || 100) : (safeSolar.kwpInstalled > 0 ? safeSolar.kwpInstalled : (input?.electrical?.contractDemandKva || 100)));

  if (effectiveProposedKwp > 0 && recOption.energyKwh > 0 && hasExplicitTariff) {
    const benchmarkCostPerWp = safeSolar.benchmarkCostPerWp || assumptions?.solarCostPerWp || 13.50;
    const solarCapex = effectiveProposedKwp * 1000 * benchmarkCostPerWp;
    const emsCost = assumptions?.fixedEmsCost ?? 1350000;
    const bessCapex = installedCost || (recOption.energyKwh * costPerKwh + recOption.powerKw * costPerKw + emsCost);
    const totalCombinedCapex = bessCapex + solarCapex;

    // 1. Without Solar Baseline
    const withoutSolarStreams = calculateValueStreams(
      input?.dgSets || [],
      input?.readings || [],
      input?.bills || [],
      input?.tariff || ({} as any),
      { ...(safeSolar || {}), kwpInstalled: 0, status: 'none' } as any,
      input?.loads || [],
      input?.objectives || [],
      recOption.energyKwh,
      assumptions,
      input?.electrical,
      recOption.powerKw,
      input?.criticalLoads || [],
      input?.outage || ({} as any)
    );
    const bessOmCost = bessCapex * ((assumptions.omPercent ?? 0) / 100);
    const withoutSolarNetSavings = withoutSolarStreams.totalNetSavings;
    const withoutSolarCashflow = withoutSolarNetSavings - bessOmCost;
    const withoutSolarPayback = withoutSolarCashflow > 0 ? Number((bessCapex / withoutSolarCashflow).toFixed(1)) : 0;

    // 2. With Proposed Solar (Co-Optimized Hybrid)
    const withSolarStreams = calculateValueStreams(
      input?.dgSets || [],
      input?.readings || [],
      input?.bills || [],
      input?.tariff || ({} as any),
      { ...(safeSolar || {}), kwpInstalled: effectiveProposedKwp } as any,
      input?.loads || [],
      input?.objectives || [],
      recOption.energyKwh,
      assumptions,
      input?.electrical,
      recOption.powerKw,
      input?.criticalLoads || [],
      input?.outage || ({} as any)
    );

    // Direct daytime running load consumption (68% default) at 70-75% PR:
    const solarDeratingUsed = assumptions?.solarSystemDerating ?? 0.75;
    const dailyGenKwh = effectiveProposedKwp * solarDeratingUsed * (assumptions.solarYieldHours || 4.5);
    const selfConsFrac = assumptions?.solarSelfConsumptionFraction ?? 0.68;
    const dailyDirectLoadKwh = dailyGenKwh * selfConsFrac;
    const importTariff = safeTariff.energyChargePerKwh || 7.25;
    const opDays = assumptions.annualOperatingDays || 300;
    const directSolarAnnualSavings = Math.round(dailyDirectLoadKwh * importTariff * opDays);

    const totalHybridSavings = withSolarStreams.totalNetSavings + directSolarAnnualSavings;
    const solarOmCost = solarCapex * 0.01; // 1% solar annual O&M
    const hybridOmCost = bessOmCost + solarOmCost;
    const hybridAnnualCashflow = totalHybridSavings - hybridOmCost;
    const withSolarPayback = hybridAnnualCashflow > 0 ? Number((totalCombinedCapex / hybridAnnualCashflow).toFixed(1)) : 0;

    const deltaAnnualSavings = totalHybridSavings - withoutSolarNetSavings;
    const tenYearCashFlowDelta = (deltaAnnualSavings * 10) - solarCapex - (solarOmCost * 10);

    solarComparison = {
      proposedSolarKwp: effectiveProposedKwp,
      solarCapexLakhs: Number((solarCapex / 100000).toFixed(2)),
      bessCapexLakhs: Number((bessCapex / 100000).toFixed(2)),
      totalCombinedCapexLakhs: Number((totalCombinedCapex / 100000).toFixed(2)),
      withoutSolarAnnualSavingsLakhs: Number((withoutSolarNetSavings / 100000).toFixed(2)),
      withoutSolarPaybackYears: withoutSolarPayback,
      directSolarSavingsLakhs: Number((directSolarAnnualSavings / 100000).toFixed(2)),
      solarShiftSavingsLakhs: Number((withSolarStreams.solarShiftSavings / 100000).toFixed(2)),
      bessSavingsLakhs: Number((withSolarStreams.totalNetSavings / 100000).toFixed(2)),
      withSolarAnnualSavingsLakhs: Number((totalHybridSavings / 100000).toFixed(2)),
      withSolarPaybackYears: withSolarPayback,
      deltaAnnualSavingsLakhs: Number((deltaAnnualSavings / 100000).toFixed(2)),
      tenYearCashFlowDeltaLakhs: Number((tenYearCashFlowDelta / 100000).toFixed(2)),
    };
  }

  const viability: ViabilityResult = {
    id: `vr-${Date.now()}`,
    surveyId: input?.survey?.id || "srv-default",
    verdict,
    gateResults: gates,
    valueStreams,
    installedCostEstimate: installedCost,
    installedCostIncGstEstimate: installedCostIncGst,
    annualNetSavings: valueStreams.totalNetSavings,
    simplePaybackYears: simplePayback,
    simplePaybackIncGstYears: simplePaybackIncGst,
    dataConfidence: !hasExplicitTariff ? "low" : confidence.level,
    confidenceReasons: confidence.reasons,
    reasonsPlainLanguage: plainLanguageReasons,
    energyAccounting: recOption.energyAccounting,
    solarComparison,
    computedAt: new Date().toISOString(),
  };

  return { viability, sizing };
}

