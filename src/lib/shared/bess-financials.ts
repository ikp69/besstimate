// ============================================================
// BESStimate Shared BESS Financial Engine
// Authoritative single source of truth for BESS CAPEX, GST breakdowns,
// O&M schedules, cash flows, simple payback, and hybrid solar returns.
// ============================================================

import { DEFAULT_ASSUMPTIONS, DEFAULT_DIESEL_COST_PER_LITRE, type Assumptions } from "../assumptions";

export const DEFAULT_BATTERY_COST_PER_KWH = 8851;  // Updated to match 125kW/261kWh template @ ₹38.50L
export const DEFAULT_PCS_COST_PER_KW = 12320;     // Updated to match 125kW/261kWh template @ ₹38.50L
export const DEFAULT_FIXED_EMS_COST = 1350000;    // ₹13,50,000 pre-GST fixed cost for whole setup
// CRITICAL FIX C5: Remove hardcoded GST defaults - use single source from assumptions.ts
// export const DEFAULT_BATTERY_GST_PERCENT = 18;
// export const DEFAULT_PCS_GST_PERCENT = 18;
export const DEFAULT_SOLAR_GST_PERCENT = 12;
export const DEFAULT_OM_PERCENT = 0; // 0% annual O&M baseline for solid-state BESS (from DEFAULT_ASSUMPTIONS)
export const DEFAULT_SOLAR_OM_PERCENT = 0.5;
export { DEFAULT_DIESEL_COST_PER_LITRE };

export interface BessCapexBreakdown {
  storageCapexEx: number;
  pcsCapexEx: number;
  emsCapexEx: number;
  totalCapexEx: number;
  storageGst: number;
  pcsGst: number;
  emsGst: number;
  totalGst: number;
  totalCapexIncGst: number;
  blendedGstRate: number;
  totalCapexExLakhs: number;
  totalCapexIncGstLakhs: number;
  systemCostPerKw: number;
  systemCostPerKwh: number;
}

export interface BessFinancialReturns {
  annualGrossSavings: number;
  omRatePercent: number;
  annualOmCost: number;
  netAnnualCashflow: number;
  simplePaybackYears: string;
  simplePaybackYearsIncGst: string;
  tenYearProfit: number;

  // Hybrid Solar + BESS metrics
  hasSolar: boolean;
  solarCapexEx: number;
  solarGst: number;
  solarCapexIncGst: number;
  hybridTotalCapexEx: number;
  hybridTotalCapexIncGst: number;
  hybridGrossSavings: number;
  hybridOmCost: number;
  hybridNetCashflow: number;
  hybridPaybackYears: string;
  hybridPaybackYearsIncGst: string;
  hybridTenYearProfit: number;
}

/**
 * Authoritative CAPEX calculator:
 * Accurately decouples Storage CAPEX and PCS CAPEX, and incorporates the fixed EMS cost:
 * - 18% GST for Battery Pack & Racks (from assumptions.batteryGstRatePercent)
 * - 5% GST for Bi-directional PCS Inverter (from assumptions.pcsGstRatePercent)
 * - 18% GST for Energy Management System (automation & control hardware/software)
 * 
 * CRITICAL FIX C5: Uses single source from assumptions.ts for GST rates
 */
