// ============================================================
// Lith-On BESS Outcome-Based Packages & 15-Year DCF Engine
// ============================================================

import type {
  CalculationInput,
  CustomerPreferences,
  RecommendationPackage,
  PackageTier,
} from "../types";
import { DEFAULT_ASSUMPTIONS, DEFAULT_DIESEL_COST_PER_LITRE, type Assumptions } from "../assumptions";
import { calculateValueStreams, validatePhysicalAssumptions } from "./index";
import { calculateDeratingFactor, calculateBessCapex, resolveCriticalLoadKw, resolveDgFleetMetrics } from "../shared";

export interface CashFlowYear {
  year: number;
  grossSavings: number;
  omCost: number;
  depreciation: number;
  taxShield: number;
  netCashFlow: number;
  cumulativeCashFlow: number;
  discountedCashFlow: number;
}

export interface DcfFinancialResult {
  capexExGst: number;
  capexIncGst: number;
  year1Savings: number;
  simplePaybackYears: number;
  dcfPaybackYears: number;
  irrPercent?: number;  // CRITICAL FIX M2: Optional - undefined when IRR doesn't exist
  tenYearNpv: number;
  fifteenYearCashFlow: number;
  cashFlows: CashFlowYear[];
}

/**
 * 15-Year DCF Engine with Indian 40% WDV Accelerated Depreciation Tax Shield
 * Modeled after India Corporate Tax Section 32 (40% WDV for commercial BESS)
 */
