import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeElectricityBills,
  AVERAGE_BILL_PRESETS,
  type MonthlyBillRecord,
} from "../src/lib/shared/bill-analyzer";

test("AIET Lucknow: Bill-First Pre-Sizing Analysis matches Excel Model", () => {
  const aietBills: MonthlyBillRecord[] = [
    {
      month: "2026-03",
      periodDays: 16.4,
      kwhConsumed: 15976,
      kvahConsumed: 16096,
      billAmount: 219106,
      recordedMaxDemandKva: 80,
      billedDemandKva: 150,
    },
    {
      month: "2026-04",
      periodDays: 30,
      kwhConsumed: 27832,
      kvahConsumed: 28048,
      billAmount: 319472,
      recordedMaxDemandKva: 96,
      billedDemandKva: 150,
    },
    {
      month: "2026-05",
      periodDays: 31,
      kwhConsumed: 35016,
      kvahConsumed: 35192,
      billAmount: 423303,
      recordedMaxDemandKva: 112,
      billedDemandKva: 150,
    },
    {
      month: "2026-06",
      periodDays: 30,
      kwhConsumed: 33664,
      kvahConsumed: 33912,
      billAmount: 356314,
      recordedMaxDemandKva: 120,
      billedDemandKva: 150,
    },
    {
      month: "2026-07",
      periodDays: 31,
      kwhConsumed: 29160,
      kvahConsumed: 29416,
      billAmount: 323993,
      recordedMaxDemandKva: 104,
      billedDemandKva: 150,
    },
    {
      month: "2026-08",
      periodDays: 31,
      kwhConsumed: 31888,
      kvahConsumed: 32080,
      billAmount: 329630,
      recordedMaxDemandKva: 104,
      billedDemandKva: 150,
    },
  ];

  const analysis = analyzeElectricityBills({
    bills: aietBills,
    contractDemandKva: 150,
    demandChargeRatePerKva: 430,
  });

  // 1. Consumption & Tariff Metrics
  assert.equal(analysis.billCount, 6);
  assert.equal(analysis.totalKwh, 173536);
  assert.equal(analysis.recordedPeakDemandKva, 120); // June peak

  // Average daily units: ~1,024 kWh/day
  assert.ok(analysis.avgDailyKwh >= 1000 && analysis.avgDailyKwh <= 1050, `Daily units: ${analysis.avgDailyKwh}`);

  // Average continuous running load: ~42.7 kW
  assert.ok(analysis.avgLoadKw >= 41 && analysis.avgLoadKw <= 45, `Average load: ${analysis.avgLoadKw} kW`);

  // Blended tariff rate: ~₹11.36/kWh
  assert.ok(analysis.avgBlendedTariffPerKwh >= 11 && analysis.avgBlendedTariffPerKwh <= 12);

  // 2. Unused Contracted Demand Penalty
  // AIET contracted for 150 kVA, recorded 80-120 kVA -> Average ~47 kVA wasted
  assert.ok(analysis.avgUnusedDemandKva >= 40 && analysis.avgUnusedDemandKva <= 55, `Unused demand: ${analysis.avgUnusedDemandKva}`);
  assert.ok(analysis.monthlyUnusedDemandSpend > 15000, `Monthly wasted spend: ${analysis.monthlyUnusedDemandSpend}`);

  // 3. Indicative Sizing
  // Solar: Sized to daytime consumption (~170-200 kWp)
  assert.ok(analysis.indicativeSizing.solarRecommendedKwp >= 170 && analysis.indicativeSizing.solarRecommendedKwp <= 200);
  assert.ok(analysis.indicativeSizing.solarRoofAreaReqSqFt > 10000);

  // BESS: Sized for peak shaving & backup (~100-200 kWh or higher)
  assert.ok(analysis.indicativeSizing.bessRecommendedKwh >= 100);
  assert.ok(analysis.indicativeSizing.bessPcsKw >= 50);

  // 4. Checklist
  assert.equal(analysis.checklist.length, 5);
  assert.ok(analysis.checklist.some((c) => c.category === "solar" && c.targetMetric.includes("sq.ft")));
  assert.ok(analysis.checklist.some((c) => c.category === "electrical" && c.targetMetric.includes("Transformer")));
  assert.ok(analysis.checklist.some((c) => c.category === "bess" && c.guidance.includes("outdoor")));
});

test("Quick Average Bill Presets match Approx Consumption from Average bill.xlsx", () => {
  const aietPreset = AVERAGE_BILL_PRESETS.find((p) => p.label.includes("AIET"));
  assert.ok(aietPreset != null);
  assert.equal(aietPreset.minBill, 300000);
  assert.equal(aietPreset.maxBill, 400000);
  assert.equal(aietPreset.dailyKwh, 1458);
  assert.equal(aietPreset.avgKw, 61);
  assert.equal(aietPreset.peakKw, 108);
  assert.equal(aietPreset.bessKwh, 150);
  assert.equal(aietPreset.solarKwp, 150);
});
