// ============================================================
// Unit Tests for SSOT Resolver Functions
// ============================================================

import assert from "node:assert";
import { test, describe } from "node:test";
import {
  resolveContractDemandKva,
  resolveSanctionedLoadKw,
  resolveActiveAssumptions,
  resolvePowerFactor,
  resolveTransformerKva,
  hasContractDemandConflict,
  getContractDemandConflictWarning,
  displayContractDemand,
  displaySanctionedLoad,
} from "../resolve-ssot";
import { DEFAULT_ASSUMPTIONS } from "../../assumptions";

// ============================================================
// Test Fixtures
// ============================================================

const createMockRecord = (overrides?: any): any => ({
  id: "srv-test-001",
  survey: {
    institutionName: "Test University",
  },
  electrical: {
    contractDemandKva: undefined,
    sanctionedLoadKw: undefined,
    powerFactor: undefined,
    transformerKva: undefined,
    ...overrides?.electrical,
  },
  billAnalysis: overrides?.billAnalysis,
  assumptions: overrides?.assumptions,
  review: overrides?.review,
  // Minimal required fields for SurveyRecord type
  dgSets: [],
  solar: {} as any,
  outage: {} as any,
  loads: [],
  meterPoint: {} as any,
  readings: [],
  bills: [],
  tariff: {} as any,
  criticalLoads: [],
  backupReq: {} as any,
  objectives: [],
  feasibility: {} as any,
  photos: [],
});

// ============================================================
// resolveContractDemandKva Tests
// ============================================================

describe("resolveContractDemandKva", () => {
  test("returns 0 when no data available", () => {
    const record = createMockRecord();
    const result = resolveContractDemandKva(record);
    assert.strictEqual(result, 0);
  });

  test("returns billAnalysis value when available (Priority 1)", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { contractDemandKva: 150 },
    });
    const result = resolveContractDemandKva(record);
    assert.strictEqual(result, 200);
  });

  test("returns electrical value when billAnalysis not available (Priority 2)", () => {
    const record = createMockRecord({
      electrical: { contractDemandKva: 150 },
    });
    const result = resolveContractDemandKva(record);
    assert.strictEqual(result, 150);
  });

  test("handles null record gracefully", () => {
    const result = resolveContractDemandKva(null as any);
    assert.strictEqual(result, 0);
  });

  test("handles undefined record gracefully", () => {
    const result = resolveContractDemandKva(undefined as any);
    assert.strictEqual(result, 0);
  });

  test("ignores zero values in billAnalysis", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 0 },
      electrical: { contractDemandKva: 150 },
    });
    const result = resolveContractDemandKva(record);
    assert.strictEqual(result, 150);
  });

  test("ignores negative values", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: -10 },
      electrical: { contractDemandKva: 150 },
    });
    const result = resolveContractDemandKva(record);
    assert.strictEqual(result, 150);
  });
});

// ============================================================
// resolveSanctionedLoadKw Tests
// ============================================================

describe("resolveSanctionedLoadKw", () => {
  test("returns electrical value when available", () => {
    const record = createMockRecord({
      electrical: { sanctionedLoadKw: 160 },
    });
    const result = resolveSanctionedLoadKw(record);
    assert.strictEqual(result, 160);
  });

  test("auto-calculates from contract demand and power factor", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { powerFactor: 0.8 },
    });
    const result = resolveSanctionedLoadKw(record);
    assert.strictEqual(result, 160); // 200 × 0.8
  });

  test("returns null when no data available", () => {
    const record = createMockRecord();
    const result = resolveSanctionedLoadKw(record);
    assert.strictEqual(result, null);
  });

  test("prefers explicit electrical value over auto-calculation", () => {
    const record = createMockRecord({
      electrical: { sanctionedLoadKw: 180, contractDemandKva: 200, powerFactor: 0.8 },
    });
    const result = resolveSanctionedLoadKw(record);
    assert.strictEqual(result, 180); // Not 160 (auto-calc)
  });

  test("handles null record gracefully", () => {
    const result = resolveSanctionedLoadKw(null as any);
    assert.strictEqual(result, null);
  });

  test("rounds auto-calculated values", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 195 },
      electrical: { powerFactor: 0.85 },
    });
    const result = resolveSanctionedLoadKw(record);
    assert.strictEqual(result, 166); // Math.round(195 × 0.85)
  });
});

