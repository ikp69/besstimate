import { test } from "node:test";
import assert from "node:assert";
import { calculateSizingOptions, calculateViabilityAndSizing, resolveSiteLoadProfiles } from "../src/lib/engine";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
import type { BackupRequirement, MeterReading, ElectricalInfra } from "../src/lib/types";

test("Mode 1 Peak-Load Multiplier Sizing & Dual Autonomy Validation", async (t) => {
  await t.test("1. Benchmark facility (8 kW stable, 12 kW peak, 4h backup) produces exact user specifications", () => {
    const backupReq: BackupRequirement = {
      id: "br-bench",
      surveyId: "srv-bench",
      requiredBackupHours: 4.0,
      totalCriticalKw: 12.0,
      totalCriticalKwh: 48.0,
      peakLoadKw: 12.0,
      stableLoadKw: 8.0,
    };

    const sizing = calculateSizingOptions(
      [],
      [],
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-bench", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const minOpt = sizing.find((s) => s.optionType === "minimum")!;
    const recOpt = sizing.find((s) => s.optionType === "recommended")!;
    const extOpt = sizing.find((s) => s.optionType === "extended")!;

    assert.ok(minOpt && recOpt && extOpt, "All 3 options must be present");

    // Minimum BESS: 12 kW * 1.25 = 15 kW; 15 kW * 4h = 60 kWh
    assert.strictEqual(minOpt.powerKw, 15.0, `Min power must be 15 kW, got ${minOpt.powerKw}`);
    assert.strictEqual(minOpt.energyKwh, 60.0, `Min energy must be 60 kWh, got ${minOpt.energyKwh}`);
    assert.strictEqual(minOpt.deliveredEnergyKwh, 60.0, `Min delivered energy must be 60 kWh, got ${minOpt.deliveredEnergyKwh}`);
    assert.strictEqual(minOpt.installedNameplateKwh, 87, `Min nameplate battery must be 87 kWh (with derating), got ${minOpt.installedNameplateKwh}`);
    assert.strictEqual(minOpt.peakLoadAutonomyHours, 4.0, `Min peak autonomy must be 4.0h, got ${minOpt.peakLoadAutonomyHours}`);
    assert.strictEqual(minOpt.stableLoadAutonomyHours, 7.5, `Min stable autonomy must be 7.5h (60 / 8), got ${minOpt.stableLoadAutonomyHours}`);

    // Recommended BESS: 15 kW * 1.20 = 18 kW; 60 kWh * 1.20 = 72 kWh (18 * 4h = 72 kWh)
    assert.strictEqual(recOpt.powerKw, 18.0, `Rec power must be 18 kW, got ${recOpt.powerKw}`);
    assert.strictEqual(recOpt.energyKwh, 72.0, `Rec energy must be 72 kWh, got ${recOpt.energyKwh}`);
    assert.strictEqual(recOpt.deliveredEnergyKwh, 72.0, `Rec delivered energy must be 72 kWh, got ${recOpt.deliveredEnergyKwh}`);
    assert.strictEqual(recOpt.installedNameplateKwh, 105, `Rec nameplate battery must be 105 kWh, got ${recOpt.installedNameplateKwh}`);
    assert.strictEqual(recOpt.peakLoadAutonomyHours, 4.0, `Rec peak autonomy must be 4.0h, got ${recOpt.peakLoadAutonomyHours}`);
    assert.strictEqual(recOpt.stableLoadAutonomyHours, 9.0, `Rec stable autonomy must be 9.0h (72 / 8), got ${recOpt.stableLoadAutonomyHours}`);

    // Extended BESS: 18 kW * 1.20 = 21.6 kW; 72 kWh * 1.20 = 86.4 kWh (21.6 * 4h = 86.4 kWh)
    assert.strictEqual(extOpt.powerKw, 21.6, `Ext power must be 21.6 kW, got ${extOpt.powerKw}`);
    assert.strictEqual(extOpt.energyKwh, 86.4, `Ext energy must be 86.4 kWh, got ${extOpt.energyKwh}`);
    assert.strictEqual(extOpt.deliveredEnergyKwh, 86.4, `Ext delivered energy must be 86.4 kWh, got ${extOpt.deliveredEnergyKwh}`);
    assert.strictEqual(extOpt.installedNameplateKwh, 126, `Ext nameplate battery must be 126 kWh, got ${extOpt.installedNameplateKwh}`);
    assert.strictEqual(extOpt.peakLoadAutonomyHours, 4.0, `Ext peak autonomy must be 4.0h, got ${extOpt.peakLoadAutonomyHours}`);
    assert.strictEqual(extOpt.stableLoadAutonomyHours, 10.8, `Ext stable autonomy must be 10.8h (86.4 / 8), got ${extOpt.stableLoadAutonomyHours}`);
  });

  await t.test("2. Dynamic profile resolution from meter readings and loads", () => {
    const readings: MeterReading[] = [
      { id: "r1", meterPointId: "mp1", readingTimestamp: "2026-05-01T12:00:00Z", kw: 24.0, powerFactor: 0.95 },
      { id: "r2", meterPointId: "mp1", readingTimestamp: "2026-05-01T02:00:00Z", kw: 16.0, powerFactor: 0.95 },
    ];

    const backupReq: BackupRequirement = {
      id: "br-dyn",
      surveyId: "srv-dyn",
      requiredBackupHours: 3.0,
      totalCriticalKw: 24.0,
      totalCriticalKwh: 72.0,
    };

    const profile = resolveSiteLoadProfiles([], [], readings, [], undefined, backupReq);
    assert.strictEqual(profile.peakLoadKw, 24.0, "Resolved peak load should be 24 kW");
    assert.strictEqual(profile.stableLoadKw, 16.0, "Resolved stable load should be 16 kW");

    const sizing = calculateSizingOptions(
      [],
      [],
      backupReq,
      readings,
      [],
      { id: "s1", surveyId: "srv-dyn", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const minOpt = sizing.find((s) => s.optionType === "minimum")!;
    const recOpt = sizing.find((s) => s.optionType === "recommended")!;
    const extOpt = sizing.find((s) => s.optionType === "extended")!;

    // 24 kW peak * 1.25 = 30 kW power; 30 kW * 3h = 90 kWh delivered energy
    assert.strictEqual(minOpt.powerKw, 30.0, "Min power: 24 * 1.25 = 30 kW");
    assert.strictEqual(minOpt.energyKwh, 90.0, "Min energy: 30 * 3 = 90 kWh");
    assert.strictEqual(minOpt.stableLoadAutonomyHours, 5.6, "Min stable autonomy: 90 / 16 ≈ 5.6h");

    // 30 kW * 1.20 = 36 kW power; 90 kWh * 1.20 = 108 kWh
    assert.strictEqual(recOpt.powerKw, 36.0, "Rec power: 30 * 1.20 = 36 kW");
    assert.strictEqual(recOpt.energyKwh, 108.0, "Rec energy: 90 * 1.20 = 108 kWh");
    assert.strictEqual(recOpt.stableLoadAutonomyHours, 6.8, "Rec stable autonomy: 108 / 16 ≈ 6.8h");

    // 36 kW * 1.20 = 43.2 kW power; 108 kWh * 1.20 = 129.6 kWh
    assert.strictEqual(extOpt.powerKw, 43.2, "Ext power: 36 * 1.20 = 43.2 kW");
    assert.strictEqual(extOpt.energyKwh, 129.6, "Ext energy: 108 * 1.20 = 129.6 kWh");
    assert.strictEqual(extOpt.stableLoadAutonomyHours, 8.1, "Ext stable autonomy: 129.6 / 16 = 8.1h");
  });

  await t.test("3. Accurate initial financials CAPEX attached to options", () => {
    const backupReq: BackupRequirement = {
      id: "br-fin",
      surveyId: "srv-fin",
      requiredBackupHours: 4.0,
      totalCriticalKw: 12.0,
      totalCriticalKwh: 48.0,
      peakLoadKw: 12.0,
      stableLoadKw: 8.0,
    };

    const sizing = calculateSizingOptions(
      [],
      [],
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-fin", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const minOpt = sizing.find((s) => s.optionType === "minimum")!;
    const recOpt = sizing.find((s) => s.optionType === "recommended")!;
    const extOpt = sizing.find((s) => s.optionType === "extended")!;

    // 15 kW * 9,000 + 60 kWh * 22,000 = 135,000 + 1,320,000 = 1,455,000 = ₹14.55 Lakhs (₹17.17 Lakhs Inc-GST)
    assert.strictEqual(minOpt.financials?.totalCapexLakhs, 14.55);
    assert.strictEqual(minOpt.financials?.totalCapexIncGstLakhs, 17.17);

    // 18 kW * 9,000 + 72 kWh * 22,000 = 162,000 + 1,584,000 = 1,746,000 = ₹17.46 Lakhs (₹20.60 Lakhs Inc-GST)
    assert.strictEqual(recOpt.financials?.totalCapexLakhs, 17.46);
    assert.strictEqual(recOpt.financials?.totalCapexIncGstLakhs, 20.6);

    // 21.6 kW * 9,000 + 86.4 kWh * 22,000 = 194,400 + 1,900,800 = 2,095,200 = ₹20.95 Lakhs (₹24.72 Lakhs Inc-GST)
    assert.strictEqual(extOpt.financials?.totalCapexLakhs, 20.95);
    assert.strictEqual(extOpt.financials?.totalCapexIncGstLakhs, 24.72);
  });

  await t.test("4. Full viability pipeline executes successfully with Mode 1 default", () => {
    const output = calculateViabilityAndSizing({
      survey: { id: "srv-pipe", institutionName: "Academic Facility" } as any,
      electrical: { id: "el-1", surveyId: "srv-pipe", connectionType: "LT" as any } as ElectricalInfra,
      dgSets: [{ id: "dg-1", surveyId: "srv-pipe", kvaRating: 20, fuelType: "diesel", autoChangeover: true, avgRunHoursDay: 1, dieselCostPerLitre: 95 }],
      solar: { id: "sol-1", surveyId: "srv-pipe", kwpInstalled: 10, netMetering: true, existingBattery: false },
      outage: { id: "out-1", surveyId: "srv-pipe", avgOutagesPerMonth: 10, avgDurationMinutes: 120, impact: "moderate" } as any,
      loads: [],
      readings: [{ id: "r-1", meterPointId: "mp-1", readingTimestamp: new Date().toISOString(), kw: 12, kva: 13 }],
      bills: [],
      tariff: { id: "tr-1", surveyId: "srv-pipe", energyChargePerKwh: 8.5, demandChargePerKvaMonth: 300, todEnabled: false, pfThreshold: 0.9, todSlabs: [] } as any,
      criticalLoads: [],
      backupReq: { id: "br-pipe", surveyId: "srv-pipe", requiredBackupHours: 4, totalCriticalKw: 12, totalCriticalKwh: 48, peakLoadKw: 12, stableLoadKw: 8 },
      objectives: [{ id: "o-1", surveyId: "srv-pipe", objective: "backup", priorityRank: 1 }],
      feasibility: { id: "fs-1", surveyId: "srv-pipe", areaLengthM: 10, areaWidthM: 8, truckAccess: true, craneAccess: true } as any,
      assumptions: DEFAULT_ASSUMPTIONS,
    });

    assert.ok(output.viability);
    assert.strictEqual(output.sizing.length, 3);
    const recOpt = output.sizing.find((s) => s.optionType === "recommended")!;
    assert.strictEqual(recOpt.powerKw, 18.0);
    assert.strictEqual(recOpt.energyKwh, 72.0);
  });
});
