// ============================================================
// BESStimate Survey Data Plausibility & Authenticity Audit Engine
// Benchmarks survey inputs against empirical C&I bill-to-load physics
// Derived from "Approx Consumption from Average bill.xlsx"
// ============================================================

import type { SurveyRecord } from "../survey-context";
import { formatKw, formatKwh, formatInrLakhs } from "../formatters";

export interface BenchmarkRow {
  minBillLakhs: number;
  maxBillLakhs: number;
  minMonthlyUnits: number;
  maxMonthlyUnits: number;
  minDailyUnits: number;
  maxDailyUnits: number;
  minAvgLoadKw: number;
  maxAvgLoadKw: number;
  minStableLoadKw: number;
  maxStableLoadKw: number;
  minPeakLoadKw: number;
  maxPeakLoadKw: number;
  minBessKwh: number;
  maxBessKwh: number;
}

/**
 * Empirical Reference Data directly extracted from "Approx Consumption from Average bill.xlsx"
 * Covers 29 standard commercial billing tiers (₹1 Lakh to ₹30 Lakhs / month)
 */
export const BILL_BENCHMARK_TABLE: BenchmarkRow[] = [
  { minBillLakhs: 1, maxBillLakhs: 2, minMonthlyUnits: 12500, maxMonthlyUnits: 25000, minDailyUnits: 417, maxDailyUnits: 833, minAvgLoadKw: 17, maxAvgLoadKw: 35, minStableLoadKw: 9, maxStableLoadKw: 24, minPeakLoadKw: 26, maxPeakLoadKw: 69, minBessKwh: 50, maxBessKwh: 100 },
  { minBillLakhs: 2, maxBillLakhs: 3, minMonthlyUnits: 25000, maxMonthlyUnits: 37500, minDailyUnits: 833, maxDailyUnits: 1250, minAvgLoadKw: 35, maxAvgLoadKw: 52, minStableLoadKw: 17, maxStableLoadKw: 36, minPeakLoadKw: 52, maxPeakLoadKw: 104, minBessKwh: 50, maxBessKwh: 150 },
  { minBillLakhs: 3, maxBillLakhs: 4, minMonthlyUnits: 37500, maxMonthlyUnits: 50000, minDailyUnits: 1250, maxDailyUnits: 1667, minAvgLoadKw: 52, maxAvgLoadKw: 69, minStableLoadKw: 26, maxStableLoadKw: 48, minPeakLoadKw: 78, maxPeakLoadKw: 139, minBessKwh: 100, maxBessKwh: 200 },
  { minBillLakhs: 4, maxBillLakhs: 5, minMonthlyUnits: 50000, maxMonthlyUnits: 62500, minDailyUnits: 1667, maxDailyUnits: 2083, minAvgLoadKw: 69, maxAvgLoadKw: 87, minStableLoadKw: 35, maxStableLoadKw: 61, minPeakLoadKw: 104, maxPeakLoadKw: 174, minBessKwh: 100, maxBessKwh: 250 },
  { minBillLakhs: 5, maxBillLakhs: 6, minMonthlyUnits: 62500, maxMonthlyUnits: 75000, minDailyUnits: 2083, maxDailyUnits: 2500, minAvgLoadKw: 87, maxAvgLoadKw: 104, minStableLoadKw: 43, maxStableLoadKw: 73, minPeakLoadKw: 130, maxPeakLoadKw: 208, minBessKwh: 150, maxBessKwh: 300 },
  { minBillLakhs: 6, maxBillLakhs: 7, minMonthlyUnits: 75000, maxMonthlyUnits: 87500, minDailyUnits: 2500, maxDailyUnits: 2917, minAvgLoadKw: 104, maxAvgLoadKw: 122, minStableLoadKw: 52, maxStableLoadKw: 85, minPeakLoadKw: 156, maxPeakLoadKw: 243, minBessKwh: 150, maxBessKwh: 350 },
  { minBillLakhs: 7, maxBillLakhs: 8, minMonthlyUnits: 87500, maxMonthlyUnits: 100000, minDailyUnits: 2917, maxDailyUnits: 3333, minAvgLoadKw: 122, maxAvgLoadKw: 139, minStableLoadKw: 61, maxStableLoadKw: 97, minPeakLoadKw: 182, maxPeakLoadKw: 278, minBessKwh: 200, maxBessKwh: 400 },
  { minBillLakhs: 8, maxBillLakhs: 9, minMonthlyUnits: 100000, maxMonthlyUnits: 112500, minDailyUnits: 3333, maxDailyUnits: 3750, minAvgLoadKw: 139, maxAvgLoadKw: 156, minStableLoadKw: 69, maxStableLoadKw: 109, minPeakLoadKw: 208, maxPeakLoadKw: 313, minBessKwh: 200, maxBessKwh: 450 },
  { minBillLakhs: 9, maxBillLakhs: 10, minMonthlyUnits: 112500, maxMonthlyUnits: 125000, minDailyUnits: 3750, maxDailyUnits: 4167, minAvgLoadKw: 156, maxAvgLoadKw: 174, minStableLoadKw: 78, maxStableLoadKw: 122, minPeakLoadKw: 234, maxPeakLoadKw: 347, minBessKwh: 250, maxBessKwh: 500 },
  { minBillLakhs: 10, maxBillLakhs: 11, minMonthlyUnits: 125000, maxMonthlyUnits: 137500, minDailyUnits: 4167, maxDailyUnits: 4583, minAvgLoadKw: 174, maxAvgLoadKw: 191, minStableLoadKw: 87, maxStableLoadKw: 134, minPeakLoadKw: 260, maxPeakLoadKw: 382, minBessKwh: 250, maxBessKwh: 550 },
  { minBillLakhs: 11, maxBillLakhs: 12, minMonthlyUnits: 137500, maxMonthlyUnits: 150000, minDailyUnits: 4583, maxDailyUnits: 5000, minAvgLoadKw: 191, maxAvgLoadKw: 208, minStableLoadKw: 95, maxStableLoadKw: 146, minPeakLoadKw: 286, maxPeakLoadKw: 417, minBessKwh: 300, maxBessKwh: 600 },
  { minBillLakhs: 12, maxBillLakhs: 13, minMonthlyUnits: 150000, maxMonthlyUnits: 162500, minDailyUnits: 5000, maxDailyUnits: 5417, minAvgLoadKw: 208, maxAvgLoadKw: 226, minStableLoadKw: 104, maxStableLoadKw: 158, minPeakLoadKw: 313, maxPeakLoadKw: 451, minBessKwh: 300, maxBessKwh: 650 },
  { minBillLakhs: 13, maxBillLakhs: 14, minMonthlyUnits: 162500, maxMonthlyUnits: 175000, minDailyUnits: 5417, maxDailyUnits: 5833, minAvgLoadKw: 226, maxAvgLoadKw: 243, minStableLoadKw: 113, maxStableLoadKw: 170, minPeakLoadKw: 339, maxPeakLoadKw: 486, minBessKwh: 350, maxBessKwh: 700 },
  { minBillLakhs: 14, maxBillLakhs: 15, minMonthlyUnits: 175000, maxMonthlyUnits: 187500, minDailyUnits: 5833, maxDailyUnits: 6250, minAvgLoadKw: 243, maxAvgLoadKw: 260, minStableLoadKw: 122, maxStableLoadKw: 182, minPeakLoadKw: 365, maxPeakLoadKw: 521, minBessKwh: 350, maxBessKwh: 750 },
  { minBillLakhs: 15, maxBillLakhs: 16, minMonthlyUnits: 187500, maxMonthlyUnits: 200000, minDailyUnits: 6250, maxDailyUnits: 6667, minAvgLoadKw: 260, maxAvgLoadKw: 278, minStableLoadKw: 130, maxStableLoadKw: 194, minPeakLoadKw: 391, maxPeakLoadKw: 556, minBessKwh: 400, maxBessKwh: 800 },
  { minBillLakhs: 16, maxBillLakhs: 17, minMonthlyUnits: 200000, maxMonthlyUnits: 212500, minDailyUnits: 6667, maxDailyUnits: 7083, minAvgLoadKw: 278, maxAvgLoadKw: 295, minStableLoadKw: 139, maxStableLoadKw: 207, minPeakLoadKw: 417, maxPeakLoadKw: 590, minBessKwh: 400, maxBessKwh: 850 },
  { minBillLakhs: 17, maxBillLakhs: 18, minMonthlyUnits: 212500, maxMonthlyUnits: 225000, minDailyUnits: 7083, maxDailyUnits: 7500, minAvgLoadKw: 295, maxAvgLoadKw: 313, minStableLoadKw: 148, maxStableLoadKw: 219, minPeakLoadKw: 443, maxPeakLoadKw: 625, minBessKwh: 450, maxBessKwh: 900 },
  { minBillLakhs: 18, maxBillLakhs: 19, minMonthlyUnits: 225000, maxMonthlyUnits: 237500, minDailyUnits: 7500, maxDailyUnits: 7917, minAvgLoadKw: 313, maxAvgLoadKw: 330, minStableLoadKw: 156, maxStableLoadKw: 231, minPeakLoadKw: 469, maxPeakLoadKw: 660, minBessKwh: 450, maxBessKwh: 950 },
  { minBillLakhs: 19, maxBillLakhs: 20, minMonthlyUnits: 237500, maxMonthlyUnits: 250000, minDailyUnits: 7917, maxDailyUnits: 8333, minAvgLoadKw: 330, maxAvgLoadKw: 347, minStableLoadKw: 165, maxStableLoadKw: 243, minPeakLoadKw: 495, maxPeakLoadKw: 694, minBessKwh: 500, maxBessKwh: 1000 },
  { minBillLakhs: 20, maxBillLakhs: 21, minMonthlyUnits: 250000, maxMonthlyUnits: 262500, minDailyUnits: 8333, maxDailyUnits: 8750, minAvgLoadKw: 347, maxAvgLoadKw: 365, minStableLoadKw: 174, maxStableLoadKw: 255, minPeakLoadKw: 521, maxPeakLoadKw: 729, minBessKwh: 500, maxBessKwh: 1050 },
  { minBillLakhs: 21, maxBillLakhs: 22, minMonthlyUnits: 262500, maxMonthlyUnits: 275000, minDailyUnits: 8750, maxDailyUnits: 9167, minAvgLoadKw: 365, maxAvgLoadKw: 382, minStableLoadKw: 182, maxStableLoadKw: 267, minPeakLoadKw: 547, maxPeakLoadKw: 764, minBessKwh: 550, maxBessKwh: 1100 },
  { minBillLakhs: 22, maxBillLakhs: 23, minMonthlyUnits: 275000, maxMonthlyUnits: 287500, minDailyUnits: 9167, maxDailyUnits: 9583, minAvgLoadKw: 382, maxAvgLoadKw: 399, minStableLoadKw: 191, maxStableLoadKw: 279, minPeakLoadKw: 573, maxPeakLoadKw: 799, minBessKwh: 550, maxBessKwh: 1150 },
  { minBillLakhs: 23, maxBillLakhs: 24, minMonthlyUnits: 287500, maxMonthlyUnits: 300000, minDailyUnits: 9583, maxDailyUnits: 10000, minAvgLoadKw: 399, maxAvgLoadKw: 417, minStableLoadKw: 200, maxStableLoadKw: 292, minPeakLoadKw: 599, maxPeakLoadKw: 833, minBessKwh: 600, maxBessKwh: 1200 },
  { minBillLakhs: 24, maxBillLakhs: 25, minMonthlyUnits: 300000, maxMonthlyUnits: 312500, minDailyUnits: 10000, maxDailyUnits: 10417, minAvgLoadKw: 417, maxAvgLoadKw: 434, minStableLoadKw: 208, maxStableLoadKw: 304, minPeakLoadKw: 625, maxPeakLoadKw: 868, minBessKwh: 600, maxBessKwh: 1250 },
  { minBillLakhs: 25, maxBillLakhs: 26, minMonthlyUnits: 312500, maxMonthlyUnits: 325000, minDailyUnits: 10417, maxDailyUnits: 10833, minAvgLoadKw: 434, maxAvgLoadKw: 451, minStableLoadKw: 217, maxStableLoadKw: 316, minPeakLoadKw: 651, maxPeakLoadKw: 903, minBessKwh: 650, maxBessKwh: 1300 },
  { minBillLakhs: 26, maxBillLakhs: 27, minMonthlyUnits: 325000, maxMonthlyUnits: 337500, minDailyUnits: 10833, maxDailyUnits: 11250, minAvgLoadKw: 451, maxAvgLoadKw: 469, minStableLoadKw: 226, maxStableLoadKw: 328, minPeakLoadKw: 677, maxPeakLoadKw: 938, minBessKwh: 650, maxBessKwh: 1350 },
  { minBillLakhs: 27, maxBillLakhs: 28, minMonthlyUnits: 337500, maxMonthlyUnits: 350000, minDailyUnits: 11250, maxDailyUnits: 11667, minAvgLoadKw: 469, maxAvgLoadKw: 486, minStableLoadKw: 234, maxStableLoadKw: 340, minPeakLoadKw: 703, maxPeakLoadKw: 972, minBessKwh: 700, maxBessKwh: 1400 },
  { minBillLakhs: 28, maxBillLakhs: 29, minMonthlyUnits: 350000, maxMonthlyUnits: 362500, minDailyUnits: 11667, maxDailyUnits: 12083, minAvgLoadKw: 486, maxAvgLoadKw: 503, minStableLoadKw: 243, maxStableLoadKw: 352, minPeakLoadKw: 729, maxPeakLoadKw: 1007, minBessKwh: 700, maxBessKwh: 1450 },
  { minBillLakhs: 29, maxBillLakhs: 30, minMonthlyUnits: 362500, maxMonthlyUnits: 375000, minDailyUnits: 12083, maxDailyUnits: 12500, minAvgLoadKw: 503, maxAvgLoadKw: 521, minStableLoadKw: 252, maxStableLoadKw: 365, minPeakLoadKw: 755, maxPeakLoadKw: 1042, minBessKwh: 750, maxBessKwh: 1500 },
];

