// ============================================================
// BESStimate Shared BESS Physics Engine
// Authoritative single source of truth for battery derating factors,
// discharge efficiencies, thermal degradation, and energy autonomy.
// ============================================================

import { DEFAULT_ASSUMPTIONS, type Assumptions } from "../assumptions";

export interface BessDeratingMetrics {
  dodDecimal: number;
  rteDecimal: number;
  dischargeEfficiency: number;
  chargeEfficiency: number;
  eolSoHDecimal: number;
  deratingFactor: number;
  deratingFactorRounded: number;
}

/**
 * Calculates battery derating factor based on Depth-of-Discharge (DoD),
 * single-trip AC discharge efficiency (sqrt(RTE)), and Year-10 End-of-Life (EOL) State of Health (SoH).
 *
 * Formula:
 * Derating Factor = DoD_dec * DischargeEff_dec * EolSoH_dec
 * Default: 0.90 * sqrt(0.92) * 0.80 = 0.90 * 0.959166 * 0.80 = ~0.690599 (~0.6906)
 *
 * Charging efficiency is independently derived:
 * η_charge = explicit override, or RTE / η_discharge (ensures η_ch × η_dis = RTE)
 *
 * @throws {RangeError} If any input value is NaN, Infinity, or outside valid range (1-100%)
 */
export function calculateDeratingFactor(
  assumptions?: Partial<Assumptions> | null
): BessDeratingMetrics {
  const dodPct = assumptions?.dodPercent ?? DEFAULT_ASSUMPTIONS.dodPercent;
  const rtePct = assumptions?.roundTripEfficiency ?? DEFAULT_ASSUMPTIONS.roundTripEfficiency;
  const eolPct = assumptions?.eolSoHPercent ?? DEFAULT_ASSUMPTIONS.eolSoHPercent;

  // CRITICAL FIX C4: Reject invalid values — do not silently convert
  if (!isFinite(dodPct) || dodPct <= 0 || dodPct > 100) {
    throw new RangeError(
      `DoD must be between 1% and 100%. Received: ${dodPct}`
    );
  }
  if (!isFinite(rtePct) || rtePct <= 0 || rtePct > 100) {
    throw new RangeError(
      `Round-trip efficiency must be between 1% and 100%. Received: ${rtePct}`
    );
  }
  if (!isFinite(eolPct) || eolPct <= 0 || eolPct > 100) {
    throw new RangeError(
      `EOL SoH must be between 1% and 100%. Received: ${eolPct}`
    );
  }

  const dodDecimal = dodPct / 100;
  const rteDecimal = rtePct / 100;

  // Handle explicit discharge efficiency override
  let dischargeEfficiency: number;
  if (assumptions?.dischargeEfficiencyPercent != null) {
    const dischargePct = assumptions.dischargeEfficiencyPercent;
    if (!isFinite(dischargePct) || dischargePct <= 0 || dischargePct > 100) {
      throw new RangeError(
        `Discharge efficiency must be between 1% and 100%. Received: ${dischargePct}`
      );
    }
    dischargeEfficiency = dischargePct / 100;
  } else {
    dischargeEfficiency = Math.sqrt(rteDecimal);
  }

  // Charge path efficiency: explicit override, or derived as RTE / η_discharge
  // This ensures η_ch × η_dis = RTE (energy conservation across AC→DC→AC round trip)
  let chargeEfficiency: number;
  if (assumptions?.chargeEfficiencyPercent != null) {
    const chargePct = assumptions.chargeEfficiencyPercent;
    if (!isFinite(chargePct) || chargePct <= 0 || chargePct > 100) {
      throw new RangeError(
        `Charge efficiency must be between 1% and 100%. Received: ${chargePct}`
      );
    }
    chargeEfficiency = chargePct / 100;
  } else {
    chargeEfficiency = rteDecimal / dischargeEfficiency;
  }

  // Validate efficiency relationship when both are specified
  if (
    assumptions?.chargeEfficiencyPercent != null &&
    assumptions?.dischargeEfficiencyPercent != null
  ) {
    const calculatedRte = chargeEfficiency * dischargeEfficiency;
    if (Math.abs(calculatedRte - rteDecimal) > 0.01) {
      throw new RangeError(
        `Efficiency mismatch: charge (${chargeEfficiency.toFixed(4)}) × discharge (${dischargeEfficiency.toFixed(4)}) ` +
        `= ${calculatedRte.toFixed(4)} but RTE is ${rteDecimal.toFixed(4)}`
      );
    }
  }

  const eolSoHDecimal = eolPct / 100;

  const deratingFactor = dodDecimal * dischargeEfficiency * eolSoHDecimal;

  return {
    dodDecimal,
    rteDecimal,
    dischargeEfficiency,
    chargeEfficiency,
    eolSoHDecimal,
    deratingFactor,
    deratingFactorRounded: Number(deratingFactor.toFixed(4)),
  };
}

