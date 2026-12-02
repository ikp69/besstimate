// ============================================================
// BESStimate Shared Bill-First Analysis & Pre-Sizing Engine
// Implements authoritative desk analysis from monthly utility bills
// derived from AIET_Electricity_Analysis.xlsx and Approx Consumption from Average bill.xlsx.
//
// Calculates:
//   - Average Daily Consumption (kWh/day)
//   - Average Facility Load (kW)
//   - Recorded Peak vs Contract Billed Demand (kVA)
//   - Unused Demand Penalty Waste (₹/month)
//   - Daytime vs Night Baseline Load Estimates (kW)
//   - Indicative Solar PV Capacity Envelope (kWp)
//   - Indicative BESS Energy & Power Sizing Envelope (kWh & kW)
//   - Targeted On-Site Field Survey Validation Checklist
// ============================================================

import { calculateLithOnModularSizing } from "./bess-physics";

export interface MonthlyBillRecord {
  month: string; // e.g. "2026-04" or "Apr-2026"
  periodDays?: number; // default 30
  kwhConsumed: number;
  kvahConsumed?: number;
  billAmount: number;
  recordedMaxDemandKva?: number;
  billedDemandKva?: number;
  sanctionedLoadKw?: number;
  nightUnitsKvah?: number; // 23:00 - 05:00
  dayUnitsKvah?: number; // 11:00 - 17:00
}

export interface BillDeskAnalysisInput {
  bills: MonthlyBillRecord[];
  contractDemandKva?: number;
  sanctionedLoadKw?: number | null;
  demandChargeRatePerKva?: number; // default ₹430/kVA/month
  targetPowerFactor?: number; // default 0.8
  solarSpecificYieldKwhPerKwpDay?: number; // default 4.25 kWh/kWp/day
  targetBackupHours?: number; // default 2.0 hours
}

export interface IndicativeSizingEnvelope {
  solarMinKwp: number;
  solarRecommendedKwp: number;
  solarMaxKwp: number;
  solarEstDailyGenKwh: number;
  solarEstAnnualGenKwh: number;
  solarRoofAreaReqSqFt: number;

  bessMinKwh: number;
  bessRecommendedKwh: number;
  bessMaxKwh: number;
  bessPcsKw: number;
  bessDeliveredBackupHours: number;

  estAnnualSolarSavings: number;
  estAnnualDemandSavings: number;
  estAnnualTotalSavings: number;
}

export interface SiteSurveyChecklistItem {
  category: "solar" | "electrical" | "bess" | "critical_loads" | "dg_backup";
  title: string;
  targetMetric: string;
  guidance: string;
}

export interface BillDeskAnalysisResult {
  // Aggregate Historical Statistics
  billCount: number;
  totalKwh: number;
  totalBillSpend: number;
  avgMonthlyKwh: number;
  avgMonthlySpend: number;
  avgBlendedTariffPerKwh: number;

  // Daily & Load Profile Metrics
  avgDailyKwh: number;
  avgLoadKw: number;
  estDaytimeLoadKw: number;
  estNightBaseLoadKw: number;

  // Peak & Demand Analysis
  recordedPeakDemandKva: number;
  contractDemandKva: number;
  avgBilledDemandKva: number;
  avgUnusedDemandKva: number;
  monthlyUnusedDemandSpend: number;
  annualUnusedDemandWaste: number;

  // Pre-Sizing Recommendations
  indicativeSizing: IndicativeSizingEnvelope;

  // Targeted Site Survey Checklist
  checklist: SiteSurveyChecklistItem[];
}

export const DEFAULT_DEMAND_CHARGE_RATE = 430; // ₹430/kVA/month (UPPCL / standard industrial HT)
export const DEFAULT_SOLAR_YIELD_DAY = 4.25; // 4.25 kWh/kWp/day in India
export const DEFAULT_SOLAR_ROOF_SQFT_PER_KWP = 90; // ~90 sq.ft per kWp

/**
 * Authoritative Bill-First Analysis Engine.
 * Extracts physical energy consumption, continuous running load,
 * peak demand spikes, and pre-sizes Solar + BESS directly from bills.
 */