/**
 * Returns the reference electrical benchmark for any monthly electricity bill amount (in INR Lakhs)
 */
export function getBenchmarkForBill(billLakhs: number): BenchmarkRow {
  const safeLakhs = Math.max(0.1, billLakhs);

  // Exact lookup in table if between 1 and 30 Lakhs
  const found = BILL_BENCHMARK_TABLE.find(
    (row) => safeLakhs >= row.minBillLakhs && safeLakhs < row.maxBillLakhs
  );
  if (found) return found;

  if (safeLakhs < 1.0) {
    // Extrapolate down
    const scale = safeLakhs / 1.5;
    const base = BILL_BENCHMARK_TABLE[0];
    return {
      minBillLakhs: safeLakhs * 0.8,
      maxBillLakhs: safeLakhs * 1.2,
      minMonthlyUnits: Math.round(base.minMonthlyUnits * scale),
      maxMonthlyUnits: Math.round(base.maxMonthlyUnits * scale),
      minDailyUnits: Math.round(base.minDailyUnits * scale),
      maxDailyUnits: Math.round(base.maxDailyUnits * scale),
      minAvgLoadKw: Math.max(5, Math.round(base.minAvgLoadKw * scale)),
      maxAvgLoadKw: Math.max(10, Math.round(base.maxAvgLoadKw * scale)),
      minStableLoadKw: Math.max(2, Math.round(base.minStableLoadKw * scale)),
      maxStableLoadKw: Math.max(5, Math.round(base.maxStableLoadKw * scale)),
      minPeakLoadKw: Math.max(10, Math.round(base.minPeakLoadKw * scale)),
      maxPeakLoadKw: Math.max(20, Math.round(base.maxPeakLoadKw * scale)),
      minBessKwh: Math.max(25, Math.round(base.minBessKwh * scale)),
      maxBessKwh: Math.max(50, Math.round(base.maxBessKwh * scale)),
    };
  }

  // Extrapolate upwards for bills > 30 Lakhs (e.g. large industrial complexes)
  const scale = safeLakhs / 29.5;
  const top = BILL_BENCHMARK_TABLE[BILL_BENCHMARK_TABLE.length - 1];
  return {
    minBillLakhs: safeLakhs * 0.95,
    maxBillLakhs: safeLakhs * 1.05,
    minMonthlyUnits: Math.round(top.minMonthlyUnits * scale),
    maxMonthlyUnits: Math.round(top.maxMonthlyUnits * scale),
    minDailyUnits: Math.round(top.minDailyUnits * scale),
    maxDailyUnits: Math.round(top.maxDailyUnits * scale),
    minAvgLoadKw: Math.round(top.minAvgLoadKw * scale),
    maxAvgLoadKw: Math.round(top.maxAvgLoadKw * scale),
    minStableLoadKw: Math.round(top.minStableLoadKw * scale),
    maxStableLoadKw: Math.round(top.maxStableLoadKw * scale),
    minPeakLoadKw: Math.round(top.minPeakLoadKw * scale),
    maxPeakLoadKw: Math.round(top.maxPeakLoadKw * scale),
    minBessKwh: Math.round((top.minBessKwh * scale) / 50) * 50,
    maxBessKwh: Math.round((top.maxBessKwh * scale) / 50) * 50,
  };
}

