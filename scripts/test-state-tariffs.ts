import test from "node:test";
import assert from "node:assert";
import {
  getAllStates,
  getStateTariffs,
  getTariffPreset,
  convertPresetToTariffConfig,
  calculateTodArbitrageSpread,
  registerStateTariff,
  type StateTariffDefinition,
} from "../src/lib/tariffs";

test("Indian State Tariff Presets Architecture Test Suite", async (t) => {
  await t.test("1. Registry initializes with multiple Indian states", () => {
    const states = getAllStates();
    assert.ok(states.length >= 6, `Expected at least 6 states, got ${states.length}`);
    const up = states.find((s) => s.stateId === "uttar-pradesh");
    assert.ok(up, "Uttar Pradesh must be in the registry");
    assert.strictEqual(up?.stateName, "Uttar Pradesh");
    assert.ok(up!.presetCount >= 8, `UP should have at least 8 presets, got ${up?.presetCount}`);

    const mh = states.find((s) => s.stateId === "maharashtra");
    assert.ok(mh, "Maharashtra must be in the registry");
  });

  await t.test("2. Uttar Pradesh FY 2026-27 UPPCL tariffs adhere to official order", () => {
    const upDef = getStateTariffs("uttar-pradesh");
    assert.ok(upDef, "UP definition exists");
    assert.strictEqual(upDef?.effectiveYear, "FY 2026-27");

    // HV-1 (a) Private University / Commercial Bulk (11 kV)
    const hv1 = upDef?.presets.find((p) => p.id === "UPPCL_HV1_A_11KV");
    assert.ok(hv1, "HV-1 (a) 11kV preset must exist");
    assert.strictEqual(hv1?.fixedDemandCharge, 430, "HV-1 demand charge must be ₹430/kVA/mo");
    assert.strictEqual(hv1?.energyCharge, 8.32, "HV-1 energy charge must be ₹8.32/kVAh");
    assert.strictEqual(hv1?.billingBasis, "kVAh");
    assert.strictEqual(hv1?.todApplicable, true);

    // Test ToD calculation
    const arbitrage = calculateTodArbitrageSpread(hv1!);
    assert.strictEqual(arbitrage.offPeakRate, 7.07, "Winter off-peak rate should be ₹7.07");
    assert.strictEqual(arbitrage.peakRate, 9.57, "Winter peak rate should be ₹9.57");
    assert.strictEqual(arbitrage.deltaPerKwh, 2.5, "Arbitrage spread should be ₹2.50/kVAh");

    // LMV-11 (3) EV Charging & BaaS (HT)
    const baas = upDef?.presets.find((p) => p.id === "UPPCL_LMV11_BAAS_HT");
    assert.ok(baas, "LMV-11 BaaS preset must exist");
    assert.strictEqual(baas?.fixedDemandCharge, 0, "Demand charge must be waived (₹0) for BaaS");
    assert.strictEqual(baas?.energyCharge, 7.30, "Base energy rate must be ₹7.30/kWh");
  });

  await t.test("3. convertPresetToTariffConfig formats payload for direct injection into BESStimate", () => {
    const preset = getTariffPreset("UPPCL_HV1_A_11KV");
    assert.ok(preset, "Preset found");

    const converted = convertPresetToTariffConfig(preset!, { id: "tar-test", surveyId: "srv-001" });
    assert.strictEqual(converted.demandChargePerKvaMonth, 430);
    assert.strictEqual(converted.energyChargePerKwh, 8.32);
    assert.strictEqual(converted.todEnabled, true);
    assert.strictEqual(converted.state, "uttar-pradesh");
    assert.ok(converted.todSlabs && converted.todSlabs.length >= 3);
    assert.strictEqual(converted.todSlabs[0].ratePerKwh, 7.07);
  });

  await t.test("4. Architecture allows dynamic addition of new Indian states as data arrives", () => {
    const newRajasthan: StateTariffDefinition = {
      stateId: "rajasthan",
      stateName: "Rajasthan",
      regulatoryCommission: "RERC",
      effectiveYear: "FY 2026-27",
      officialGazetteReference: "RERC Tariff Order for JVVNL / AVVNL / JdVVNL",
      discoms: ["Jaipur Vidyut Vitran Nigam Ltd (JVVNL)"],
      presets: [
        {
          id: "JVVNL_HT_COMM",
          stateId: "rajasthan",
          stateName: "Rajasthan",
          discomName: "JVVNL",
          categoryCode: "HT-Commercial",
          title: "Commercial & Educational HT (11 kV)",
          shortDescription: "Private Universities in Jaipur/Kota",
          targetSector: "university_private",
          voltageGrade: "HT (11 kV)",
          billingBasis: "kVAh",
          fixedDemandCharge: 390,
          fixedDemandUnit: "INR/kVA/month",
          energyCharge: 7.95,
          energyUnit: "INR/kVAh",
          todApplicable: true,
          defaultSeason: "Standard",
          seasonalWindows: [],
          defaultTodSlabs: [
            { name: "Night Off-Peak", startHour: 23, endHour: 6, ratePerKwh: 6.95 },
            { name: "Normal", startHour: 6, endHour: 18, ratePerKwh: 7.95 },
            { name: "Peak", startHour: 18, endHour: 23, ratePerKwh: 9.15 },
          ],
          regulatoryCommission: "RERC",
          orderReference: "RERC Schedule",
        },
      ],
    };

    registerStateTariff(newRajasthan);

    const states = getAllStates();
    const raj = states.find((s) => s.stateId === "rajasthan");
    assert.ok(raj, "Rajasthan dynamically registered");
    const foundPreset = getTariffPreset("JVVNL_HT_COMM");
    assert.ok(foundPreset, "New state preset immediately retrievable");
    assert.strictEqual(foundPreset?.energyCharge, 7.95);
  });
});