// ============================================================
// resolvePowerFactor Tests
// ============================================================

describe("resolvePowerFactor", () => {
  test("returns electrical value when available", () => {
    const record = createMockRecord({
      electrical: { powerFactor: 0.8 },
    });
    const result = resolvePowerFactor(record);
    assert.strictEqual(result, 0.8);
  });

  test("returns default 0.80 when no data available", () => {
    const record = createMockRecord();
    const result = resolvePowerFactor(record);
    assert.strictEqual(result, 0.80);
  });

  test("returns 0.85 for LT connection type", () => {
    const record = createMockRecord({
      electrical: { connectionType: 'LT' },
    });
    const result = resolvePowerFactor(record);
    assert.strictEqual(result, 0.85);
  });

  test("handles null record gracefully", () => {
    const result = resolvePowerFactor(null as any);
    assert.strictEqual(result, 0.80);
  });

  test("returns electrical value as-is without clamping", () => {
    const record = createMockRecord({
      electrical: { powerFactor: 0.3 },
    });
    const result = resolvePowerFactor(record);
    assert.strictEqual(result, 0.3);
  });

  test("ignores powerFactor values above 1.0", () => {
    const record = createMockRecord({
      electrical: { powerFactor: 1.2 },
    });
    const result = resolvePowerFactor(record);
    assert.strictEqual(result, 0.80); // Falls back to default
  });
});

// ============================================================
// resolveActiveAssumptions Tests
// ============================================================

describe("resolveActiveAssumptions", () => {
  test("returns DEFAULT_ASSUMPTIONS when no overrides", () => {
    const record = createMockRecord();
    const result = resolveActiveAssumptions(record);
    assert.deepStrictEqual(result, DEFAULT_ASSUMPTIONS);
  });

  test("merges record.assumptions over defaults", () => {
    const record = createMockRecord({
      assumptions: { dodPercent: 90 },
    });
    const result = resolveActiveAssumptions(record);
    assert.strictEqual(result.dodPercent, 90);
    assert.strictEqual(result.roundTripEfficiency, DEFAULT_ASSUMPTIONS.roundTripEfficiency);
  });

  test("merges review.assumptions_override over everything", () => {
    const record = createMockRecord({
      assumptions: { dodPercent: 90 },
      review: { assumptions_override: { dodPercent: 85 } },
    });
    const result = resolveActiveAssumptions(record);
    assert.strictEqual(result.dodPercent, 85);
  });

  test("normalizes short review override names (dodPct, rtePct, capexPerKwh, reserveMarginPct)", () => {
    const record = createMockRecord({
      assumptions: { dodPercent: 90, roundTripEfficiency: 90, installedCostPerKwh: 20000 },
      review: {
        assumptions_override: {
          dodPct: 82,
          rtePct: 93,
          capexPerKwh: 17500,
          reserveMarginPct: 15,
        },
      },
    });
    const result = resolveActiveAssumptions(record);
    assert.strictEqual(result.dodPercent, 82);
    assert.strictEqual(result.roundTripEfficiency, 93);
    assert.strictEqual(result.installedCostPerKwh, 17500);
    assert.strictEqual(result.reserveMarginPercent, 15);
  });

  test("handles null record gracefully", () => {
    const result = resolveActiveAssumptions(null as any);
    assert.deepStrictEqual(result, DEFAULT_ASSUMPTIONS);
  });

  test("preserves all DEFAULT_ASSUMPTIONS keys", () => {
    const record = createMockRecord({
      assumptions: { dodPercent: 90 },
    });
    const result = resolveActiveAssumptions(record);
    const defaultKeys = Object.keys(DEFAULT_ASSUMPTIONS);
    const resultKeys = Object.keys(result);
    defaultKeys.forEach(key => {
      assert.ok(resultKeys.includes(key), `Missing key: ${key}`);
    });
  });

  test("full precedence chain: DEFAULT → record → review", () => {
    const record = createMockRecord({
      assumptions: {
        dodPercent: 90,
        roundTripEfficiency: 95,
      },
      review: {
        assumptions_override: {
          dodPercent: 85, // Override from review
        },
      },
    });
    const result = resolveActiveAssumptions(record);
    assert.strictEqual(result.dodPercent, 85); // From review override
    assert.strictEqual(result.roundTripEfficiency, 95); // From record
    assert.strictEqual(result.eolSoHPercent, DEFAULT_ASSUMPTIONS.eolSoHPercent); // From default
  });
});