export function analyzeElectricityBills(input: BillDeskAnalysisInput): BillDeskAnalysisResult {
  const bills = input.bills || [];
  const demandRate = input.demandChargeRatePerKva || DEFAULT_DEMAND_CHARGE_RATE;
  const solarYieldDay = input.solarSpecificYieldKwhPerKwpDay || DEFAULT_SOLAR_YIELD_DAY;
  const targetBackupHours = input.targetBackupHours || 2.0;

  if (bills.length === 0) {
    // Clean zero-default fallback
    return {
      billCount: 0,
      totalKwh: 0,
      totalBillSpend: 0,
      avgMonthlyKwh: 0,
      avgMonthlySpend: 0,
      avgBlendedTariffPerKwh: 0,
      avgDailyKwh: 0,
      avgLoadKw: 0,
      estDaytimeLoadKw: 0,
      estNightBaseLoadKw: 0,
      recordedPeakDemandKva: 0,
      contractDemandKva: input.contractDemandKva || 150,
      avgBilledDemandKva: 0,
      avgUnusedDemandKva: 0,
      monthlyUnusedDemandSpend: 0,
      annualUnusedDemandWaste: 0,
      indicativeSizing: {
        solarMinKwp: 0,
        solarRecommendedKwp: 0,
        solarMaxKwp: 0,
        solarEstDailyGenKwh: 0,
        solarEstAnnualGenKwh: 0,
        solarRoofAreaReqSqFt: 0,
        bessMinKwh: 0,
        bessRecommendedKwh: 0,
        bessMaxKwh: 0,
        bessPcsKw: 0,
        bessDeliveredBackupHours: targetBackupHours,
        estAnnualSolarSavings: 0,
        estAnnualDemandSavings: 0,
        estAnnualTotalSavings: 0,
      },
      checklist: [],
    };
  }

  // 1. Basic Summations
  let totalKwh = 0;
  let totalSpend = 0;
  let totalDays = 0;
  let maxRecordedPeakKva = 0;
  let totalBilledDemand = 0;
  let totalUnusedDemand = 0;

  for (const b of bills) {
    const days = b.periodDays && b.periodDays > 0 ? b.periodDays : 30;
    const kwh = Math.max(0, b.kwhConsumed || 0);
    const spend = Math.max(0, b.billAmount || 0);
    const peak = Math.max(0, b.recordedMaxDemandKva || 0);
    const billed = Math.max(0, b.billedDemandKva || input.contractDemandKva || peak);

    totalKwh += kwh;
    totalSpend += spend;
    totalDays += days;
    if (peak > maxRecordedPeakKva) maxRecordedPeakKva = peak;
    totalBilledDemand += billed;

    const unused = Math.max(0, billed - peak);
    totalUnusedDemand += unused;
  }

  const billCount = bills.length;
  const avgMonthlyKwh = Math.round(totalKwh / billCount);
  const avgMonthlySpend = Math.round(totalSpend / billCount);
  const avgBlendedTariffPerKwh = totalKwh > 0 ? Number((totalSpend / totalKwh).toFixed(2)) : 0;

  // 2. Daily Consumption & Load Profile
  const avgDailyKwh = totalDays > 0 ? Math.round(totalKwh / totalDays) : Math.round(avgMonthlyKwh / 30);
  const avgLoadKw = Number((avgDailyKwh / 24).toFixed(1));

  // Daytime load (typically 1.4x to 1.6x of 24h average in commercial institutions)
  const estDaytimeLoadKw = Math.round(avgLoadKw * 1.5);
  // Night baseline load (0.50x of average enforces 24h energy conservation: 1.50 * 12 + 0.50 * 12 = 24.0)
  const estNightBaseLoadKw = Math.round(avgLoadKw * 0.50);

  // 3. Peak Demand & Contract Wastage
  const contractDemandKva = input.contractDemandKva || Math.round(totalBilledDemand / billCount) || 150;
  const avgBilledDemandKva = Math.round(totalBilledDemand / billCount);
  const avgUnusedDemandKva = Number((totalUnusedDemand / billCount).toFixed(1));
  const monthlyUnusedDemandSpend = Math.round(avgUnusedDemandKva * demandRate);
  const annualUnusedDemandWaste = monthlyUnusedDemandSpend * 12;

  // 4. Pre-Sizing Sizing Envelopes Directly from Bill
  // Solar: Target 65-75% of daily consumption generated during daytime
  const targetDaytimeKwh = avgDailyKwh * 0.72;
  const rawSolarKwp = targetDaytimeKwh / solarYieldDay;
  const solarRecommendedKwp = Math.round(rawSolarKwp / 10) * 10; // Round to nearest 10 kWp
  const solarMinKwp = Math.max(10, Math.round(solarRecommendedKwp * 0.5));
  const solarMaxKwp = Math.round(solarRecommendedKwp * 1.25);

  const solarEstDailyGenKwh = Math.round(solarRecommendedKwp * solarYieldDay);
  const solarEstAnnualGenKwh = Math.round(solarEstDailyGenKwh * 365);
  const solarRoofAreaReqSqFt = solarRecommendedKwp * DEFAULT_SOLAR_ROOF_SQFT_PER_KWP;

  // BESS: Authoritative Lith-On Modular Product Template Architecture
  // Base PCS rating: 125 kW (x = 125y), where y = max(1, ceil(contractLoadKw / 125))
  // Baseline 2h Battery pack: 2x + 11y = 261y kWh
  // Duration scaling: (duration / 2.0) * (2x + 11y)
  const pf = input.targetPowerFactor || 0.8;
  const contractDemandKw = input.sanctionedLoadKw && input.sanctionedLoadKw > 0
    ? input.sanctionedLoadKw
    : (contractDemandKva > 0 ? Math.round(contractDemandKva * pf) : 125);
  const designLoadKw = Math.max(contractDemandKw, estDaytimeLoadKw);

  const modularBess = calculateLithOnModularSizing(designLoadKw, targetBackupHours);
  const bessPcsKw = modularBess.powerKw;
  const bessRecommendedKwh = modularBess.energyKwh;
  const bessMinKwh = modularBess.baseTwoHourEnergyKwh;
  const bessMaxKwh = Math.round(modularBess.baseTwoHourEnergyKwh * 2); // 4h extension

  // Peak shaving: shave difference between recorded peak and average load (or 75% contract floor)
  const peakShavingKva = Math.max(0, maxRecordedPeakKva - Math.max(estDaytimeLoadKw, contractDemandKva * 0.65));

  // Financial Pre-Estimation
  const estAnnualSolarSavings = Math.round(solarEstAnnualGenKwh * avgBlendedTariffPerKwh * 0.95);
  const estAnnualDemandSavings = Math.round(peakShavingKva * demandRate * 12);
  const estAnnualTotalSavings = estAnnualSolarSavings + estAnnualDemandSavings;

  const indicativeSizing: IndicativeSizingEnvelope = {
    solarMinKwp,
    solarRecommendedKwp,
    solarMaxKwp,
    solarEstDailyGenKwh,
    solarEstAnnualGenKwh,
    solarRoofAreaReqSqFt,
    bessMinKwh,
    bessRecommendedKwh,
    bessMaxKwh,
    bessPcsKw,
    bessDeliveredBackupHours: targetBackupHours,
    estAnnualSolarSavings,
    estAnnualDemandSavings,
    estAnnualTotalSavings,
  };

  // 5. Targeted Site Survey Checklist (Auto-Generated based on Bill Findings)
  const criticalLoadKw = Math.max(20, Math.round(avgLoadKw * 0.5));
  const checklist: SiteSurveyChecklistItem[] = [
    {
      category: "solar",
      title: "Rooftop Solar Area & Structural Integrity",
      targetMetric: `~${solarRoofAreaReqSqFt.toLocaleString("en-IN")} sq.ft for ${solarRecommendedKwp} kWp`,
      guidance: `Verify RCC roof or tin shed space can accommodate ~${solarRecommendedKwp} kWp solar array. Check for parapet or tree shading.`,
    },
    {
      category: "electrical",
      title: "Main Transformer & Substation Breaker",
      targetMetric: `Transformer ≥ ${Math.round(contractDemandKva * 1.25)} kVA | Spare Feeder ≥ ${bessPcsKw} kW`,
      guidance: `Inspect main LT distribution panel for a spare circuit breaker rated at least ${Math.round(
        (bessPcsKw * 1000) / (415 * Math.sqrt(3) * 0.9)
      )}A for BESS interconnection.`,
    },
    {
      category: "bess",
      title: "BESS Container Outdoor Footprint & Cable Route",
      targetMetric: `~15 × 8 ft footprint within 30m of Substation`,
      guidance: `Check level ground area with forklift/crane access for outdoor IP55 battery container and shortest cable route to the main busbar.`,
    },
    {
      category: "critical_loads",
      title: "Critical Essential Circuit Segregation",
      targetMetric: `Identify ~${criticalLoadKw} kW critical circuits (Server, Admin, Labs)`,
      guidance: `Survey essential loads panel rather than counting individual non-critical appliances. Ensure essential circuits can be isolated during grid failure.`,
    },
    {
      category: "dg_backup",
      title: "DG Generator Rating & Fuel Consumption Log",
      targetMetric: `Audit existing DG sets & average daily run hours`,
      guidance: `Verify generator kVA ratings, auto-changeover switch (AMF), and diesel fuel log to validate displacement economics.`,
    },
  ];

  return {
    billCount,
    totalKwh,
    totalBillSpend: totalSpend,
    avgMonthlyKwh,
    avgMonthlySpend,
    avgBlendedTariffPerKwh,
    avgDailyKwh,
    avgLoadKw,
    estDaytimeLoadKw,
    estNightBaseLoadKw,
    recordedPeakDemandKva: maxRecordedPeakKva,
    contractDemandKva,
    avgBilledDemandKva,
    avgUnusedDemandKva,
    monthlyUnusedDemandSpend,
    annualUnusedDemandWaste,
    indicativeSizing,
    checklist,
  };
}