/**
 * CRITICAL FIX C3: Authoritative unified battery sizing function.
 * 
 * Single source of truth for calculating required nominal BESS capacity.
 * Uses consistent energy boundary model:
 * - Auxiliary power is DC-side (inverter standby, BMS, HVAC on DC bus)
 * - AC load is converted to DC withdrawal via discharge efficiency
 * - Auxiliary is added AFTER AC→DC conversion
 * - Nominal capacity accounts for DoD and EOL SoH degradation
 * 
 * Energy Model:
 * 1. AC load → DC withdrawal: AC_kW / η_discharge
 * 2. Add DC auxiliary: DC_withdrawal + aux_DC
 * 3. Calculate required DC energy: total_DC_kW × duration_hours
 * 4. Size for EOL: DC_energy / (DoD × EOL_SoH)
 * 
 * @param params.criticalLoadAcKw - AC load to support (kW)
 * @param params.durationHours - Required backup duration (hours)
 * @param params.auxiliaryDcKw - DC auxiliary load (BMS, standby, HVAC) in kW
 * @param params.assumptions - Physical assumptions (DoD, efficiency, EOL SoH)
 * @param params.marginPercent - Optional engineering reserve margin (%)
 * @param params.maxCRate - Optional C-rate constraint (default: 0.5C)
 * 
 * @returns Object containing nominal capacity and detailed derivation
 */