// ============================================================
// resolveTransformerKva Tests
// ============================================================

describe("resolveTransformerKva", () => {
  test("returns electrical transformer value when available", () => {
    const record = createMockRecord({
      electrical: { transformerKva: 500 },
    });
    const result = resolveTransformerKva(record);
    assert.strictEqual(result, 500);
  });

  test("returns null when transformer not specified", () => {
    const record = createMockRecord();
    const result = resolveTransformerKva(record);
    assert.strictEqual(result, null);
  });

  test("handles null record gracefully", () => {
    const result = resolveTransformerKva(null as any);
    assert.strictEqual(result, null);
  });
});

// ============================================================
// hasContractDemandConflict Tests
// ============================================================

describe("hasContractDemandConflict", () => {
  test("returns false when no billAnalysis", () => {
    const record = createMockRecord({
      electrical: { contractDemandKva: 150 },
    });
    const result = hasContractDemandConflict(record);
    assert.strictEqual(result, false);
  });

  test("returns false when no electrical.contractDemandKva", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
    });
    const result = hasContractDemandConflict(record);
    assert.strictEqual(result, false);
  });

  test("returns false when values match", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { contractDemandKva: 200 },
    });
    const result = hasContractDemandConflict(record);
    assert.strictEqual(result, false);
  });

  test("returns true when values differ", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { contractDemandKva: 150 },
    });
    const result = hasContractDemandConflict(record);
    assert.strictEqual(result, true);
  });

  test("returns false for null record", () => {
    const result = hasContractDemandConflict(null as any);
    assert.strictEqual(result, false);
  });

  test("ignores zero values (not a conflict)", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { contractDemandKva: 0 },
    });
    const result = hasContractDemandConflict(record);
    assert.strictEqual(result, false);
  });
});

// ============================================================
// getContractDemandConflictWarning Tests
// ============================================================

describe("getContractDemandConflictWarning", () => {
  test("returns detailed warning message when conflict exists", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { contractDemandKva: 150 },
    });
    const result = getContractDemandConflictWarning(record);
    assert.ok(result !== null, 'Result should not be null');
    assert.ok(result.includes("200"));
    assert.ok(result.includes("150"));
    assert.ok(result.includes("Bill Analysis"));
    assert.ok(result.includes("Electrical"));
  });

  test("returns null when no conflict", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { contractDemandKva: 200 },
    });
    const result = getContractDemandConflictWarning(record);
    assert.strictEqual(result, null);
  });

  test("returns null for null record", () => {
    const result = getContractDemandConflictWarning(null as any);
    assert.strictEqual(result, null);
  });
});

// ============================================================
// displayContractDemand Tests
// ============================================================

describe("displayContractDemand", () => {
  test("returns formatted billAnalysis value", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { contractDemandKva: 150 },
    });
    const result = displayContractDemand(record);
    assert.strictEqual(result, "200 kVA");
  });

  test("returns formatted electrical value with manual indicator", () => {
    const record = createMockRecord({
      electrical: { contractDemandKva: 150 },
    });
    const result = displayContractDemand(record);
    assert.strictEqual(result, "150 kVA (manual)");
  });

  test("returns '—' when no data", () => {
    const record = createMockRecord();
    const result = displayContractDemand(record);
    assert.strictEqual(result, "—");
  });

  test("handles null record", () => {
    const result = displayContractDemand(null as any);
    assert.strictEqual(result, "—");
  });
});

// ============================================================
// displaySanctionedLoad Tests
// ============================================================

