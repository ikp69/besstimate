// ============================================================
// Unit Tests for BESS Engine Logic
// ============================================================

import assert from "node:assert";
import { test, describe } from "node:test";
import {
  evaluateTechnicalGates,
  calculateValueStreams,
  calculateDataConfidence,
  calculateSizingOptions,
  calculateViabilityAndSizing,
} from "./index";
import {
  MOCK_SURVEY,
  MOCK_ELECTRICAL,
  MOCK_DG_SETS,
  MOCK_SOLAR,
  MOCK_OUTAGE,
  MOCK_LOAD_ITEMS,
  MOCK_READINGS,
  MOCK_BILLS,
  MOCK_TARIFF,
  MOCK_CRITICAL_LOADS,
  MOCK_BACKUP_REQ,
  MOCK_OBJECTIVES,
  MOCK_FEASIBILITY,
} from "../mock-data";
import { DEFAULT_ASSUMPTIONS } from "../assumptions";

describe("Technical Gates Evaluation", () => {
  const validFeasibility = {
    ...MOCK_FEASIBILITY,
    areaLengthM: 15,
    areaWidthM: 10,
    truckAccess: true,
    craneAccess: true,
    distanceToPanelM: 20,
    distanceToTransformerM: 15,
  };

  test("Passes standard feasibility inputs", () => {
    const results = evaluateTechnicalGates(validFeasibility, MOCK_ELECTRICAL, DEFAULT_ASSUMPTIONS);
    const hardFails = results.filter((r) => r.severity === "hard" && !r.pass);
    assert.strictEqual(hardFails.length, 0);
  });

  test("Fails space gate when area < 6 m²", () => {
    const tightSpace = { ...validFeasibility, areaLengthM: 2, areaWidthM: 2 }; // 4 m²
    const results = evaluateTechnicalGates(tightSpace, MOCK_ELECTRICAL, DEFAULT_ASSUMPTIONS);
    const spaceGate = results.find((r) => r.gate === "G-SPACE");
    assert.strictEqual(spaceGate?.pass, false);
  });
});

describe("Sizing Options Calculation", () => {
  test("Computes Minimum, Recommended, and Extended options", () => {
    const sizing = calculateSizingOptions(
      MOCK_LOAD_ITEMS,
      [{ id: "cl-1", surveyId: "srv-1", customName: "Server Room", kw: 25, selected: true }],
      { id: "br-1", surveyId: "srv-1", requiredBackupHours: 3, totalCriticalKw: 25, totalCriticalKwh: 75 },
      MOCK_READINGS,
      MOCK_BILLS,
      MOCK_SOLAR,
      DEFAULT_ASSUMPTIONS
    );

    assert.strictEqual(sizing.length, 3);
    const minOpt = sizing.find((s) => s.optionType === "minimum");
    const recOpt = sizing.find((s) => s.optionType === "recommended");
    const extOpt = sizing.find((s) => s.optionType === "extended");

    assert.ok(minOpt && recOpt && extOpt);
    assert.ok(minOpt.energyKwh <= recOpt.energyKwh);
    assert.ok(recOpt.energyKwh <= extOpt.energyKwh);
  });
});

describe("Complete Viability & Sizing Pipeline", () => {
  test("Runs full calculation pipeline on sample university", () => {
    const validFeasibility = {
      ...MOCK_FEASIBILITY,
      areaLengthM: 15,
      areaWidthM: 10,
      truckAccess: true,
      craneAccess: true,
      distanceToPanelM: 20,
      distanceToTransformerM: 15,
    };

    const output = calculateViabilityAndSizing({
      survey: MOCK_SURVEY,
      electrical: { ...MOCK_ELECTRICAL, connectionType: "HT", sanctionedLoadKw: 300, contractDemandKva: 350 },
      dgSets: [{ id: "dg-1", surveyId: "srv-1", kvaRating: 160, powerFactor: 0.8, fuelType: "diesel", autoChangeover: true, avgRunHoursDay: 2, dieselCostPerLitre: 92 }],
      solar: { id: "sol-1", surveyId: "srv-1", kwpInstalled: 100, netMetering: true, existingBattery: false },
      outage: { id: "out-1", surveyId: "srv-1", avgOutagesPerMonth: 15, avgDurationMinutes: 120, impact: "moderate" },
      loads: [{ id: "l-1", surveyId: "srv-1", equipmentName: "AC Units", category: "hvac", ratedKw: 50, quantity: 2, usageHours: 8, daysPerWeek: 5, isCritical: false, utilizationFactor: 0.8, diversityFactor: 1 }],
      readings: [{ id: "r-1", meterPointId: "mp-1", readingTimestamp: new Date().toISOString(), kw: 180, kva: 200, powerFactor: 0.9 }],
      bills: [{ id: "b-1", surveyId: "srv-1", billMonth: "2026-05", kwhConsumed: 45000, maxDemandKva: 240, billAmount: 380000 }],
      tariff: { ...MOCK_TARIFF, energyChargePerKwh: 7.5, demandChargePerKvaMonth: 350, todSlabs: [{ name: "Peak", startHour: 18, endHour: 22, ratePerKwh: 10.5 }, { name: "OffPeak", startHour: 22, endHour: 6, ratePerKwh: 5.5 }] },
      criticalLoads: [{ id: "cl-1", surveyId: "srv-1", customName: "Server Room", kw: 30, selected: true }],
      backupReq: { id: "br-1", surveyId: "srv-1", requiredBackupHours: 2, totalCriticalKw: 30, totalCriticalKwh: 60 },
      objectives: [{ id: "obj-1", surveyId: "srv-1", objective: "backup", priorityRank: 1 }, { id: "obj-2", surveyId: "srv-1", objective: "peak_shaving", priorityRank: 2 }],
      feasibility: validFeasibility,
    });

    assert.ok(output.viability);
    assert.ok(output.sizing.length === 3);
    assert.ok(output.viability.valueStreams.totalNetSavings > 0);
  });
});