export function calculateBessCapex(params: {
  powerKw: number;
  energyKwh: number;
  assumptions?: Partial<Assumptions> | null;
  capexPerKwhOverride?: number | null;
  capexPerKwOverride?: number | null;
  fixedEmsOverride?: number | null;
}): BessCapexBreakdown {
  const { powerKw, energyKwh, assumptions, capexPerKwhOverride, capexPerKwOverride, fixedEmsOverride } = params;

  const costPerKwh =
    typeof capexPerKwhOverride === "number" && capexPerKwhOverride > 0
      ? capexPerKwhOverride
      : (assumptions?.installedCostPerKwh ?? DEFAULT_BATTERY_COST_PER_KWH);

  const costPerKw =
    typeof capexPerKwOverride === "number" && capexPerKwOverride >= 0
      ? capexPerKwOverride
      : (assumptions?.installedCostPerKw ?? DEFAULT_PCS_COST_PER_KW);

  const emsCapexEx =
    typeof fixedEmsOverride === "number" && fixedEmsOverride >= 0
      ? fixedEmsOverride
      : (assumptions?.fixedEmsCost ?? DEFAULT_FIXED_EMS_COST);

  // CRITICAL FIX C5: Use single source from assumptions.ts for GST rates
  const batteryGstRate = (
    (assumptions?.batteryGstRatePercent ?? DEFAULT_ASSUMPTIONS.batteryGstRatePercent!) / 100
  );
  const pcsGstRate = (
    (assumptions?.pcsGstRatePercent ?? DEFAULT_ASSUMPTIONS.pcsGstRatePercent!) / 100
  );
  const emsGstRate = 0.18; // 18% statutory GST for EMS IT/automation controllers

  const safeE = Math.max(0, energyKwh || 0);
  const safeP = Math.max(0, powerKw || 0);

  const storageCapexEx = Math.round(safeE * costPerKwh);
  const pcsCapexEx = Math.round(safeP * costPerKw);
  const totalCapexEx = storageCapexEx + pcsCapexEx + emsCapexEx;

  const storageGst = Math.round(storageCapexEx * batteryGstRate);
  const pcsGst = Math.round(pcsCapexEx * pcsGstRate);
  const emsGst = Math.round(emsCapexEx * emsGstRate);
  const totalGst = storageGst + pcsGst + emsGst;
  const totalCapexIncGst = totalCapexEx + totalGst;

  const blendedGstRate = totalCapexEx > 0 ? Number((totalGst / totalCapexEx).toFixed(4)) : batteryGstRate;
  const systemCostPerKw = safeP > 0 ? Math.round(totalCapexEx / safeP) : 0;
  const systemCostPerKwh = safeE > 0 ? Math.round(totalCapexEx / safeE) : 0;

  return {
    storageCapexEx,
    pcsCapexEx,
    emsCapexEx,
    totalCapexEx,
    storageGst,
    pcsGst,
    emsGst,
    totalGst,
    totalCapexIncGst,
    blendedGstRate,
    totalCapexExLakhs: Number((totalCapexEx / 100000).toFixed(2)),
    totalCapexIncGstLakhs: Number((totalCapexIncGst / 100000).toFixed(2)),
    systemCostPerKw,
    systemCostPerKwh,
  };
}

/**
 * Authoritative financial returns and payback calculator:
 * Applies O&M deductions, computes net annual cash flow, simple paybacks,
 * and seamlessly handles hybrid Solar + BESS economics.
 */