describe("displaySanctionedLoad", () => {
  test("returns formatted electrical value", () => {
    const record = createMockRecord({
      electrical: { sanctionedLoadKw: 160 },
    });
    const result = displaySanctionedLoad(record);
    assert.strictEqual(result, "160 kW");
  });

  test("returns formatted auto-calculated value with auto-calculated indicator", () => {
    const record = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { powerFactor: 0.8 },
    });
    const result = displaySanctionedLoad(record);
    assert.strictEqual(result, "160 kW (auto-calculated)");
  });

  test("returns '—' when no data", () => {
    const record = createMockRecord();
    const result = displaySanctionedLoad(record);
    assert.strictEqual(result, "—");
  });

  test("handles null record", () => {
    const result = displaySanctionedLoad(null as any);
    assert.strictEqual(result, "—");
  });
});

// ============================================================
// Integration Tests - End-to-End Scenarios
// ============================================================

describe("SSOT Integration - Real-World Scenarios", () => {
  test("AIET scenario: Bill-first architecture with auto-calculation", () => {
    const aietRecord = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { powerFactor: 0.8 },
      assumptions: { dodPercent: 80, roundTripEfficiency: 92 },
    });

    // Contract Demand
    const contractDemand = resolveContractDemandKva(aietRecord);
    assert.strictEqual(contractDemand, 200);

    // Sanctioned Load (auto-calculated)
    const sanctionedLoad = resolveSanctionedLoadKw(aietRecord);
    assert.strictEqual(sanctionedLoad, 160);

    // Power Factor
    const powerFactor = resolvePowerFactor(aietRecord);
    assert.strictEqual(powerFactor, 0.8);

    // Assumptions
    const assumptions = resolveActiveAssumptions(aietRecord);
    assert.strictEqual(assumptions.dodPercent, 80);
    assert.strictEqual(assumptions.roundTripEfficiency, 92);

    // No conflict
    const hasConflict = hasContractDemandConflict(aietRecord);
    assert.strictEqual(hasConflict, false);
  });

  test("Conflict scenario: billAnalysis vs electrical mismatch", () => {
    const conflictRecord = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      electrical: { contractDemandKva: 150, sanctionedLoadKw: 180, powerFactor: 0.9 },
    });

    // Contract Demand (billAnalysis wins)
    const contractDemand = resolveContractDemandKva(conflictRecord);
    assert.strictEqual(contractDemand, 200);

    // Sanctioned Load (explicit electrical value)
    const sanctionedLoad = resolveSanctionedLoadKw(conflictRecord);
    assert.strictEqual(sanctionedLoad, 180);

    // Conflict detected
    const hasConflict = hasContractDemandConflict(conflictRecord);
    assert.strictEqual(hasConflict, true);

    // Warning message
    const warning = getContractDemandConflictWarning(conflictRecord);
    assert.ok(warning !== null, 'Warning should not be null');
    assert.ok(warning.length > 0);
    assert.ok(warning.includes("200"));
    assert.ok(warning.includes("150"));
  });

  test("Review override scenario: Engineer adjustments", () => {
    const reviewRecord = createMockRecord({
      billAnalysis: { contractDemandKva: 200 },
      assumptions: { dodPercent: 80, installedCostPerKwh: 18000 },
      review: {
        assumptions_override: {
          dodPercent: 85,
          installedCostPerKwh: 17894,
        },
      },
    });

    // Assumptions with review override
    const assumptions = resolveActiveAssumptions(reviewRecord);
    assert.strictEqual(assumptions.dodPercent, 85); // From review
    assert.strictEqual(assumptions.installedCostPerKwh, 17894); // From review
    assert.strictEqual(assumptions.roundTripEfficiency, DEFAULT_ASSUMPTIONS.roundTripEfficiency); // From default
  });

  test("Empty record scenario: All fallbacks", () => {
    const emptyRecord = createMockRecord();

    const contractDemand = resolveContractDemandKva(emptyRecord);
    assert.strictEqual(contractDemand, 0);

    const sanctionedLoad = resolveSanctionedLoadKw(emptyRecord);
    assert.strictEqual(sanctionedLoad, null);

    const powerFactor = resolvePowerFactor(emptyRecord);
    assert.strictEqual(powerFactor, 0.80);

    const assumptions = resolveActiveAssumptions(emptyRecord);
    assert.deepStrictEqual(assumptions, DEFAULT_ASSUMPTIONS);

    const hasConflict = hasContractDemandConflict(emptyRecord);
    assert.strictEqual(hasConflict, false);
  });
});