/**
 * Pre-calibrated lookup table for quick estimate when only average monthly bill range is known.
 * Matches Approx Consumption from Average bill.xlsx.
 */
export const AVERAGE_BILL_PRESETS = [
  { label: "₹1–2 Lakh / month", minBill: 100000, maxBill: 200000, avgKwh: 18750, dailyKwh: 625, avgKw: 26, peakKw: 48, bessKwh: 75, solarKwp: 45 },
  { label: "₹2–3 Lakh / month", minBill: 200000, maxBill: 300000, avgKwh: 31250, dailyKwh: 1042, avgKw: 43, peakKw: 78, bessKwh: 100, solarKwp: 100 },
  { label: "₹3–4 Lakh / month (AIET)", minBill: 300000, maxBill: 400000, avgKwh: 43750, dailyKwh: 1458, avgKw: 61, peakKw: 108, bessKwh: 150, solarKwp: 150 },
  { label: "₹4–5 Lakh / month", minBill: 400000, maxBill: 500000, avgKwh: 56250, dailyKwh: 1875, avgKw: 78, peakKw: 139, bessKwh: 200, solarKwp: 200 },
  { label: "₹5–6 Lakh / month", minBill: 500000, maxBill: 600000, avgKwh: 68750, dailyKwh: 2292, avgKw: 95, peakKw: 169, bessKwh: 250, solarKwp: 250 },
  { label: "₹6–8 Lakh / month", minBill: 600000, maxBill: 800000, avgKwh: 87500, dailyKwh: 2917, avgKw: 122, peakKw: 217, bessKwh: 300, solarKwp: 300 },
  { label: "₹8–10 Lakh / month", minBill: 800000, maxBill: 1000000, avgKwh: 112500, dailyKwh: 3750, avgKw: 156, peakKw: 278, bessKwh: 400, solarKwp: 400 },
  { label: "₹10–15 Lakh / month", minBill: 1000000, maxBill: 1500000, avgKwh: 156250, dailyKwh: 5208, avgKw: 217, peakKw: 386, bessKwh: 550, solarKwp: 550 },
  { label: "₹15–20 Lakh / month", minBill: 1500000, maxBill: 2000000, avgKwh: 218750, dailyKwh: 7292, avgKw: 304, peakKw: 541, bessKwh: 750, solarKwp: 750 },
];
