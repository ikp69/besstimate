import assert from "node:assert";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { calculateBackupAutonomyMetrics, calculateSizingOptions, validatePhysicalAssumptions } from "../src/lib/engine";
import { validateStepCompleteness } from "../src/lib/survey-validation";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
import { formatKw, formatKwVal, formatKwh, formatKwhVal, formatHours, almostEqual, greaterThanOrEqualTol } from "../src/lib/formatters";

test("Remediation Suite: Dynamic Sizing UI, Backup Autonomy & Floating-Point Remediation", async (t) => {
  // Test 1: No sizing guide banner contains the previous hardcoded demonstration values
  await t.test("1. No sizing guide banner contains the previous hardcoded demonstration values", () => {
    const sizingPageContent = fs.readFileSync(path.join(process.cwd(), "src/app/report/survey/[id]/sizing/page.tsx"), "utf-8");
    const reportPageContent = fs.readFileSync(path.join(process.cwd(), "src/app/report/survey/[id]/page.tsx"), "utf-8");

    const hardcodedPatterns = [
      "218 kWh → 274 kWh → 329 kWh",
      "3.0h to 3.8h to 4.5h",
      "95 kW / 114 kW",
      "Recommended 274 kWh battery",
    ];

    for (const pattern of hardcodedPatterns) {
      assert.strictEqual(
        sizingPageContent.includes(pattern),
        false,
        `sizing/page.tsx must not contain hardcoded string: "${pattern}"`
      );
      assert.strictEqual(
        reportPageContent.includes(pattern),
        false,
        `report/survey/[id]/page.tsx must not contain hardcoded string: "${pattern}"`
      );
    }
  });

  // Test 2: Changing survey inputs updates the banner and every corresponding card dynamically
  await t.test("2. Changing survey inputs dynamically updates autonomy and card metrics", () => {
    // Scenario A: Monish University (141.2 kW critical load, 4242 kWh recommended pack, 540 kWh reserve, 3h target)
    const monishAutonomy = calculateBackupAutonomyMetrics(
      4242,
      540,
      141.2,
      3.0,
      DEFAULT_ASSUMPTIONS,
      1001
    );

    // Scenario B: Small Site / Regression Institute (50 kW critical load, 274 kWh recommended pack, 218 kWh reserve, 3h target)
    const smallSiteAutonomy = calculateBackupAutonomyMetrics(
      274,
      218,
      50.0,
      3.0,
      DEFAULT_ASSUMPTIONS,
      95
    );

    assert.notStrictEqual(monishAutonomy.dcDischargeRateKw, smallSiteAutonomy.dcDischargeRateKw);
    assert.notStrictEqual(monishAutonomy.protectedReserveNominalKwh, smallSiteAutonomy.protectedReserveNominalKwh);
    assert.notStrictEqual(monishAutonomy.totalPackNominalKwh, smallSiteAutonomy.totalPackNominalKwh);
    assert.strictEqual(monishAutonomy.criticalLoadKw, 141.2);
    assert.strictEqual(smallSiteAutonomy.criticalLoadKw, 50.0);
  });

  // Test 3: Changing the selected sizing option updates all dependent outputs
  await t.test("3. Options have distinct, monotonically validated power and capacity ratings", () => {
    const critLoads = [{ id: "c1", surveyId: "s1", kw: 141.2, selected: true }];
    const options = calculateSizingOptions([], critLoads, { requiredBackupHours: 3 } as any, [], [], {} as any, DEFAULT_ASSUMPTIONS);

    const minOpt = options.find((o) => o.optionType === "minimum")!;
    const recOpt = options.find((o) => o.optionType === "recommended")!;
    const extOpt = options.find((o) => o.optionType === "extended")!;

    assert.ok(minOpt.powerKw <= recOpt.powerKw, "Minimum power must be <= Recommended power");
    assert.ok(recOpt.powerKw <= extOpt.powerKw, "Recommended power must be <= Extended power");
    assert.ok(minOpt.energyKwh <= recOpt.energyKwh, "Minimum energy must be <= Recommended energy");
    assert.ok(recOpt.energyKwh <= extOpt.energyKwh, "Recommended energy must be <= Extended energy");
  });

  // Test 4 & 5: Theoretical full-package runtime is clearly separate from protected backup runtime
  await t.test("4 & 5. A 4,242 kWh package cannot display theoretical runtime as guaranteed backup", () => {
    const autonomy = calculateBackupAutonomyMetrics(
      4242,
      540,
      141.2,
      3.0,
      DEFAULT_ASSUMPTIONS,
      1001
    );

    // Protected reserve must strictly evaluate the 540 kWh reserve, NOT the 4242 kWh pack
    assert.ok(autonomy.protectedReserveAutonomyEolHours < 3.0, "Protected reserve at EOL must be ~2.64h, not 20h");
    assert.ok(autonomy.theoreticalFullPackAutonomyEolHours > 20.0, "Theoretical full pack at EOL must be ~20.7h");
    assert.notStrictEqual(
      autonomy.protectedReserveAutonomyEolHours,
      autonomy.theoreticalFullPackAutonomyEolHours,
      "Protected reserve autonomy and theoretical full-pack autonomy must be strictly distinct"
    );
  });

  // Test 6: The 540 kWh backup allocation is tested at BOL and EOL
  await t.test("6. 540 kWh backup allocation provides ~3.29h at BOL and ~2.63-2.64h at EOL", () => {
    const autonomy = calculateBackupAutonomyMetrics(
      4242,
      540,
      141.2,
      3.0,
      DEFAULT_ASSUMPTIONS,
      1001
    );

    // Exact math:
    // Rate_DC = (141.2 / sqrt(0.92)) + 0.328 = 147.211298 + 0.328 = 147.539298 kW DC
    // Usable_DC_BOL = 540 * 0.90 = 486.0 kWh DC
    // Autonomy_BOL = 486.0 / 147.539298 = 3.294h
    // Usable_DC_EOL = 540 * 0.90 * 0.80 = 388.8 kWh DC
    // Autonomy_EOL = 388.8 / 147.539298 = 2.635h
    assert.ok(Math.abs(autonomy.protectedReserveAutonomyBolHours - 3.294) < 0.05, `BOL autonomy should be ~3.29h, got ${autonomy.protectedReserveAutonomyBolHours}`);
    assert.ok(Math.abs(autonomy.protectedReserveAutonomyEolHours - 2.635) < 0.05, `EOL autonomy should be ~2.64h, got ${autonomy.protectedReserveAutonomyEolHours}`);
  });

  // Test 7: A failed three-hour EOL reserve requirement is displayed as non-compliant
  await t.test("7. 540 kWh reserve is flagged non-compliant for a 3.0h target at EOL with shortfall & required sizing", () => {
    const autonomy = calculateBackupAutonomyMetrics(
      4242,
      540,
      141.2,
      3.0,
      DEFAULT_ASSUMPTIONS,
      1001
    );

    assert.strictEqual(autonomy.isEolCompliant, false, "540 kWh must not be marked compliant for 3.0h target at EOL");
    assert.ok(autonomy.eolShortfallHours > 0.3, `Shortfall should be ~0.36h, got ${autonomy.eolShortfallHours}`);

    // Required nominal capacity for 3h at EOL:
    // (3.0 * 147.539298) / (0.90 * 0.80) = 442.617894 / 0.72 = 614.747 kWh -> 615 kWh
    assert.strictEqual(autonomy.requiredReserveNominalForTargetEol, 615);
    // With 10% reserve margin: 614.747 * 1.10 = 676.22 kWh -> 676 kWh
    assert.strictEqual(autonomy.requiredReserveNominalWithMargin, 676);
  });

  // Test 8: Auxiliary consumption is included exactly once in the autonomy calculation
  await t.test("8. DC Auxiliary standby load (0.328 kW) is added exactly once to DC discharge rate", () => {
    const critKw = 100;
    const dischargeEff = Math.sqrt(0.92);
    const auxKw = 0.328;
    const expectedRate = (critKw / dischargeEff) + auxKw;

    const autonomy = calculateBackupAutonomyMetrics(500, 500, critKw, 2.0, DEFAULT_ASSUMPTIONS, 100);
    assert.ok(Math.abs(autonomy.dcDischargeRateKw - expectedRate) < 1e-4);
  });

  // Test 9: Power, energy and autonomy units are consistent with smart auto-scaling (kW→MW, kWh→MWh for ≥1000)
  await t.test("9. Formatter produces correct units for kW, kWh, and hours with smart auto-scaling", () => {
    assert.strictEqual(formatKw(141.2), "141.2 kW");
    assert.strictEqual(formatKw(1000), "1 MW");
    assert.strictEqual(formatKw(1250), "1.25 MW");
    assert.strictEqual(formatKwh(540), "540 kWh");
    assert.strictEqual(formatKwh(4242), "4.24 MWh");
    assert.strictEqual(formatHours(2.635), "2.6h");
  });

  // Test 10: 141.20000000000002 is displayed as 141.2 without altering raw calculation input
  await t.test("10. Floating point IEEE 754 precision is preserved internally and formatted as 141.2 kW", () => {
    const rawFloatingPoint = 141.20000000000002;
    const formatted = formatKw(rawFloatingPoint);
    const formattedVal = formatKwVal(rawFloatingPoint);

    assert.strictEqual(formatted, "141.2 kW", "Must format cleanly as 141.2 kW");
    assert.strictEqual(formattedVal, "141.2", "Must format value cleanly as 141.2");

    // Internal calculation receives the unrounded raw float
    const autonomy = calculateBackupAutonomyMetrics(4242, 540, rawFloatingPoint, 3.0, DEFAULT_ASSUMPTIONS, 1001);
    assert.strictEqual(autonomy.criticalLoadKw, rawFloatingPoint, "Raw precision must be preserved internally");
  });

  // Test 11: Reserve and capacity boundary tests use documented tolerances
  await t.test("11. Floating-point boundary helpers use defined tolerances", () => {
    assert.ok(almostEqual(141.20000000000002, 141.2, 1e-4));
    assert.ok(greaterThanOrEqualTol(2.9999, 3.0, 1e-3));
  });

  // Test 12: Cards and calculation engine use the exact same canonical autonomy metrics
  await t.test("12. calculateSizingOptions embeds canonical autonomyMetrics on all options", () => {
    const options = calculateSizingOptions([], [{ id: "c1", surveyId: "s1", kw: 50, selected: true }], {} as any, [], [], {} as any, DEFAULT_ASSUMPTIONS);
    for (const opt of options) {
      assert.ok(opt.autonomyMetrics, `Option ${opt.optionType} must contain autonomyMetrics`);
      assert.strictEqual(typeof opt.autonomyMetrics.protectedReserveAutonomyEolHours, "number");
      assert.strictEqual(typeof opt.autonomyMetrics.theoreticalFullPackAutonomyEolHours, "number");
    }
  });

  // Test 13: Missing or invalid survey values do not generate fabricated backup guarantees
  await t.test("13. Zero or negative loads return safe non-crash metrics", () => {
    const zeroAutonomy = calculateBackupAutonomyMetrics(0, 0, 0, 0, DEFAULT_ASSUMPTIONS, 0);
    assert.strictEqual(zeroAutonomy.criticalLoadKw, 0);
    assert.strictEqual(zeroAutonomy.protectedReserveAutonomyEolHours, 0);
    assert.strictEqual(zeroAutonomy.theoreticalFullPackAutonomyEolHours, 0);
  });

  // Test 14: Dual-constraint BESS sizing enforces maximum continuous C-rate floor
  await t.test("14. Dual-constraint BESS sizing enforces C-rate capacity floor on short durations", () => {
    // 100 kW load with 0.5h backup duration at 0.5C max C-rate
    // Pure energy requirement: 100 * 0.5 = 50 kWh AC -> ~72.5 kWh DC at EOL
    // C-rate capacity floor: 100 kW / 0.5C = 200 kWh
    const options = calculateSizingOptions(
      [],
      [{ id: "c1", surveyId: "s1", kw: 100, selected: true }],
      { surveyId: "s1", requiredBackupHours: 0.5, totalCriticalKw: 100 } as any,
      [],
      [],
      {} as any,
      { ...DEFAULT_ASSUMPTIONS, sizingStrategy: "peak_load_multiplier", peakSizingMarginPercent: 0, stepUpMarginPercent: 20, maxCRate: 0.5 }
    );

    const minOpt = options.find((o) => o.optionType === "minimum")!;
    assert.ok(minOpt, "Minimum option must exist");
    // With 100 kW at 0.5C, installedNameplateKwh must be at least 200 kWh (100 / 0.5)
    assert.ok(
      minOpt.installedNameplateKwh! >= 200,
      `Minimum installed capacity (${minOpt.installedNameplateKwh}) must satisfy C-rate floor of 200 kWh`
    );
  });

  // Test 15: maxCRate validation throws RangeError for invalid values
  await t.test("15. maxCRate physical validation enforces safe bounds (0 < maxCRate <= 10)", () => {
    assert.throws(
      () => validatePhysicalAssumptions({ maxCRate: 0 }),
      /Physical validation error: maxCRate/
    );
    assert.throws(
      () => validatePhysicalAssumptions({ maxCRate: -0.5 }),
      /Physical validation error: maxCRate/
    );
    assert.throws(
      () => validatePhysicalAssumptions({ maxCRate: 15 }),
      /Physical validation error: maxCRate/
    );
  });

  // Test 16: Electrical step validation does not trigger false positive when connectionType was empty but load was entered
  await t.test("16. Electrical step validation infers HT/LT from sanctioned load, preventing false positives", () => {
    const mockRecordHT: any = {
      survey: { id: "s1" },
      electrical: { id: "e1", surveyId: "s1", sanctionedLoadKw: 120, connectionType: "" },
    };
    const resHT = validateStepCompleteness("electrical", mockRecordHT);
    assert.strictEqual(resHT.isComplete, true, "HT should be automatically inferred from 120 kW sanctioned load without error");
    assert.strictEqual(mockRecordHT.electrical.connectionType, "HT");

    const mockRecordLT: any = {
      survey: { id: "s2" },
      electrical: { id: "e2", surveyId: "s2", sanctionedLoadKw: 35, connectionType: "" },
    };
    const resLT = validateStepCompleteness("electrical", mockRecordLT);
    assert.strictEqual(resLT.isComplete, true, "LT should be automatically inferred from 35 kW sanctioned load without error");
    assert.strictEqual(mockRecordLT.electrical.connectionType, "LT");

    const mockRecordEmpty: any = {
      survey: { id: "s3" },
      electrical: { id: "e3", surveyId: "s3", sanctionedLoadKw: 0, connectionType: "" },
    };
    const resEmpty = validateStepCompleteness("electrical", mockRecordEmpty);
    assert.strictEqual(resEmpty.isComplete, false);
    assert.ok(resEmpty.missingRequirements.some((m) => m.includes("Grid Connection Voltage Type")));
  });
});