export function calculateRequiredNominalCapacityKwh(params: {
  criticalLoadAcKw: number;
  durationHours: number;
  auxiliaryDcKw?: number;
  assumptions?: Partial<Assumptions> | null;
  marginPercent?: number;
  maxCRate?: number;
}): {
  nominalKwh: number;
  derivation: string;
  details: {
    acLoadKw: number;
    dcWithdrawalKw: number;
    auxiliaryDcKw: number;
    totalDcKw: number;
    requiredDcEnergyKwh: number;
    nominalBeforeMarginKwh: number;
    nominalFromEnergyKwh: number;
    nominalFromCRateKwh: number;
    bindingConstraint: 'energy' | 'c-rate';
    marginPercent: number;
    finalNominalKwh: number;
  };
} {
  const {
    criticalLoadAcKw,
    durationHours,
    auxiliaryDcKw,
    assumptions,
    marginPercent = 0,
    maxCRate,
  } = params;

  if (criticalLoadAcKw <= 0 || durationHours <= 0) {
    return {
      nominalKwh: 0,
      derivation: 'No load or duration specified',
      details: {
        acLoadKw: 0,
        dcWithdrawalKw: 0,
        auxiliaryDcKw: 0,
        totalDcKw: 0,
        requiredDcEnergyKwh: 0,
        nominalBeforeMarginKwh: 0,
        nominalFromEnergyKwh: 0,
        nominalFromCRateKwh: 0,
        bindingConstraint: 'energy',
        marginPercent: 0,
        finalNominalKwh: 0,
      },
    };
  }

  const metrics = calculateDeratingFactor(assumptions);
  const { dodDecimal, dischargeEfficiency, eolSoHDecimal } = metrics;

  // CRITICAL: Auxiliary is DC-side — added AFTER AC→DC conversion
  const auxDcKw = auxiliaryDcKw ?? assumptions?.auxiliaryStandbyKw ?? DEFAULT_ASSUMPTIONS.auxiliaryStandbyKw ?? 0.328;

  // Step 1: Convert AC load to DC withdrawal
  const dcWithdrawalKw = criticalLoadAcKw / dischargeEfficiency;

  // Step 2: Add DC auxiliary (standby, BMS, HVAC on DC bus)
  const totalDcKw = dcWithdrawalKw + auxDcKw;

  // Step 3: Calculate required DC energy for target duration
  const requiredDcEnergyKwh = totalDcKw * durationHours;

  // Step 4: Size for EOL capacity (accounting for DoD and degradation)
  const nominalFromEnergyKwh = requiredDcEnergyKwh / (dodDecimal * eolSoHDecimal);

  // Step 5: C-rate constraint (if specified)
  let nominalFromCRateKwh = 0;
  let bindingConstraint: 'energy' | 'c-rate' = 'energy';

  if (maxCRate && maxCRate > 0) {
    nominalFromCRateKwh = totalDcKw / maxCRate;
    bindingConstraint = nominalFromCRateKwh > nominalFromEnergyKwh ? 'c-rate' : 'energy';
  }

  const nominalBeforeMarginKwh = Math.max(nominalFromEnergyKwh, nominalFromCRateKwh);

  // Step 6: Apply engineering reserve margin
  const nominalWithMarginKwh = nominalBeforeMarginKwh * (1 + marginPercent / 100);

  const finalNominalKwh = Math.ceil(nominalWithMarginKwh);

  const derivation = [
    `AC load: ${criticalLoadAcKw.toFixed(2)} kW`,
    `→ DC withdrawal: ${dcWithdrawalKw.toFixed(2)} kW (÷ η_discharge ${dischargeEfficiency.toFixed(4)})`,
    `+ Auxiliary DC: ${auxDcKw.toFixed(3)} kW`,
    `= Total DC draw: ${totalDcKw.toFixed(2)} kW`,
    `× Duration: ${durationHours}h = ${requiredDcEnergyKwh.toFixed(2)} kWh DC energy`,
    `÷ (DoD ${(dodDecimal * 100).toFixed(0)}% × EOL SoH ${(eolSoHDecimal * 100).toFixed(0)}%) = ${nominalFromEnergyKwh.toFixed(2)} kWh nominal (energy)`,
    maxCRate ? `C-rate constraint: ${totalDcKw.toFixed(2)} kW ÷ ${maxCRate}C = ${nominalFromCRateKwh.toFixed(2)} kWh nominal` : '',
    maxCRate ? `Binding: ${bindingConstraint}` : '',
    marginPercent > 0 ? `+ Reserve margin ${marginPercent}%: ${nominalWithMarginKwh.toFixed(2)} kWh` : '',
    `→ Final: ${finalNominalKwh} kWh nominal`,
  ]
    .filter(Boolean)
    .join(' | ');

  return {
    nominalKwh: finalNominalKwh,
    derivation,
    details: {
      acLoadKw: criticalLoadAcKw,
      dcWithdrawalKw,
      auxiliaryDcKw: auxDcKw,
      totalDcKw,
      requiredDcEnergyKwh,
      nominalBeforeMarginKwh,
      nominalFromEnergyKwh,
      nominalFromCRateKwh,
      bindingConstraint,
      marginPercent,
      finalNominalKwh,
    },
  };
}

/**
 * CRITICAL FIX C3: Helper function for consistent DC power calculation.
 * 
 * Converts AC load to total DC draw using the authoritative energy model:
 * - AC load is converted to DC via discharge efficiency
 * - DC auxiliary (BMS, standby, HVAC) is added AFTER conversion
 * 
 * This is the standard pattern used throughout the codebase.
 * Use this instead of manually calculating to ensure consistency.
 * 
 * @param acLoadKw - AC load in kW
 * @param dischargeEfficiency - Single-trip discharge efficiency (decimal, e.g. 0.9592)
 * @param auxiliaryDcKw - DC auxiliary load in kW (default: 0.328 kW)
 * @returns Total DC power draw in kW
 * 
 * @example
 * // For 86 kW AC load with 95.92% discharge efficiency and 0.328 kW auxiliary:
 * const dcDraw = calculateTotalDcDraw(86, 0.9592, 0.328);
 * // Returns: 89.989 kW DC
 */