export function calculate15YearDcf(
  capexExGst: number,
  capexIncGst: number,
  year1NetSavings: number,
  assumptions: Assumptions = DEFAULT_ASSUMPTIONS
): DcfFinancialResult {
  const years = 15;
  const corporateTaxRate = (assumptions.corporateTaxRatePercent ?? 25.17) / 100;
  const wdvRate = (assumptions.wdvDepreciationPercent ?? 40.0) / 100;
  const annualDegradation = (assumptions.degradationPercent ?? 2.5) / 100;
  const tariffEscalation = (assumptions.tariffEscalationPercent ?? 3.5) / 100;
  const omEscalation = 0.04; // 4% annual O&M inflation
  const discountRate = (assumptions.discountRatePercent ?? 10.0) / 100;
  const baseOm = capexExGst * ((assumptions.omPercent ?? 0) / 100);

  const cashFlows: CashFlowYear[] = [];
  let currentWdv = capexExGst;
  
  // CRITICAL FIX C2: Separate undiscounted and discounted cumulative cash flow
  let cumulativeUndiscounted = -capexExGst;
  let cumulativeDiscounted = -capexExGst;
  let simplePayback = 15;
  let dcfPayback = 15;
  let simplePaybackAchieved = false;
  let dcfPaybackAchieved = false;

  for (let t = 1; t <= years; t++) {
    // Degradation degrades generation/storage yield; tariff escalation increases unit value
    const savingsMultiplier = Math.pow(1 - annualDegradation, t - 1) * Math.pow(1 + tariffEscalation, t - 1);
    const grossSavings = Math.round(year1NetSavings * savingsMultiplier);
    const omCost = Math.round(baseOm * Math.pow(1 + omEscalation, t - 1));

    // WDV 40% depreciation schedule
    const depreciation = Math.round(currentWdv * wdvRate);
    currentWdv = Math.max(0, currentWdv - depreciation);

    // Tax shield on depreciation: Depreciation * 25.17%
    const taxShield = Math.round(depreciation * corporateTaxRate);

    // Net operating cash flow for Year t:
    // Avoided energy expenses increase taxable operating profit (EBITDA), so operational savings are taxed at (1 - corporateTaxRate).
    // Depreciation tax shield (Depreciation * corporateTaxRate) provides tax relief.
    const netCashFlow = Math.round((grossSavings - omCost) * (1 - corporateTaxRate) + taxShield);
    const discountedCashFlow = Math.round(netCashFlow / Math.pow(1 + discountRate, t));
    
    // Update both cumulative trackers
    cumulativeUndiscounted += netCashFlow;
    cumulativeDiscounted += discountedCashFlow;

    // Simple payback from undiscounted cumulative cash flow
    if (!simplePaybackAchieved && cumulativeUndiscounted >= 0) {
      const prevCum = cumulativeUndiscounted - netCashFlow;
      const fraction = Math.abs(prevCum) / (netCashFlow || 1);
      simplePayback = Number(((t - 1) + fraction).toFixed(1));
      simplePaybackAchieved = true;
    }

    // CRITICAL FIX C2: DCF payback from DISCOUNTED cumulative cash flow
    if (!dcfPaybackAchieved && cumulativeDiscounted >= 0) {
      const prevCum = cumulativeDiscounted - discountedCashFlow;
      const fraction = Math.abs(prevCum) / (discountedCashFlow || 1);
      dcfPayback = Number(((t - 1) + fraction).toFixed(1));
      dcfPaybackAchieved = true;
    }

    cashFlows.push({
      year: t,
      grossSavings,
      omCost,
      depreciation,
      taxShield,
      netCashFlow,
      cumulativeCashFlow: cumulativeUndiscounted,  // Undiscounted cumulative for reporting
      discountedCashFlow,
    });
  }

  // If payback never achieved within 15 years, return 0 to indicate this
  if (!simplePaybackAchieved) simplePayback = 0;
  if (!dcfPaybackAchieved) dcfPayback = 0;

  // 10-Year Net Present Value (NPV)
  let npv10 = -capexExGst;
  for (let t = 0; t < Math.min(10, cashFlows.length); t++) {
    npv10 += cashFlows[t].discountedCashFlow;
  }

  // Iterative Bisection IRR Solver (50 iterations)
  const irrPercent = solveIrr(capexExGst, cashFlows.map((c) => c.netCashFlow));

  // CRITICAL FIX M2: Simple payback - allow negative cash flow
  // Do NOT floor to zero - negative cash flow means project never pays back
  const annualCashflowSimple = year1NetSavings - baseOm;  // Can be negative
  const simplePaybackBasic = annualCashflowSimple > 0
    ? Number((capexExGst / annualCashflowSimple).toFixed(1))
    : 0;  // Return 0 to indicate "never pays back"

  return {
    capexExGst,
    capexIncGst,
    year1Savings: year1NetSavings,
    simplePaybackYears: simplePaybackAchieved ? simplePayback : simplePaybackBasic,
    dcfPaybackYears: dcfPaybackAchieved ? dcfPayback : 0,  // Return 0 or null if never achieved
    irrPercent,
    tenYearNpv: Math.round(npv10),
    fifteenYearCashFlow: cumulativeUndiscounted,
    cashFlows,
  };
}

/**
 * Robust numerical bisection solver for Internal Rate of Return (IRR)
 * 
 * CRITICAL FIX M2: Proper edge case handling
 * Returns undefined for cases where IRR doesn't exist or is outside reasonable bounds
 */