export function calculateBessFinancialReturns(params: {
  capex: BessCapexBreakdown;
  annualGrossSavings: number;
  assumptions?: Partial<Assumptions> | null;
  solarComparison?: {
    proposedSolarKwp?: number;
    solarCapexLakhs?: number;
    totalCombinedCapexLakhs?: number;
    bessCapexLakhs?: number;
    withSolarAnnualSavingsLakhs?: number;
    withSolarPaybackYears?: number | string;
  } | null;
}): BessFinancialReturns {
  const { capex, annualGrossSavings, assumptions, solarComparison } = params;

  const omPercent = assumptions?.omPercent ?? DEFAULT_OM_PERCENT;
  const omRate = omPercent / 100;
  const annualOmCost = Math.round(capex.totalCapexEx * omRate);
  const netAnnualCashflow = Math.max(0, annualGrossSavings - annualOmCost);

  const simplePaybackYears =
    netAnnualCashflow > 0 && capex.totalCapexEx > 0
      ? (capex.totalCapexEx / netAnnualCashflow).toFixed(1)
      : "N/A";

  const simplePaybackYearsIncGst =
    netAnnualCashflow > 0 && capex.totalCapexIncGst > 0
      ? (capex.totalCapexIncGst / netAnnualCashflow).toFixed(1)
      : "N/A";

  const tenYearProfit = Math.max(0, netAnnualCashflow * 10 - capex.totalCapexEx);

  // Hybrid Solar + BESS calculations
  const hasSolar = Boolean(
    solarComparison && typeof solarComparison.proposedSolarKwp === "number" && solarComparison.proposedSolarKwp > 0
  );

  const solarCapexEx = solarComparison?.solarCapexLakhs
    ? Math.round(solarComparison.solarCapexLakhs * 100000)
    : 0;
  const solarGst = Math.round(solarCapexEx * (DEFAULT_SOLAR_GST_PERCENT / 100));
  const solarCapexIncGst = solarCapexEx + solarGst;

  const hybridTotalCapexEx = solarComparison?.totalCombinedCapexLakhs
    ? Math.round(solarComparison.totalCombinedCapexLakhs * 100000)
    : capex.totalCapexEx;

  const hybridTotalCapexIncGst = capex.totalCapexIncGst + solarCapexIncGst;

  const hybridGrossSavings = solarComparison?.withSolarAnnualSavingsLakhs
    ? Math.round(solarComparison.withSolarAnnualSavingsLakhs * 100000)
    : annualGrossSavings;

  const hybridOmCost = solarComparison
    ? Math.round(
        (solarComparison.bessCapexLakhs || 0) * 100000 * omRate +
        (solarComparison.solarCapexLakhs || 0) * 100000 * (DEFAULT_SOLAR_OM_PERCENT / 100)
      )
    : annualOmCost;

  const hybridNetCashflow = Math.max(0, hybridGrossSavings - hybridOmCost);

  const hybridPaybackYears = solarComparison?.withSolarPaybackYears != null
    ? solarComparison.withSolarPaybackYears.toString()
    : simplePaybackYears;

  const hybridPaybackYearsIncGst =
    hybridNetCashflow > 0
      ? (hybridTotalCapexIncGst / hybridNetCashflow).toFixed(1)
      : "N/A";

  const hybridTenYearProfit = Math.max(0, hybridNetCashflow * 10 - hybridTotalCapexEx);

  return {
    annualGrossSavings,
    omRatePercent: omPercent,
    annualOmCost,
    netAnnualCashflow,
    simplePaybackYears,
    simplePaybackYearsIncGst,
    tenYearProfit,
    hasSolar,
    solarCapexEx,
    solarGst,
    solarCapexIncGst,
    hybridTotalCapexEx,
    hybridTotalCapexIncGst,
    hybridGrossSavings,
    hybridOmCost,
    hybridNetCashflow,
    hybridPaybackYears,
    hybridPaybackYearsIncGst,
    hybridTenYearProfit,
  };
}

/**
 * Convenience wrapper returning both CAPEX breakdown and financial returns.
 */
export function calculateFullBessEconomics(params: {
  powerKw: number;
  energyKwh: number;
  annualGrossSavings: number;
  assumptions?: Partial<Assumptions> | null;
  capexPerKwhOverride?: number | null;
  capexPerKwOverride?: number | null;
  solarComparison?: {
    proposedSolarKwp?: number;
    solarCapexLakhs?: number;
    totalCombinedCapexLakhs?: number;
    bessCapexLakhs?: number;
    withSolarAnnualSavingsLakhs?: number;
    withSolarPaybackYears?: number | string;
  } | null;
}): {
  capex: BessCapexBreakdown;
  returns: BessFinancialReturns;
} {
  const capex = calculateBessCapex({
    powerKw: params.powerKw,
    energyKwh: params.energyKwh,
    assumptions: params.assumptions,
    capexPerKwhOverride: params.capexPerKwhOverride,
    capexPerKwOverride: params.capexPerKwOverride,
  });

  const returns = calculateBessFinancialReturns({
    capex,
    annualGrossSavings: params.annualGrossSavings,
    assumptions: params.assumptions,
    solarComparison: params.solarComparison,
  });

  return { capex, returns };
}
