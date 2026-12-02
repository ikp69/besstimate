import { test } from "node:test";
import assert from "node:assert";
import { auditSurveyPlausibility, getBenchmarkForBill, BILL_BENCHMARK_TABLE } from "../src/lib/engine/survey-audit";
import type { SurveyRecord } from "../src/lib/survey-context";

test("Survey Data Plausibility & Authenticity Audit Suite", async (t) => {
  await t.test("1. Benchmark lookup table contains all 29 rows from Approx Consumption from Average bill.xlsx", () => {
    assert.strictEqual(BILL_BENCHMARK_TABLE.length, 29);
    // Row 1 check
    assert.strictEqual(BILL_BENCHMARK_TABLE[0].minBillLakhs, 1);
    assert.strictEqual(BILL_BENCHMARK_TABLE[0].maxBillLakhs, 2);
    assert.strictEqual(BILL_BENCHMARK_TABLE[0].minMonthlyUnits, 12500);
    assert.strictEqual(BILL_BENCHMARK_TABLE[0].maxMonthlyUnits, 25000);
    assert.strictEqual(BILL_BENCHMARK_TABLE[0].minBessKwh, 50);
    assert.strictEqual(BILL_BENCHMARK_TABLE[0].maxBessKwh, 100);

    // Row 29 check (₹29-30 Lakhs)
    const top = BILL_BENCHMARK_TABLE[28];
    assert.strictEqual(top.minBillLakhs, 29);
    assert.strictEqual(top.maxBillLakhs, 30);
    assert.strictEqual(top.minMonthlyUnits, 362500);
    assert.strictEqual(top.maxMonthlyUnits, 375000);
    assert.strictEqual(top.minBessKwh, 750);
    assert.strictEqual(top.maxBessKwh, 1500);
  });

  await t.test("2. Correctly audits an authentic university survey (₹10 Lakh bill)", () => {
    const validRecord: Partial<SurveyRecord> = {
      survey: { id: "srv-real", institutionName: "Apex University" } as any,
      bills: [
        { id: "b1", surveyId: "srv-real", billMonth: "2026-05", billAmount: 1020000, kwhConsumed: 128000 },
      ],
      electrical: {
        id: "e1",
        surveyId: "srv-real",
        contractDemandKva: 350,
        powerFactor: 0.90,
        transformerKva: 630,
      } as any,
      criticalLoads: [
        { id: "c1", surveyId: "srv-real", customName: "Server Room", kw: 60, selected: true },
        { id: "c2", surveyId: "srv-real", customName: "Emergency Lab", kw: 40, selected: true },
      ],
      backupReq: {
        id: "br1",
        surveyId: "srv-real",
        totalCriticalKw: 100,
        requiredBackupHours: 3.0,
      } as any,
      sizing: [
        { optionType: "recommended", powerKw: 350, energyKwh: 450 } as any,
      ],
    };

    const audit = auditSurveyPlausibility(validRecord);
    console.log(`\n[Authentic Case] Overall Score: ${audit.overallScore}/100 — Rating: ${audit.plausibilityRating}`);
    assert.ok(audit.overallScore >= 85, `Authentic survey score (${audit.overallScore}) should be >= 85`);
    assert.strictEqual(audit.plausibilityRating, "HIGH_AUTHENTICITY");
    assert.ok(!audit.checks.some((c) => c.status === "FAIL"), "No check should FAIL for realistic data");
  });

  await t.test("3. Catches fake / heavily corrupted survey inputs (Bill ₹2L vs 500kW critical load)", () => {
    const fakeRecord: Partial<SurveyRecord> = {
      survey: { id: "srv-fake", institutionName: "Suspect Campus" } as any,
      bills: [
        // Bill is small: ₹1.5 Lakhs, but units logged as only 2,000 kWh => ₹75/kWh tariff!
        { id: "b1", surveyId: "srv-fake", billMonth: "2026-05", billAmount: 150000, kwhConsumed: 2000 },
      ],
      electrical: {
        id: "e1",
        surveyId: "srv-fake",
        contractDemandKva: 800, // Impossibly high for ₹1.5L bill
        powerFactor: 0.90,
        transformerKva: 100, // Impossibly small for 800 kVA
      } as any,
      criticalLoads: [
        { id: "c1", surveyId: "srv-fake", customName: "Fabricated Load", kw: 450, selected: true },
      ],
      backupReq: {
        id: "br1",
        surveyId: "srv-fake",
        totalCriticalKw: 450, // 450 kW critical on ₹1.5L bill is 10x total site peak!
        requiredBackupHours: 4.0,
      } as any,
      sizing: [
        { optionType: "recommended", powerKw: 800, energyKwh: 3000 } as any,
      ],
    };

    const audit = auditSurveyPlausibility(fakeRecord);
    console.log(`[Fake Case] Overall Score: ${audit.overallScore}/100 — Rating: ${audit.plausibilityRating}`);
    assert.ok(audit.overallScore < 50, `Fake survey score (${audit.overallScore}) should be < 50`);
    assert.strictEqual(audit.plausibilityRating, "SUSPECT_DATA");

    const failedChecks = audit.checks.filter((c) => c.status === "FAIL");
    console.log(`  Flagged Failures: ${failedChecks.map((f) => f.title).join(", ")}`);
    assert.ok(failedChecks.length >= 2, "Must flag at least 2 critical physical failures");
  });
});