function solveIrr(capex: number, annualCashFlows: number[]): number | undefined {
  // Edge case: No investment or no cash flows
  if (capex <= 0 || annualCashFlows.length === 0) return undefined;
  
  // Edge case: All cash flows are negative or zero - no positive return possible
  if (annualCashFlows.every((c) => c <= 0)) return undefined;

  const npvAt = (rate: number): number => {
    let sum = -capex;
    for (let i = 0; i < annualCashFlows.length; i++) {
      sum += annualCashFlows[i] / Math.pow(1 + rate, i + 1);
    }
    return sum;
  };

  // CRITICAL FIX M2: Check edge cases before bisection
  const npvAtNeg50 = npvAt(-0.5);  // NPV at -50% discount rate
  const npvAt100 = npvAt(1.0);     // NPV at 100% discount rate
  
  // Edge case: Even at -50% rate, NPV is negative - no positive IRR exists
  if (npvAtNeg50 < 0) {
    return undefined;  // Project never achieves positive NPV
  }
  
  // Edge case: Even at 100% rate, NPV is still positive - IRR > 100%
  if (npvAt100 > 0) {
    return undefined;  // IRR exceeds 100% (extremely high return, likely data error)
  }

  // Normal case: IRR exists between -50% and 100%
  let low = -0.5;
  let high = 1.0;
  let mid = 0.1;

  for (let iter = 0; iter < 50; iter++) {
    mid = (low + high) / 2;
    const val = npvAt(mid);
    if (Math.abs(val) < 100) break; // Reached ₹100 precision
    if (val > 0) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return Number((mid * 100).toFixed(1));
}

/**
 * Standard Hardware Matcher for C&I Liquid-Cooled Cabinets
 * Uses industry standard 215 kWh / 100 kW or 261 kWh / 125 kW building blocks
 */
function matchHardware(powerKw: number, energyKwh: number) {
  const unitKwh = 215; // standard 215 kWh liquid-cooled C&I cabinet
  const cabinetsCount = Math.max(1, Math.ceil(energyKwh / unitKwh));
  const totalBatteryKwh = cabinetsCount * unitKwh;

  let inverterModel = "All-in-One Integrated Bidirectional PCS";
  if (powerKw <= 100) {
    inverterModel = "100 kW / 110 kVA Hybrid C&I PCS";
  } else if (powerKw <= 250) {
    inverterModel = "250 kW / 275 kVA High-Efficiency Bidirectional Inverter";
  } else if (powerKw <= 500) {
    inverterModel = "500 kW Central Outdoor Inverter Unit";
  } else {
    inverterModel = `${Math.ceil(powerKw / 250) * 250} kW Modular Central Inverter Bank`;
  }

  return {
    cabinetModel: `Lith-On C&I Liquid-Cooled Cabinet (${unitKwh} kWh LFP 314Ah)`,
    cabinetCount: cabinetsCount,
    unitEnergyKwh: unitKwh,
    totalBatteryKwh,
    inverterModel,
    inverterKw: powerKw,
  };
}

/**
 * Outcome-Based Packages Generator for BESStimate
 * Evaluates facility data and customer preferences to generate 3 differentiated packages:
 * 1. Package A: Essential (Reliability / Critical Load Focus)
 * 2. Package B: Optimised (Maximum Economic ROI & Balanced Dispatch)
 * 3. Package C: Energy Independence (High Solar Utilization & Microgrid Resilience)
 */
export function calculateOutcomePackages(
  input: CalculationInput,
  preferences?: CustomerPreferences
): RecommendationPackage[] {
  const assumptions: Assumptions = { ...DEFAULT_ASSUMPTIONS, ...(input?.assumptions || {}) };
  validatePhysicalAssumptions(assumptions);

  const electrical = input?.electrical;
  const criticalLoads = input?.criticalLoads || [];
  const backupReq = input?.backupReq || ({} as any);
  const solar = input?.solar || ({} as any);
  const dgSets = input?.dgSets || [];
  const readings = input?.readings || [];
  const bills = input?.bills || [];
  const tariff = input?.tariff || ({} as any);

  // Electrical baseline
  const sitePf = electrical?.powerFactor || 0.85;
  const contractDemandKva = electrical?.contractDemandKva || 400;
  const contractDemandKw = Math.round(contractDemandKva * sitePf);

  // Measured peak load
  const measuredKvas = readings.filter((r) => r.kva != null).map((r) => r.kva!);
  const billKvas = bills.filter((b) => b.maxDemandKva != null).map((b) => b.maxDemandKva!);
  const peakKva = Math.max(...measuredKvas, ...billKvas, contractDemandKva);
  const peakKw = Math.round(peakKva * sitePf);

  // Critical load resolved via shared resolver
  const selectedCriticalKw = resolveCriticalLoadKw(input, contractDemandKw * 0.35);

  // Solar surplus
  const solarKwp = solar?.kwpInstalled || 0;
  const solarYield = assumptions.solarYieldHours || 4.5;
  const solarDerate = assumptions.solarSystemDerating || 0.75;
  const solarSurplusFrac = assumptions.exportFraction || 0.32;
  const dailySolarSurplusKwh = solarKwp * solarYield * solarDerate * solarSurplusFrac;

  // DG fuel metrics aggregated across all active generator sets
  const dgFleet = resolveDgFleetMetrics(
    dgSets,
    sitePf,
    assumptions.dgDieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE,
    2.0,
    assumptions.specificFuelConsumption || 0.25
  );
  const dieselCostPerLitre = dgFleet.effectiveDieselPricePerLitre;
  const dgLitresPerHr = dgFleet.totalLitresPerHour;

  // Efficiency parameters from shared physics module
  const {
    dodDecimal,
    eolSoHDecimal,
    rteDecimal,
    dischargeEfficiency: dischargeEff,
    deratingFactor,
  } = calculateDeratingFactor(assumptions);

  // Customer preferences overrides
  const userBackupHours = preferences?.backupDurationHours ?? (backupReq.requiredBackupHours || 3.0);
  const userTargetGridReduction = (preferences?.targetGridReductionPct ?? 50) / 100;

  // ============================================================
  // PACKAGE A: ESSENTIAL (Reliability & Critical Outage Backup)
  // ============================================================
  const essBackupHours = Math.max(1.0, userBackupHours);
  const essPcsKw = Math.ceil(Math.max(selectedCriticalKw * 1.15, 30) / 10) * 10;
  const essUsableKwh = selectedCriticalKw * essBackupHours;
  const essNominalKwh = Math.ceil((essUsableKwh / deratingFactor) / 10) * 10;
  const essCRate = Number((essPcsKw / essNominalKwh).toFixed(2));

  const { totalCapexEx: essCapexExGst, totalCapexIncGst: essCapexIncGst } = calculateBessCapex({
    powerKw: essPcsKw,
    energyKwh: essNominalKwh,
    assumptions,
  });

  // Essential value streams: Focuses on DG fuel displacement during blackouts across all generators
  const essDgHoursDisplaced = Math.min(essBackupHours, dgFleet.weightedAvgRunHours || 2.0);
  const essDisplacementRatio = dgFleet.totalDailyEnergyKwh > 0
    ? Math.min(1.0, essUsableKwh / dgFleet.totalDailyEnergyKwh)
    : (dgFleet.totalKw > 0 ? Math.min(1.0, essPcsKw / dgFleet.totalKw) : 1.0);
  const essDailyDieselSavedL = dgFleet.count > 0 ? dgFleet.totalDailyLitres * essDisplacementRatio : 0;
  const essAnnualDieselSavings = Math.round(essDailyDieselSavedL * dieselCostPerLitre * (assumptions.annualOperatingDays || 300));
  // Off-peak grid recharge cost to restore backup
  const essGridTariff = tariff.energyChargePerKwh || 7.5;
  const essDailyRechargeCost = (essUsableKwh / rteDecimal) * essGridTariff;
  const essAnnualRechargeCost = Math.round(essDailyRechargeCost * (assumptions.annualOperatingDays || 300));
  const essNetSavings = Math.max(0, essAnnualDieselSavings - essAnnualRechargeCost);

  const essDcf = calculate15YearDcf(essCapexExGst, essCapexIncGst, essNetSavings, assumptions);

  const packageEssential: RecommendationPackage = {
    id: "pkg-essential",
    tier: "essential",
    optionType: "minimum",
    title: "Essential Package",
    subtitle: "Protect Essential & Critical Operations",
    badge: "Lowest CAPEX • High Reliability",
    targetAudience: "Hospitals, Schools, IT & Labs where outage protection is vital but capital budget is constrained.",
    powerKw: essPcsKw,
    energyKwh: essNominalKwh,
    durationHours: Number((essUsableKwh / essPcsKw).toFixed(1)),
    cRate: essCRate,
    criticalLoadKw: Math.round(selectedCriticalKw),
    criticalAutonomyHours: essBackupHours,
    gridReductionPct: 10,
    solarShiftKwhPerDay: 0,
    dgDisplacedLitresPerDay: Math.round(essDailyDieselSavedL),
    peakDemandShavedKw: 0,
    capexLakhs: Number((essCapexExGst / 100000).toFixed(2)),
    capexIncGstLakhs: Number((essCapexIncGst / 100000).toFixed(2)),
    annualSavingsLakhs: Number((essNetSavings / 100000).toFixed(2)),
    simplePaybackYears: essDcf.simplePaybackYears,
    dcfPaybackYears: essDcf.dcfPaybackYears,
    irrPercent: essDcf.irrPercent,
    tenYearNpvLakhs: Number((essDcf.tenYearNpv / 100000).toFixed(2)),
    fifteenYearCashFlowLakhs: Number((essDcf.fifteenYearCashFlow / 100000).toFixed(2)),
    keyBenefits: [
      `Guarantees ${essBackupHours} hours of uninterrupted backup for ${Math.round(selectedCriticalKw)} kW critical circuits at Year-10 EOL.`,
      `Saves ~${Math.round(essDailyDieselSavedL * 300).toLocaleString('en-IN')} litres of diesel fuel annually with zero noise and exhaust emissions.`,
      `Lowest initial capital commitment (${Number((essCapexIncGst / 100000).toFixed(2))} Lakhs inc. GST).`,
      "Zero cycling degradation risk: battery sits safely in reserve for genuine utility failures.",
    ],
    limitations: [
      "Does not shave facility peak demand charges on monthly utility bills.",
      "Non-critical building loads (chillers, general ACs, non-essential lighting) are excluded during blackouts.",
    ],
    recommendedWhen: "When reliable emergency power continuity and budget control are your top priorities.",
    hardwareMatch: matchHardware(essPcsKw, essNominalKwh),
  };

  // ============================================================
  // PACKAGE B: OPTIMISED (Maximum Financial ROI & Hybrid Dispatch)
  // ============================================================
  const optShaveKw = Math.min(
    Math.max(peakKw - contractDemandKw, peakKw * 0.20),
    contractDemandKw * 0.40
  );
  const optPcsKw = Math.ceil(Math.max(selectedCriticalKw, optShaveKw, 50) / 10) * 10;
  const optShaveEnergyKwh = optShaveKw * (assumptions.peakDurationHours || 2.0);
  const optSolarShiftKwh = dailySolarSurplusKwh > 0 ? Math.min(dailySolarSurplusKwh, optShaveEnergyKwh * 1.2) : 0;
  // Shared sequential dispatch with active reserve
  const optUsableKwh = Math.max(selectedCriticalKw * Math.max(2.0, userBackupHours * 0.8), optShaveEnergyKwh + optSolarShiftKwh);
  const optNominalKwh = Math.ceil((optUsableKwh / deratingFactor) / 10) * 10;
  const optCRate = Number((optPcsKw / optNominalKwh).toFixed(2));

  const { totalCapexEx: optCapexExGst, totalCapexIncGst: optCapexIncGst } = calculateBessCapex({
    powerKw: optPcsKw,
    energyKwh: optNominalKwh,
    assumptions,
  });

  // Value streams calculation using existing engine logic
  const optStreams = calculateValueStreams(
    dgSets,
    readings,
    bills,
    tariff,
    solar,
    input?.loads || [],
    input?.objectives || [],
    optNominalKwh,
    assumptions,
    electrical,
    optPcsKw,
    criticalLoads,
    input?.outage
  );

  // CRITICAL FIX C1: Remove artificial savings floor
  // Report actual economics - if Optimised saves less than Essential, customer should see that
  const optNetSavings = optStreams.totalNetSavings;
  const optDcf = calculate15YearDcf(optCapexExGst, optCapexIncGst, optNetSavings, assumptions);

  const packageOptimised: RecommendationPackage = {
    id: "pkg-optimised",
    tier: "optimised",
    optionType: "recommended",
    title: "Optimised Package",
    subtitle: "Balanced Investment & Maximum Savings Stack",
    badge: "Highest ROI • Fastest Payback",
    targetAudience: "Industrial plants, commercial complexes, and campuses looking to cut electricity bills and demand penalties.",
    powerKw: optPcsKw,
    energyKwh: optNominalKwh,
    durationHours: Number((optUsableKwh / optPcsKw).toFixed(1)),
    cRate: optCRate,
    criticalLoadKw: Math.round(selectedCriticalKw),
    criticalAutonomyHours: Number((optUsableKwh / (selectedCriticalKw || 1)).toFixed(1)),
    gridReductionPct: Math.round(Math.min(45, userTargetGridReduction * 100)),
    solarShiftKwhPerDay: Math.round(optSolarShiftKwh),
    dgDisplacedLitresPerDay: Math.round(Math.min(dgFleet.totalDailyLitres || essDailyDieselSavedL, essDailyDieselSavedL * 1.25)),
    peakDemandShavedKw: Math.round(optShaveKw),
    capexLakhs: Number((optCapexExGst / 100000).toFixed(2)),
    capexIncGstLakhs: Number((optCapexIncGst / 100000).toFixed(2)),
    annualSavingsLakhs: Number((optNetSavings / 100000).toFixed(2)),
    simplePaybackYears: optDcf.simplePaybackYears,
    dcfPaybackYears: optDcf.dcfPaybackYears,
    irrPercent: optDcf.irrPercent,
    tenYearNpvLakhs: Number((optDcf.tenYearNpv / 100000).toFixed(2)),
    fifteenYearCashFlowLakhs: Number((optDcf.fifteenYearCashFlow / 100000).toFixed(2)),
    keyBenefits: [
      `Shaves up to ${Math.round(optShaveKw)} kW from costly 15-minute contract demand peaks on utility bills.`,
      `Captures ${Math.round(optSolarShiftKwh)} kWh/day of daytime surplus solar energy for evening peak discharge.`,
      `Rapid breakeven in ${optDcf.dcfPaybackYears} years with 40% WDV accelerated tax depreciation shield.`,
      `Dynamic EMS reserve guarantees ${userBackupHours}h critical load backup if grid drops during peak shaving.`,
    ],
    limitations: [
      "Requires daily battery cycling (approx 1 full cycle per day) to generate financial returns.",
      "Cannot run 100% of campus HVAC and heavy motors continuously through multi-hour outages.",
    ],
    recommendedWhen: "When maximum financial return, lower utility bills, and smart payback are your primary goals.",
    hardwareMatch: matchHardware(optPcsKw, optNominalKwh),
  };

  // ============================================================
  // PACKAGE C: ENERGY INDEPENDENCE (High Autonomy & Microgrid Resilience)
  // ============================================================
  // CRITICAL FIX #2: Support complete 24-hour grid independence when requested
  const indPcsKw = Math.ceil(Math.max(peakKw * 0.70, contractDemandKw, selectedCriticalKw * 1.5) / 10) * 10;
  
  // If user explicitly requests complete grid independence (≥20hr backup), provide 24hr critical load autonomy
  // Otherwise, provide enhanced backup at 1.5× user request (6-8hr typical)
  const isCompleteIndependence = userBackupHours >= 20;
  const indBackupHours = isCompleteIndependence 
    ? 24.0  // Full day autonomy for critical loads
    : Math.max(6.0, userBackupHours * 1.5);
  
  // Dedicated concurrent sizing: Full solar surplus shift + dedicated blackout reserve
  const indBackupReserveKwh = selectedCriticalKw * indBackupHours;
  const indSolarShiftKwh = dailySolarSurplusKwh > 0 ? dailySolarSurplusKwh : (selectedCriticalKw * 3.0);
  const indUsableKwh = indBackupReserveKwh + indSolarShiftKwh;
  const indNominalKwh = Math.ceil((indUsableKwh / deratingFactor) / 25) * 25;
  const indCRate = Number((indPcsKw / indNominalKwh).toFixed(2));

  const { totalCapexEx: indCapexExGst, totalCapexIncGst: indCapexIncGst } = calculateBessCapex({
    powerKw: indPcsKw,
    energyKwh: indNominalKwh,
    assumptions,
  });

  // Value streams for Energy Independence: Maximum solar self-consumption, near-total DG displacement, peak shaving
  const indDailyDieselSavedL = dgFleet.count > 0
    ? dgFleet.totalDailyLitres
    : dgLitresPerHr * Math.min(indBackupHours, 4.0);
  const indAnnualDieselSavings = Math.round(indDailyDieselSavedL * dieselCostPerLitre * (assumptions.annualOperatingDays || 300));
  const indDemandSavings = Math.round(optShaveKw * 1.25 * (tariff.demandChargePerKvaMonth || 350) * 12);
  const indSolarSavings = Math.round(indSolarShiftKwh * (tariff.energyChargePerKwh || 8.2) * (assumptions.annualOperatingDays || 300));
  
  // CRITICAL FIX C1: Remove artificial savings floor
  // Calculate actual savings from value streams - let customer see true economics
  const indNetSavings = indAnnualDieselSavings + indDemandSavings + indSolarSavings;

  const indDcf = calculate15YearDcf(indCapexExGst, indCapexIncGst, indNetSavings, assumptions);

  const packageIndependence: RecommendationPackage = {
    id: "pkg-independence",
    tier: "independence",
    optionType: "extended",
    title: "Energy Independence",
    subtitle: "High Solar Utilization & Microgrid Autonomy",
    badge: "Maximum Resilience • Near Zero Grid",
    targetAudience: "Campuses, research centers, and institutions pursuing ESG leadership, net-zero carbon, and true microgrid resilience.",
    powerKw: indPcsKw,
    energyKwh: indNominalKwh,
    durationHours: Number((indUsableKwh / indPcsKw).toFixed(1)),
    cRate: indCRate,
    criticalLoadKw: Math.round(selectedCriticalKw * 1.5),
    criticalAutonomyHours: indBackupHours,
    gridReductionPct: Math.round(Math.max(65, userTargetGridReduction * 100)),
    solarShiftKwhPerDay: Math.round(indSolarShiftKwh),
    dgDisplacedLitresPerDay: Math.round(indDailyDieselSavedL),
    peakDemandShavedKw: Math.round(optShaveKw * 1.25),
    capexLakhs: Number((indCapexExGst / 100000).toFixed(2)),
    capexIncGstLakhs: Number((indCapexIncGst / 100000).toFixed(2)),
    annualSavingsLakhs: Number((indNetSavings / 100000).toFixed(2)),
    simplePaybackYears: indDcf.simplePaybackYears,
    dcfPaybackYears: indDcf.dcfPaybackYears,
    irrPercent: indDcf.irrPercent,
    tenYearNpvLakhs: Number((indDcf.tenYearNpv / 100000).toFixed(2)),
    fifteenYearCashFlowLakhs: Number((indDcf.fifteenYearCashFlow / 100000).toFixed(2)),
    keyBenefits: [
      `Cuts facility grid energy imports by ${Math.round(Math.max(65, userTargetGridReduction * 100))}% with 100% solar surplus absorption.`,
      `Provides ${indBackupHours} hours of ${isCompleteIndependence ? 'complete grid independence for critical loads' : 'deep microgrid autonomy covering critical circuits and essential lighting/fans'}.`,
      `Eliminates routine diesel generator run-time, saving ~${Math.round(dgLitresPerHr * 4 * 300).toLocaleString('en-IN')} litres of fuel annually.`,
      `Supports grid-forming islanded operation, protecting entire building wings during extended regional blackouts.`,
    ],
    limitations: [
      `Higher initial investment (${Number((indCapexIncGst / 100000).toFixed(2))} Lakhs inc. GST).`,
      "Requires adequate physical footprint and structural capacity for multiple containerized cabinets.",
    ],
    recommendedWhen: "When maximum self-sufficiency, sustainability, and long-duration power autonomy are paramount.",
    hardwareMatch: matchHardware(indPcsKw, indNominalKwh),
  };

  return [packageEssential, packageOptimised, packageIndependence];
}
