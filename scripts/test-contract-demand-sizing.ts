import { test } from "node:test";
import assert from "node:assert";
import { calculateSizingOptions, calculateViabilityAndSizing } from "../src/lib/engine";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
import type { ElectricalInfra, CriticalLoadItem, BackupRequirement } from "../src/lib/types";

test("Contract Demand Sizing & Financials Validation", async (t) => {
  const mockElectrical: ElectricalInfra = {
    id: "ei-test",
    surveyId: "srv-test",
    connectionType: "HT" as any,
    contractDemandKva: 500,
    powerFactor: 0.90, // Active CD = 450 kW
    transformerKva: 630,
  };

  const criticalLoads: CriticalLoadItem[] = [
    { id: "cl-1", surveyId: "srv-test", customName: "Critical Server Room", kw: 150, selected: true },
  ];

  const backupReq: BackupRequirement = {
    id: "br-test",
    surveyId: "srv-test",
    requiredBackupHours: 2.0,
    totalCriticalKw: 150,
    totalCriticalKwh: 300,
  };

  await t.test("1. Sizing adheres to user rules: Min >= CD, Rec = CD + 2h + 20%, Ext = CD + 4h + 20%", () => {
    const sizing = calculateSizingOptions(
      [],
      criticalLoads,
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-test", kwpInstalled: 0, netMetering: false, existingBattery: false },
      { ...DEFAULT_ASSUMPTIONS, sizingStrategy: 'contract_demand' },
      mockElectrical
    );

    const minOpt = sizing.find((s) => s.optionType === "minimum")!;
    const recOpt = sizing.find((s) => s.optionType === "recommended")!;
    const extOpt = sizing.find((s) => s.optionType === "extended")!;

    assert.ok(minOpt && recOpt && extOpt, "All 3 options must be present");

    const cdKw = 500 * 0.90; // 450 kW
    const deratingFactor = 0.90 * Math.sqrt(0.92) * 0.80; // ≈ 0.690599

    // Rule 1: Minimum BESS size is at least the contract demand
    assert.strictEqual(minOpt.powerKw, cdKw, `Min power (${minOpt.powerKw} kW) must equal CD (450 kW)`);
    const expectedMinKwh = Math.ceil((cdKw * 1.0) / deratingFactor); // 450 / 0.690599 ≈ 652 kWh
    assert.strictEqual(minOpt.energyKwh, expectedMinKwh, `Min energy (${minOpt.energyKwh} kWh) must deliver 1h CD`);

    // Rule 2: Recommended is contract demand + 2hrs + 20% extension
    assert.strictEqual(recOpt.powerKw, cdKw, `Rec power (${recOpt.powerKw} kW) must be at least CD (450 kW)`);
    const expectedRecKwh = Math.ceil((cdKw * 2.0 * 1.20) / deratingFactor); // 1080 / 0.690599 ≈ 1564 kWh
    assert.strictEqual(recOpt.energyKwh, expectedRecKwh, `Rec energy (${recOpt.energyKwh} kWh) must equal CD + 2h + 20%`);

    // Rule 3: Extended is contract demand + 4hrs + 20% extension
    const expectedExtKw = Math.ceil(recOpt.powerKw * 1.20); // 450 * 1.20 = 540 kW
    assert.strictEqual(extOpt.powerKw, expectedExtKw, `Ext power (${extOpt.powerKw} kW) must reflect 20% growth`);
    const expectedExtKwh = Math.ceil((cdKw * 4.0 * 1.20) / deratingFactor); // 2160 / 0.690599 ≈ 3128 kWh
    assert.strictEqual(extOpt.energyKwh, expectedExtKwh, `Ext energy (${extOpt.energyKwh} kWh) must equal CD + 4h + 20%`);

    // Rule 4: Monotonic progression
    assert.ok(minOpt.powerKw <= recOpt.powerKw, "Min power <= Rec power");
    assert.ok(recOpt.powerKw <= extOpt.powerKw, "Rec power <= Ext power");
    assert.ok(minOpt.energyKwh < recOpt.energyKwh, "Min energy < Rec energy");
    assert.ok(recOpt.energyKwh < extOpt.energyKwh, "Rec energy < Ext energy");
  });

  await t.test("2. Initial financials are attached to each sizing option", () => {
    const sizing = calculateSizingOptions(
      [],
      criticalLoads,
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-test", kwpInstalled: 0, netMetering: false, existingBattery: false },
      { ...DEFAULT_ASSUMPTIONS, sizingStrategy: 'contract_demand', installedCostPerKwh: 18000, installedCostPerKw: 9000 },
      mockElectrical
    );

    for (const opt of sizing) {
      assert.ok(opt.financials, `Option ${opt.optionType} must have financials`);
      assert.ok(opt.financials.totalCapexLakhs > 0, `Option ${opt.optionType} CAPEX must be positive`);
      assert.ok(opt.financials.totalCapexIncGstLakhs > opt.financials.totalCapexLakhs, "Inc-GST CAPEX must be > Ex-GST");
    }
  });

  await t.test("3. Disabling contract demand strategy falls back cleanly to critical load sizing", () => {
    const sizing = calculateSizingOptions(
      [],
      criticalLoads,
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-test", kwpInstalled: 0, netMetering: false, existingBattery: false },
      { ...DEFAULT_ASSUMPTIONS, sizingStrategy: 'contract_demand', contractDemandSizingStrategy: "disabled" },
      mockElectrical
    );

    const minOpt = sizing.find((s) => s.optionType === "minimum")!;
    // With CD disabled, min power should be critical load (150 kW) rather than CD (450 kW)
    assert.strictEqual(minOpt.powerKw, 150, "When CD sizing disabled, power must fall back to critical load");
  });

  await t.test("4. Full viability pipeline computes option-specific simple payback and value streams", () => {
    const output = calculateViabilityAndSizing({
      survey: { id: "srv-test", institutionName: "Test Campus" } as any,
      electrical: mockElectrical,
      dgSets: [{ id: "dg-1", surveyId: "srv-test", kvaRating: 500, fuelType: "diesel", autoChangeover: true, avgRunHoursDay: 2, dieselCostPerLitre: 95 }],
      solar: { id: "sol-1", surveyId: "srv-test", kwpInstalled: 200, netMetering: true, existingBattery: false },
      outage: { id: "out-1", surveyId: "srv-test", avgOutagesPerMonth: 10, avgDurationMinutes: 120, impact: "moderate" } as any,
      loads: [],
      readings: [{ id: "r-1", meterPointId: "mp-1", readingTimestamp: new Date().toISOString(), kw: 400, kva: 450 }],
      bills: [{ id: "b-1", surveyId: "srv-test", billMonth: "2026-05", kwhConsumed: 80000, maxDemandKva: 480, billAmount: 720000 }],
      tariff: {
        id: "tr-1",
        surveyId: "srv-test",
        energyChargePerKwh: 8.5,
        demandChargePerKvaMonth: 400,
        todEnabled: true,
        pfThreshold: 0.9,
        todSlabs: [
          { name: "Peak", startHour: 18, endHour: 22, ratePerKwh: 12.0 },
          { name: "OffPeak", startHour: 22, endHour: 6, ratePerKwh: 5.0 },
        ],
      } as any,
      criticalLoads,
      backupReq,
      objectives: [
        { id: "o-1", surveyId: "srv-test", objective: "backup", priorityRank: 1 },
        { id: "o-2", surveyId: "srv-test", objective: "peak_shaving", priorityRank: 2 },
        { id: "o-3", surveyId: "srv-test", objective: "tod_arbitrage", priorityRank: 3 },
      ],
      feasibility: {
        id: "fs-1",
        surveyId: "srv-test",
        areaLengthM: 15,
        areaWidthM: 10,
        truckAccess: true,
        craneAccess: true,
      } as any,
      assumptions: { ...DEFAULT_ASSUMPTIONS, sizingStrategy: 'contract_demand', installedCostPerKwh: 18000, installedCostPerKw: 9000 },
    });

    assert.ok(output.viability);
    assert.strictEqual(output.sizing.length, 3);

    for (const opt of output.sizing) {
      assert.ok(opt.financials, `Option ${opt.optionType} must have financials`);
      assert.ok(typeof opt.financials.simplePaybackYears === "number", "simplePaybackYears must be a number");
      assert.ok(opt.financials.simplePaybackYears > 0, "simplePaybackYears must be positive");
    }

    const recOpt = output.sizing.find((s) => s.optionType === "recommended")!;
    console.log(`\nRecommended Option (450 kW / ${recOpt.energyKwh} kWh):`);
    console.log(`  CAPEX (Ex-GST):  ₹${recOpt.financials?.totalCapexLakhs} Lakhs`);
    console.log(`  CAPEX (Inc-GST): ₹${recOpt.financials?.totalCapexIncGstLakhs} Lakhs`);
    console.log(`  Annual Savings:  ₹${(output.viability.annualNetSavings / 100000).toFixed(2)} Lakhs`);
    console.log(`  Simple Payback:  ${recOpt.financials?.simplePaybackYears} Years`);
  });
});