export function calculateTotalDcDraw(
  acLoadKw: number,
  dischargeEfficiency: number,
  auxiliaryDcKw: number = 0.328
): number {
  if (acLoadKw <= 0) return 0;
  
  // CRITICAL: Always use pattern: (AC / η_discharge) + aux_DC
  // Never: (AC + aux) / η_discharge
  const dcWithdrawalKw = acLoadKw / dischargeEfficiency;
  const totalDcKw = dcWithdrawalKw + auxiliaryDcKw;
  
  return totalDcKw;
}

/**
 * DEPRECATED: Legacy function kept for backward compatibility.
 * Use calculateRequiredNominalCapacityKwh() with explicit parameters instead.
 * 
 * @deprecated This function uses inconsistent auxiliary treatment. Use the new signature.
 */
export function calculateRequiredNominalCapacityKwh_LEGACY(params: {
  loadKw: number;
  durationHours: number;
  assumptions?: Partial<Assumptions> | null;
  marginPercent?: number;
}): number {
  const { loadKw, durationHours, assumptions, marginPercent = 0 } = params;
  if (loadKw <= 0 || durationHours <= 0) return 0;

  const result = calculateRequiredNominalCapacityKwh({
    criticalLoadAcKw: loadKw,
    durationHours,
    assumptions,
    marginPercent,
  });

  return result.nominalKwh;
}

// ============================================================
// Authoritative Lith-On Modular Product Template Sizing Engine
// ============================================================

export interface LithOnModularTemplateSizing {
  unitMultiplier: number; // y: integer multiple of 125 kW (1, 2, 3...)
  powerKw: number; // x: PCS power rating = 125 * y (kW)
  baseTwoHourEnergyKwh: number; // 2-hour base battery pack = 2x + 11y (kWh)
  energyKwh: number; // Duration-scaled energy = (durationHours / 2.0) * (2x + 11y)
  durationHours: number;
}

/**
 * Authoritative Lith-On Modular Product Template Sizing Engine
 *
 * Rules:
 * 1. Base PCS rating is 125 kW, suitable for contract demand <= 125 kW.
 * 2. If contract demand exceeds 125 kW, PCS scales in integer multiples:
 *    y = max(1, ceil(contractDemandKw / 125))
 *    x (PCS kW) = y * 125 kW
 * 3. Battery pack capacity for 2 hours baseline is strictly:
 *    Energy_2h = 2x + 11y = 2(125y) + 11y = 261y kWh
 * 4. As duration increases beyond 2 hours, energy scales proportionally:
 *    Energy(h) = round((h / 2.0) * (2x + 11y))
 *
 * @param contractDemandOrLoadKw - Facility contract demand or sanctioned load in kW
 * @param durationHours - Target backup or application duration in hours (default 2.0h)
 * @param baseTemplateKw - Inverter/PCS modular block rating (default 125 kW)
 * @param baseTemplateKwh - Battery modular block rating for 2h (default 261 kWh)
 */
export function calculateLithOnModularSizing(
  contractDemandOrLoadKw: number,
  durationHours: number = 2.0,
  baseTemplateKw: number = 125,
  baseTemplateKwh: number = 261
): LithOnModularTemplateSizing {
  const safeLoadKw = Math.max(0, contractDemandOrLoadKw || 0);
  const unitMultiplier = Math.max(1, Math.ceil(safeLoadKw / baseTemplateKw)); // y
  const powerKw = unitMultiplier * baseTemplateKw; // x = 125y
  const baseTwoHourEnergyKwh = (2 * powerKw) + (11 * unitMultiplier); // 2x + 11y = 261y
  const safeDuration = Math.max(0.5, durationHours || 2.0);
  const energyKwh = Math.round((safeDuration / 2.0) * baseTwoHourEnergyKwh);

  return {
    unitMultiplier,
    powerKw,
    baseTwoHourEnergyKwh,
    energyKwh,
    durationHours: safeDuration,
  };
}
