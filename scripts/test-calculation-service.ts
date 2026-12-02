// ============================================================
// Automated Acceptance & Anti-Tamper Tests for Calculation Service
// Validates Stage 2 Acceptance Checklist gates 2.1 through 2.7
// ============================================================

import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateAuthoritativeResults,
  CalculationValidationError,
  ENGINE_VERSION,
} from "../src/services/calculation-service";
import {
  MOCK_SURVEY,
  MOCK_ELECTRICAL,
  MOCK_DG_SETS,
  MOCK_SOLAR,
  MOCK_OUTAGE,
  MOCK_LOAD_ITEMS,
  MOCK_METER_POINT,
  MOCK_READINGS,
  MOCK_BILLS,
  MOCK_TARIFF,
  MOCK_CRITICAL_LOADS,
  MOCK_BACKUP_REQ,
  MOCK_OBJECTIVES,
  MOCK_FEASIBILITY,
  MOCK_PHOTOS,
} from "../src/lib/mock-data";
import type { SurveyRecord } from "../src/lib/survey-context";

function createValidSurveyRecord(): SurveyRecord {
  return {
    survey: { ...MOCK_SURVEY, id: "srv-test-auth" },
    electrical: { ...MOCK_ELECTRICAL, surveyId: "srv-test-auth" },
    dgSets: [...MOCK_DG_SETS],
    solar: { ...MOCK_SOLAR, surveyId: "srv-test-auth" },
    outage: { ...MOCK_OUTAGE, surveyId: "srv-test-auth" },
    loads: [...MOCK_LOAD_ITEMS],
    meterPoint: { ...MOCK_METER_POINT, surveyId: "srv-test-auth" },
    readings: [...MOCK_READINGS],
    bills: [...MOCK_BILLS],
    tariff: { ...MOCK_TARIFF },
    criticalLoads: [...MOCK_CRITICAL_LOADS],
    backupReq: { ...MOCK_BACKUP_REQ },
    objectives: [...MOCK_OBJECTIVES],
    feasibility: { ...MOCK_FEASIBILITY, surveyId: "srv-test-auth" },
    photos: [...MOCK_PHOTOS],
  };
}

test("Gate 2.2 & 2.3: Server Calculation Service derives authoritative outputs from raw inputs", async () => {
  const record = createValidSurveyRecord();
  const output = await calculateAuthoritativeResults(record);

  assert.equal(output.engineVersion, ENGINE_VERSION);
  assert.ok(typeof output.inputHash === "string" && output.inputHash.length === 64, "Must generate valid SHA-256 hash");
  assert.ok(output.viability, "Must produce authoritative viability result");
  assert.ok(Array.isArray(output.sizing) && output.sizing.length === 3, "Must produce 3 sizing options");
  assert.ok(output.boms.recommended, "Must produce recommended BOM schedule");
  assert.ok(output.boms.minimum, "Must produce minimum BOM schedule");
  assert.ok(output.boms.extended, "Must produce extended BOM schedule");
});

test("Gate 2.7: Anti-Tampering Gate — Discards client-manipulated viability and sizing figures", async () => {
  const legitimateRecord = createValidSurveyRecord();
  const legitimateOutput = await calculateAuthoritativeResults(legitimateRecord);

  // Simulate an attacker modifying client-side JSON before posting to server
  const tamperedRecord = createValidSurveyRecord();
  tamperedRecord.viability = {
    verdict: "green",
    annualNetSavings: 999999999, // Tampered ₹99.9 Cr savings
    installedCostEstimate: 1,    // Tampered ₹1 CAPEX
    simplePaybackYears: 0.0001,  // Tampered near-zero payback
    gateResults: [],
    valueStreams: {} as any,
    dataConfidence: "high",
    confidenceReasons: [],
    reasonsPlainLanguage: [],
    computedAt: new Date().toISOString(),
    id: "viab-fake",
    surveyId: "srv-fake",
  } as any;
  tamperedRecord.sizing = [
    {
      id: "fake-opt-1",
      surveyId: "srv-fake",
      optionType: "recommended",
      powerKw: 99999,
      energyKwh: 999999,
      durationHours: 10,
      bindingUseCase: "Tampered",
      breakdown: {} as any,
      computedAt: new Date().toISOString(),
    },
  ] as any;

  // Execute calculation service on tampered record
  const resultAfterTampering = await calculateAuthoritativeResults(tamperedRecord);

  // Assertions: Server MUST completely ignore client-supplied manipulated numbers
  assert.notEqual(resultAfterTampering.viability.annualNetSavings, 999999999, "Must NOT accept tampered savings");
  assert.notEqual(resultAfterTampering.viability.installedCostEstimate, 1, "Must NOT accept tampered ₹1 CAPEX");
  assert.notEqual(resultAfterTampering.sizing[0].powerKw, 99999, "Must NOT accept tampered power");

  // Output must match the legitimate derivation exactly
  assert.equal(
    resultAfterTampering.viability.annualNetSavings,
    legitimateOutput.viability.annualNetSavings,
    "Authoritative calculation must match true raw-input derivation"
  );
  assert.equal(
    resultAfterTampering.viability.installedCostEstimate,
    legitimateOutput.viability.installedCostEstimate,
    "Authoritative CAPEX must match true raw-input derivation"
  );
  assert.equal(
    resultAfterTampering.sizing.length,
    3,
    "Authoritative sizing array must have 3 canonical options, ignoring tampered 1-element array"
  );
  assert.equal(
    resultAfterTampering.inputHash,
    legitimateOutput.inputHash,
    "Input hash must be identical because raw inputs are identical"
  );
});