export type AuditSeverity = "PASS" | "WARN" | "FAIL";

export interface AuditCheckItem {
  id: string;
  category: "tariff" | "contract_demand" | "critical_load" | "bess_sizing" | "transformer";
  title: string;
  surveyValueDisplay: string;
  expectedBenchmarkDisplay: string;
  status: AuditSeverity;
  score: number; // 0 to 100
  discrepancyPercent?: number;
  message: string;
  recommendation?: string;
}

export interface SurveyAuditResult {
  overallScore: number; // 0 to 100
  plausibilityRating: "HIGH_AUTHENTICITY" | "MODERATE_WARNINGS" | "SUSPECT_DATA";
  ratingLabel: string;
  summary: string;
  billAmountLakhs: number;
  checks: AuditCheckItem[];
  benchmark: BenchmarkRow;
  reviewRecommendation: string;
}

/**
 * Authoritatively audits a survey record against empirical electrical benchmarks.
 * Compares entered bills, contract demand, critical load, and proposed sizing.
 */
export function auditSurveyPlausibility(record: Partial<SurveyRecord>): SurveyAuditResult {
  // 1. Resolve Monthly Electricity Bill (in Lakhs)
  const bills = record.bills || [];
  let avgMonthlyBillInr = 0;
  if (bills.length > 0) {
    const validBills = bills.filter((b) => b?.billAmount && b.billAmount > 0);
    if (validBills.length > 0) {
      avgMonthlyBillInr = validBills.reduce((acc, b) => acc + (b.billAmount || 0), 0) / validBills.length;
    }
  }

  // Fallback to electrical tariff or default reference if bill is missing
  if (avgMonthlyBillInr <= 0) {
    avgMonthlyBillInr = 400000; // 4 Lakhs baseline default for testing/preview
  }

  const billLakhs = avgMonthlyBillInr / 100000;
  const benchmark = getBenchmarkForBill(billLakhs);

  const checks: AuditCheckItem[] = [];

  // -------------------------------------------------------------
  // Check 1: Effective Tariff & Energy Unit Sanity (₹/kWh)
  // -------------------------------------------------------------
  let surveyMonthlyUnits = 0;
  if (bills.length > 0) {
    const validUnits = bills.filter((b) => b?.kwhConsumed && b.kwhConsumed > 0);
    if (validUnits.length > 0) {
      surveyMonthlyUnits = validUnits.reduce((acc, b) => acc + (b.kwhConsumed || 0), 0) / validUnits.length;
    }
  }

  const effectiveTariff = surveyMonthlyUnits > 0 ? avgMonthlyBillInr / surveyMonthlyUnits : (record.tariff?.energyChargePerKwh || 8.0);

  let tariffStatus: AuditSeverity = "PASS";
  let tariffScore = 100;
  let tariffMsg = `Effective tariff of ₹${effectiveTariff.toFixed(2)}/kWh matches standard C&I commercial grid billing (₹7.50–₹10.50/kWh).`;
  let tariffRec = undefined;

  if (effectiveTariff < 5.0) {
    tariffStatus = "FAIL";
    tariffScore = 20;
    tariffMsg = `Effective rate of ₹${effectiveTariff.toFixed(2)}/kWh is physically implausible for commercial HT grid power (subsidized/error). Units consumed (${surveyMonthlyUnits.toLocaleString("en-IN")} kWh) may be over-reported.`;
    tariffRec = "Verify whether units entered are annual instead of monthly, or check meter multiplying factor.";
  } else if (effectiveTariff > 16.0) {
    tariffStatus = "FAIL";
    tariffScore = 30;
    tariffMsg = `Effective rate of ₹${effectiveTariff.toFixed(2)}/kWh is unusually high (expected ₹7.50–₹11.00/kWh). Indicates extreme penalty charges, or under-reported monthly units.`;
    tariffRec = "Inspect utility bill for low power factor penalty, MD overshoot surcharge, or bill amount typo.";
  } else if (effectiveTariff < 6.5 || effectiveTariff > 12.5) {
    tariffStatus = "WARN";
    tariffScore = 70;
    tariffMsg = `Effective rate of ₹${effectiveTariff.toFixed(2)}/kWh slightly deviates from typical C&I state tariff norms (₹7.0–₹11.0/kWh).`;
  }

  checks.push({
    id: "chk-tariff",
    category: "tariff",
    title: "Tariff & Consumption Realism",
    surveyValueDisplay: `₹${effectiveTariff.toFixed(2)}/kWh (${surveyMonthlyUnits > 0 ? surveyMonthlyUnits.toLocaleString("en-IN") + " units" : "Estimated"})`,
    expectedBenchmarkDisplay: `₹7.50–₹10.50/kWh (${benchmark.minMonthlyUnits.toLocaleString("en-IN")}–${benchmark.maxMonthlyUnits.toLocaleString("en-IN")} units)`,
    status: tariffStatus,
    score: tariffScore,
    message: tariffMsg,
    recommendation: tariffRec,
  });

  // -------------------------------------------------------------
  // Check 2: Contract Demand vs. Benchmark Peak Demand
  // -------------------------------------------------------------
  const pf = record.electrical?.powerFactor || 0.90;
  const cdKva = record.electrical?.contractDemandKva || 0;
  const cdKw = cdKva * pf;

  let cdStatus: AuditSeverity = "PASS";
  let cdScore = 100;
  let cdMsg = `Contract Demand of ${cdKva} kVA (${Math.round(cdKw)} kW @ ${pf} PF) is consistent with an ₹${billLakhs.toFixed(1)} Lakh/mo facility (expected peak ${benchmark.minPeakLoadKw}–${benchmark.maxPeakLoadKw} kW).`;
  let cdRec = undefined;

  if (cdKva <= 0) {
    cdStatus = "WARN";
    cdScore = 50;
    cdMsg = "Contract Demand is not recorded (0 kVA). Sizing engine falls back to estimated peak demand.";
    cdRec = `Expected Contract Demand for this bill scale is approximately ${Math.round(benchmark.minPeakLoadKw / pf)}–${Math.round(benchmark.maxPeakLoadKw / pf)} kVA.`;
  } else if (cdKw < benchmark.minPeakLoadKw * 0.40) {
    cdStatus = "FAIL";
    cdScore = 30;
    cdMsg = `Contract Demand (${cdKva} kVA / ${Math.round(cdKw)} kW) is drastically under-sized for an ₹${billLakhs.toFixed(1)} Lakh/mo facility (minimum expected peak is ${benchmark.minPeakLoadKw} kW). The site would suffer constant breaker trips.`;
    cdRec = "Verify sanctioned load / contract demand from the first page of the HT electricity bill.";
  } else if (cdKw > benchmark.maxPeakLoadKw * 3.0) {
    cdStatus = "WARN";
    cdScore = 65;
    cdMsg = `Contract Demand (${cdKva} kVA) is significantly higher than standard peak consumption for an ₹${billLakhs.toFixed(1)} Lakh bill (${benchmark.maxPeakLoadKw} kW peak). Suggests low load factor or large idle sanctioned load.`;
    cdRec = "Verify if client is paying heavy fixed demand charges on unutilized sanction.";
  }

  checks.push({
    id: "chk-contract-demand",
    category: "contract_demand",
    title: "Contract Demand Plausibility",
    surveyValueDisplay: cdKva > 0 ? `${cdKva} kVA (${Math.round(cdKw)} kW)` : "Unconfigured (0 kVA)",
    expectedBenchmarkDisplay: `${Math.round(benchmark.minPeakLoadKw / pf)}–${Math.round(benchmark.maxPeakLoadKw / pf)} kVA (${benchmark.minPeakLoadKw}–${benchmark.maxPeakLoadKw} kW)`,
    status: cdStatus,
    score: cdScore,
    message: cdMsg,
    recommendation: cdRec,
  });

  // -------------------------------------------------------------
  // Check 3: Critical Backup Load vs. Total Campus Scale
  // -------------------------------------------------------------
  const critLoads = record.criticalLoads || [];
  const selectedCritKw = critLoads.filter((c) => c?.selected).reduce((acc, c) => acc + (c?.kw || 0), 0);
  const totalCritKw = (record.backupReq?.totalCriticalKw && record.backupReq.totalCriticalKw > 0)
    ? record.backupReq.totalCriticalKw
    : (selectedCritKw > 0 ? selectedCritKw : (record.backupReq?.totalCriticalKw || 0));

  let critStatus: AuditSeverity = "PASS";
  let critScore = 100;
  let critMsg = `Critical load of ${formatKw(totalCritKw)} falls within the realistic emergency reserve window (${formatKw(benchmark.minStableLoadKw)}–${formatKw(benchmark.maxStableLoadKw)} base load).`;
  let critRec = undefined;

  if (totalCritKw <= 0) {
    critStatus = "WARN";
    critScore = 60;
    critMsg = "No critical loads selected or quantified in survey. Defaulting to estimated stable load.";
    critRec = `Surveyor should identify critical distribution boards (expected ~${formatKw(benchmark.minStableLoadKw)}–${formatKw(benchmark.maxStableLoadKw)}).`;
  } else if (totalCritKw > benchmark.maxPeakLoadKw * 1.25) {
    critStatus = "FAIL";
    critScore = 20;
    critMsg = `Critical load (${formatKw(totalCritKw)}) exceeds the entire campus's maximum expected peak load (${formatKw(benchmark.maxPeakLoadKw)}). Essential circuits cannot exceed total site demand!`;
    critRec = "Audit critical loads: Surveyor likely entered non-critical loads (e.g. main chillers, heavy machinery) as critical.";
  } else if (totalCritKw < benchmark.minAvgLoadKw * 0.08 && billLakhs >= 3) {
    critStatus = "WARN";
    critScore = 75;
    critMsg = `Critical load (${formatKw(totalCritKw)}) is exceptionally low (<8% of average demand) for a facility with an ₹${billLakhs.toFixed(1)} Lakh/mo bill.`;
    critRec = "Confirm whether emergency water pumps, server rooms, and hostel/ward lighting were surveyed.";
  }

  checks.push({
    id: "chk-critical-load",
    category: "critical_load",
    title: "Critical Load Proportionality",
    surveyValueDisplay: totalCritKw > 0 ? `${formatKw(totalCritKw)}` : "None Specified",
    expectedBenchmarkDisplay: `${formatKw(benchmark.minStableLoadKw)}–${formatKw(benchmark.maxStableLoadKw)} (Peak max: ${formatKw(benchmark.maxPeakLoadKw)})`,
    status: critStatus,
    score: critScore,
    message: critMsg,
    recommendation: critRec,
  });

  // -------------------------------------------------------------
  // Check 4: Proposed / Calculated BESS Sizing Envelope
  // -------------------------------------------------------------
  const sizingOptions: any[] = Array.isArray(record.sizing)
    ? record.sizing
    : ((record.sizing as any)?.options || []);
  const recOption = sizingOptions.find((s: any) => s.optionType === "recommended") || sizingOptions[0];
  const bessKw = recOption?.powerKw || Math.round(cdKw || benchmark.minPeakLoadKw);
  const bessKwh = recOption?.energyKwh || Math.round(benchmark.minBessKwh);

  let bessStatus: AuditSeverity = "PASS";
  let bessScore = 100;
  let bessMsg = `Recommended BESS package (${formatKw(bessKw)} / ${formatKwh(bessKwh)}) matches standard modular capacity for an ₹${billLakhs.toFixed(1)} Lakh facility.`;
  let bessRec = undefined;

  if (bessKwh > benchmark.maxBessKwh * 2.5) {
    bessStatus = "WARN";
    bessScore = 60;
    bessMsg = `Proposed BESS capacity (${formatKwh(bessKwh)}) significantly exceeds standard commercial sizing (${benchmark.minBessKwh}–${benchmark.maxBessKwh} kWh) for this bill tier. High CAPEX risk will degrade simple payback.`;
    bessRec = "Verify whether client explicitly requested ultra-long multi-day blackout autonomy.";
  } else if (bessKwh < benchmark.minBessKwh * 0.40 && billLakhs >= 2) {
    bessStatus = "WARN";
    bessScore = 70;
    bessMsg = `Proposed BESS capacity (${formatKwh(bessKwh)}) is under-sized compared to the ₹${billLakhs.toFixed(1)} Lakh bill profile (${benchmark.minBessKwh}–${benchmark.maxBessKwh} kWh), limiting peak shaving and arbitrage returns.`;
  }

  checks.push({
    id: "chk-bess-sizing",
    category: "bess_sizing",
    title: "BESS Capacity Economic Envelope",
    surveyValueDisplay: `${formatKw(bessKw)} / ${formatKwh(bessKwh)}`,
    expectedBenchmarkDisplay: `${benchmark.minBessKwh}–${benchmark.maxBessKwh} kWh (${benchmark.minAvgLoadKw}–${benchmark.maxAvgLoadKw} kW avg)`,
    status: bessStatus,
    score: bessScore,
    message: bessMsg,
    recommendation: bessRec,
  });

  // -------------------------------------------------------------
  // Check 5: Transformer Rating Headroom
  // -------------------------------------------------------------
  const explicitTxKva = record.electrical?.transformerKva || 0;
  const isLT = record.electrical?.connectionType === "LT";
  const inferredTxKva = (!isLT && record.electrical?.contractDemandKva)
    ? Math.round(record.electrical.contractDemandKva * 1.25)
    : 0;
  const transformerKva = explicitTxKva > 0 ? explicitTxKva : inferredTxKva;

  if (transformerKva > 0 && !isLT) {
    let txStatus: AuditSeverity = "PASS";
    let txScore = 100;
    const isExplicit = explicitTxKva > 0;
    let txMsg = isExplicit
      ? `Transformer capacity of ${transformerKva} kVA provides adequate physical headroom for the ₹${billLakhs.toFixed(1)} Lakh bill scale.`
      : `Transformer rating inferred at ~${transformerKva} kVA (1.25× Contract Demand), which provides adequate physical headroom for the ₹${billLakhs.toFixed(1)} Lakh bill scale.`;
    let txRec = undefined;

    if (transformerKva < benchmark.minPeakLoadKw * 0.8) {
      txStatus = "FAIL";
      txScore = 25;
      txMsg = `${isExplicit ? "Surveyed transformer rating" : "Inferred transformer capacity"} (${transformerKva} kVA) is physically incapable of supporting an ₹${billLakhs.toFixed(1)} Lakh bill (expected peak load is ${benchmark.minPeakLoadKw}–${benchmark.maxPeakLoadKw} kW). Overload would cause thermal burnout.`;
      txRec = "Surveyor must check if there is an additional parallel transformer or HT substation transformer not reported.";
    }

    checks.push({
      id: "chk-transformer",
      category: "transformer",
      title: "Transformer Headroom Integrity",
      surveyValueDisplay: isExplicit ? `${transformerKva} kVA` : `~${transformerKva} kVA (Inferred 1.25× CD)`,
      expectedBenchmarkDisplay: `&ge; ${Math.round(benchmark.minPeakLoadKw * 1.1)} kVA`,
      status: txStatus,
      score: txScore,
      message: txMsg,
      recommendation: txRec,
    });
  }

  // Calculate Overall Weighted Score (0 to 100)
  const avgCheckScore = checks.reduce((sum, c) => sum + c.score, 0) / checks.length;
  const failCount = checks.filter((c) => c.status === "FAIL").length;
  const overallScore = Math.max(10, Math.round(failCount > 0 ? Math.min(avgCheckScore, 100 - failCount * 30) : avgCheckScore));

  let plausibilityRating: "HIGH_AUTHENTICITY" | "MODERATE_WARNINGS" | "SUSPECT_DATA" = "HIGH_AUTHENTICITY";
  let ratingLabel = "Authentic & Physically Consistent (Verified)";
  let summary = `Survey parameters strongly align with empirical electrical benchmarks for an ₹${billLakhs.toFixed(1)} Lakh/month facility. Data is certified realistic for commercial BESS feasibility modeling.`;
  let reviewRecommendation = "Approve survey data inputs. Proceed with authoritative proposal generation.";

  const hasFail = checks.some((c) => c.status === "FAIL");
  const warnCount = checks.filter((c) => c.status === "WARN").length;

  if (hasFail || overallScore < 60) {
    plausibilityRating = "SUSPECT_DATA";
    ratingLabel = "Suspect / Implausible Data Detected (Flagged)";
    summary = `Critical physical discrepancies detected between the monthly electricity bill (₹${billLakhs.toFixed(1)}L) and reported electrical loads. Risk of fabricated, guessed, or severely misreported survey inputs.`;
    reviewRecommendation = "Return survey to field engineer for clarification. Require utility bill copy and single-line diagram (SLD).";
  } else if (warnCount >= 2 || overallScore < 80) {
    plausibilityRating = "MODERATE_WARNINGS";
    ratingLabel = "Moderate Warnings (Needs Engineering Review)";
    summary = `Survey inputs generally reflect site scale, but minor variances exist between Contract Demand / Critical Loads and the empirical bill benchmark.`;
    reviewRecommendation = "Review marked warnings. Use v2 Admin scenario overrides to adjust benchmarks before client presentation.";
  }

  return {
    overallScore,
    plausibilityRating,
    ratingLabel,
    summary,
    billAmountLakhs: Number(billLakhs.toFixed(2)),
    checks,
    benchmark,
    reviewRecommendation,
  };
}
