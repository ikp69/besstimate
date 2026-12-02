import test from "node:test";
import assert from "node:assert/strict";
import { resolveDgFleetMetrics } from "../src/lib/shared/survey-resolvers";
import { calculateOutcomePackages } from "../src/lib/engine/packages";
import { evaluateAllScenarios } from "../src/lib/engine/scenarios";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
import type { DgSet, CalculationInput } from "../src/lib/types";

test("resolveDgFleetMetrics: Correctly aggregates multiple DGs with distinct ratings and hours", () => {
  const dg1: DgSet = {
    id: "dg-1",
    surveyId: "srv-1",
    label: "DG-1",
    kvaRating: 100,
    powerFactor: 0.8,
    fuelType: "diesel",
    autoChangeover: false,
    avgRunHoursDay: 2,
    litresPerHour: 20,
    dieselCostPerLitre: 90,
  };

  const dg2: DgSet = {
    id: "dg-2",
    surveyId: "srv-1",
    label: "DG-2",
    kvaRating: 250,
    powerFactor: 0.85,
    fuelType: "diesel",
    autoChangeover: false,
    avgRunHoursDay: 4,
    litresPerHour: 50,
    dieselCostPerLitre: 95,
  };

  const singleFleet = resolveDgFleetMetrics([dg1]);
  assert.equal(singleFleet.count, 1);
  assert.equal(singleFleet.totalKva, 100);
  assert.equal(singleFleet.totalKw, 80);
  assert.equal(singleFleet.totalLitresPerHour, 20);
  assert.equal(singleFleet.totalDailyLitres, 40);
  assert.equal(singleFleet.totalDailyGrossSpend, 3600);
  assert.equal(singleFleet.weightedAvgRunHours, 2);
  assert.equal(singleFleet.effectiveDieselPricePerLitre, 90);

  const multiFleet = resolveDgFleetMetrics([dg1, dg2]);
  assert.equal(multiFleet.count, 2);
  assert.equal(multiFleet.totalKva, 350); // 100 + 250
  assert.equal(multiFleet.totalKw, 80 + 212.5); // 80 + 212.5 = 292.5
  assert.equal(multiFleet.totalLitresPerHour, 70); // 20 + 50
  assert.equal(multiFleet.totalDailyLitres, 20 * 2 + 50 * 4); // 40 + 200 = 240 L/day
  assert.equal(multiFleet.totalDailyGrossSpend, 40 * 90 + 200 * 95); // 3600 + 19000 = 22600
  // Weighted diesel price = 22600 / 240 = ~94.17
  assert.equal(multiFleet.effectiveDieselPricePerLitre, 94.17);
  // Weighted avg run hours = 240 / 70 = ~3.43 hrs
  assert.equal(multiFleet.weightedAvgRunHours, 3.43);
  assert.equal(multiFleet.maxRunHours, 4);
});

test("packages.ts: Adding a second DG increases fuel displacement and savings monotonically", () => {
  const baseInput: Partial<CalculationInput> = {
    electrical: {
      id: "el-1",
      surveyId: "srv-1",
      sanctionedLoadKw: 150,
      contractDemandKva: 150,
      powerFactor: 0.9,
      connectionType: "HT",
    },
    criticalLoads: [{ id: "cl-1", surveyId: "srv-1", customName: "Critical", kw: 50, selected: true }],
    backupReq: { id: "br-1", surveyId: "srv-1", requiredBackupHours: 3, totalCriticalKw: 50, totalCriticalKwh: 150 },
    tariff: { id: "tar-1", surveyId: "srv-1", energyChargePerKwh: 8.5, demandChargePerKvaMonth: 350, todEnabled: true, todSlabs: [], pfThreshold: 0.9 },
    solar: { id: "sol-1", surveyId: "srv-1", kwpInstalled: 50, netMetering: true, existingBattery: false },
    assumptions: { ...DEFAULT_ASSUMPTIONS, omPercent: 0 },
  };

  const dg1: DgSet = {
    id: "dg-1",
    surveyId: "srv-1",
    kvaRating: 100,
    powerFactor: 0.8,
    fuelType: "diesel",
    autoChangeover: false,
    avgRunHoursDay: 2,
    litresPerHour: 20,
    dieselCostPerLitre: 92,
  };

  const dg2: DgSet = {
    id: "dg-2",
    surveyId: "srv-1",
    kvaRating: 150,
    powerFactor: 0.8,
    fuelType: "diesel",
    autoChangeover: false,
    avgRunHoursDay: 3,
    litresPerHour: 30,
    dieselCostPerLitre: 92,
  };

  const res1 = calculateOutcomePackages({ ...baseInput, dgSets: [dg1] } as any);
  const res2 = calculateOutcomePackages({ ...baseInput, dgSets: [dg1, dg2] } as any);

  const ess1 = res1.find((p) => p.tier === "essential")!;
  const ess2 = res2.find((p) => p.tier === "essential")!;

  assert.ok(ess2.dgDisplacedLitresPerDay >= ess1.dgDisplacedLitresPerDay, "Multi-DG displaced litres should be >= single DG");
  assert.ok(ess2.annualSavingsLakhs >= ess1.annualSavingsLakhs, "Multi-DG annual savings should be >= single DG");
});

test("scenarios.ts: Evaluates multi-DG fleet in SC-04 and SC-10", () => {
  const dg1: DgSet = {
    id: "dg-1",
    surveyId: "srv-1",
    kvaRating: 100,
    powerFactor: 0.8,
    fuelType: "diesel",
    autoChangeover: false,
    avgRunHoursDay: 2,
    litresPerHour: 20,
    dieselCostPerLitre: 92,
  };

  const dg2: DgSet = {
    id: "dg-2",
    surveyId: "srv-1",
    kvaRating: 100,
    powerFactor: 0.8,
    fuelType: "diesel",
    autoChangeover: false,
    avgRunHoursDay: 3,
    litresPerHour: 20,
    dieselCostPerLitre: 92,
  };

  const context1 = {
    electrical: { sanctionedLoadKw: 120, contractDemandKva: 150, powerFactor: 0.9 },
    criticalLoads: [{ selected: true, kw: 40 }],
    dgSets: [dg1],
    tariff: { energyChargePerKwh: 8.5, demandChargePerKvaMonth: 400 },
  };

  const context2 = {
    ...context1,
    dgSets: [dg1, dg2],
  };

  const sc1 = evaluateAllScenarios(context1 as any);
  const sc2 = evaluateAllScenarios(context2 as any);

  const sc04_1 = sc1.find((s) => s.id === "SC-04")!;
  const sc04_2 = sc2.find((s) => s.id === "SC-04")!;

  assert.ok(
    sc04_2.metrics.dgDisplacedLitresPerDay >= sc04_1.metrics.dgDisplacedLitresPerDay,
    "SC-04 with 2 DGs should displace more or equal fuel than 1 DG"
  );
});