test("Gate 2.5: Cross-Tab Consistency — Sizing options and BOM schedules are strictly aligned", async () => {
  const record = createValidSurveyRecord();
  const output = await calculateAuthoritativeResults(record);

  for (const option of output.sizing) {
    const bom = output.boms[option.optionType];
    assert.ok(bom, `BOM must exist for sizing option: ${option.optionType}`);
    // bom-generator enforces industrial packaging floor: Math.max(5, Math.round(powerKw))
    const expectedPower = Math.max(5, Math.round(option.powerKw));
    const expectedEnergy = Math.max(5, Math.round(option.energyKwh));
    assert.equal(bom.ratedPowerKw, expectedPower, `BOM power must match expected power for ${option.optionType}`);
    assert.equal(bom.ratedEnergyKwh, expectedEnergy, `BOM energy must match expected energy for ${option.optionType}`);
    assert.ok(bom.items.length > 0, `BOM must contain line items for ${option.optionType}`);
  }
});

test("Gate 2.4: Pre-Calculation Validation — Rejects invalid assumptions and boundary conditions", async () => {
  const record = createValidSurveyRecord();

  // Test 1: Invalid DoD (< 50%)
  await assert.rejects(
    async () => {
      await calculateAuthoritativeResults(record, { dodPercent: 20 });
    },
    (err: any) => {
      assert.ok(err instanceof CalculationValidationError);
      assert.ok(err.errors.some((e: string) => e.includes("dodPercent")));
      return true;
    }
  );

  // Test 2: Invalid RTE (< 70%)
  await assert.rejects(
    async () => {
      await calculateAuthoritativeResults(record, { roundTripEfficiency: 40 });
    },
    (err: any) => {
      assert.ok(err instanceof CalculationValidationError);
      assert.ok(err.errors.some((e: string) => e.includes("roundTripEfficiency")));
      return true;
    }
  );

  // Test 3: Negative CAPEX rate
  await assert.rejects(
    async () => {
      await calculateAuthoritativeResults(record, { installedCostPerKwh: -5000 });
    },
    (err: any) => {
      assert.ok(err instanceof CalculationValidationError);
      assert.ok(err.errors.some((e: string) => e.includes("installedCostPerKwh")));
      return true;
    }
  );

  // Test 4: Negative physical/electrical inputs
  const corruptedRecord = createValidSurveyRecord();
  corruptedRecord.electrical.sanctionedLoadKw = -100;
  corruptedRecord.feasibility.distanceToPanelM = -50;

  await assert.rejects(
    async () => {
      await calculateAuthoritativeResults(corruptedRecord);
    },
    (err: any) => {
      assert.ok(err instanceof CalculationValidationError);
      assert.ok(err.errors.some((e: string) => e.includes("sanctionedLoadKw")));
      assert.ok(err.errors.some((e: string) => e.includes("distanceToPanelM")));
      return true;
    }
  );
});

test("Deterministic Hashing: Identical inputs produce identical SHA-256; edits change hash", async () => {
  const recordA = createValidSurveyRecord();
  const outputA1 = await calculateAuthoritativeResults(recordA);
  const outputA2 = await calculateAuthoritativeResults(recordA);

  assert.equal(outputA1.inputHash, outputA2.inputHash, "Repeated calculations on identical inputs must have identical hash");

  // Modify one critical load
  const recordB = createValidSurveyRecord();
  recordB.backupReq.totalCriticalKw = (recordB.backupReq.totalCriticalKw || 50) + 20;

  const outputB = await calculateAuthoritativeResults(recordB);
  assert.notEqual(outputA1.inputHash, outputB.inputHash, "Input hash must change when critical load changes");
});
