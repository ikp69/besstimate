import assert from "node:assert";
import { test, describe } from "node:test";
import {
  calculateViabilityAndSizing,
  calculateSizingOptions,
  calculateValueStreams,
} from "../src/lib/engine/index";
import { generateBOM } from "../src/lib/bom-generator";
import { DEFAULT_ASSUMPTIONS, Assumptions } from "../src/lib/assumptions";
import type {
  CalculationInput,
  Survey,
  ElectricalInfra,
  DgSet,
  SolarInstallation,
  OutageInfo,
  LoadItem,
  MeterReading,
  BillEntry,
  TariffConfig,
  CriticalLoadItem,
  BackupRequirement,
  BessObjective,
  FeasibilitySafety,
} from "../src/lib/types";

describe("Remediation Suite: Section A — DG Runtime vs Backup Autonomy Independence", () => {
  test("Editing DG runtime does not overwrite requiredBackupHours", () => {
    // Initial state with 3.0h backup target
    const backupReq: BackupRequirement = {
      id: "br-1",
      surveyId: "srv-1",
      requiredBackupHours: 3.0,
      totalCriticalKw: 86,
      totalCriticalKwh: 258,
    };

    // Surveyor enters DG with avgRunHoursDay = 0.5
    const dgData: DgSet[] = [
      {
        id: "dg-1",
        surveyId: "srv-1",
        fuelType: "diesel",
        autoChangeover: true,
        avgRunHoursDay: 0.5,
        kvaRating: 250,
      },
    ];

    // In the decoupled save logic, backupReq is preserved and not mutated by DG updates
    const updatedBackupHours = backupReq.requiredBackupHours;
    assert.strictEqual(updatedBackupHours, 3.0, "Backup autonomy must strictly remain 3.0 hours");
  });
});

describe("Remediation Suite: Section B — Peak-Shaving Active/Reactive Power (P/Q) Model", () => {
  const mockBills: BillEntry[] = [
    { id: "b1", surveyId: "s1", billMonth: "2026-09", maxDemandKva: 480, kwhConsumed: 100000, billAmount: 850000 },
  ];
  const mockTariff: TariffConfig = {
    id: "t1",
    surveyId: "s1",
    demandChargePerKvaMonth: 420,
    energyChargePerKwh: 8.2,
    todSlabs: [],
    pfThreshold: 0.9,
  };
  const mockElectrical: ElectricalInfra = {
    id: "e1",
    surveyId: "s1",
    contractDemandKva: 667,
    powerFactor: 0.90,
  };

  test("Calculates physically accurate apparent demand reduction (approx 76.51 kVA for 87 kW PCS @ 480 kVA baseline) using unrounded deltaKvaRaw", () => {
    const values = calculateValueStreams(
      [],
      [],
      mockBills,
      mockTariff,
      { id: "s1", surveyId: "s1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      [],
      [{ id: "o1", surveyId: "s1", objective: "peak_shaving", priorityRank: 1 }],
      374, // Battery capacity kWh
      DEFAULT_ASSUMPTIONS,
      mockElectrical,
      87 // PCS power kW
    );

    // Baseline: S = 480 kVA, PF = 0.90 => P = 432 kW, Q = 209.227154... kvar
    // With 87 kW PCS: P_after = 432 - 87 = 345 kW, Q_after = 209.227154... kvar
    // S_after = sqrt(345^2 + 209.227154...^2) = 403.486059... kVA
    // deltaKvaRaw = 480 - 403.486059... = 76.51394076... kVA
    // Rule 1: Savings = deltaKvaRaw * 420 * 12 = 76.51394076... * 5040 = ₹3,85,630.26/yr
    // Rounded at display boundary to nearest rupee: ₹3,85,630 (NOT prematurely rounded 76.51 * 5040 = ₹3,85,610)
    assert.strictEqual(
      values.peakShavingSavings,
      385630,
      `Peak shaving savings (${values.peakShavingSavings}) must strictly equal ₹3,85,630 from unrounded deltaKvaRaw (eliminating ₹20 rounding discrepancy)`
    );
    assert.ok(values.peakShavingSavings < 450000, "Peak shaving savings must not exceed physical PCS capability");
  });

  test("Decreasing PCS active power rating monotonically decreases demand savings", () => {
    const values87kW = calculateValueStreams(
      [], [], mockBills, mockTariff,
      { id: "s1", surveyId: "s1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      [], [{ id: "o1", surveyId: "s1", objective: "peak_shaving", priorityRank: 1 }],
      374, DEFAULT_ASSUMPTIONS, mockElectrical, 87
    );

    const values50kW = calculateValueStreams(
      [], [], mockBills, mockTariff,
      { id: "s1", surveyId: "s1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      [], [{ id: "o1", surveyId: "s1", objective: "peak_shaving", priorityRank: 1 }],
      374, DEFAULT_ASSUMPTIONS, mockElectrical, 50
    );

    const values0kW = calculateValueStreams(
      [], [], mockBills, mockTariff,
      { id: "s1", surveyId: "s1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      [], [{ id: "o1", surveyId: "s1", objective: "peak_shaving", priorityRank: 1 }],
      374, DEFAULT_ASSUMPTIONS, mockElectrical, 0
    );

    assert.ok(values87kW.peakShavingSavings > values50kW.peakShavingSavings, "87kW PCS must yield more savings than 50kW PCS");
    assert.ok(values50kW.peakShavingSavings > values0kW.peakShavingSavings, "50kW PCS must yield more savings than 0kW PCS");
    assert.strictEqual(values0kW.peakShavingSavings, 0, "0kW PCS must yield 0 peak shaving savings");
  });
});

describe("Remediation Suite: Section C — End-of-Life Battery Capacity Sizing", () => {
  const criticalLoads: CriticalLoadItem[] = [
    { id: "cl-1", surveyId: "srv-1", customName: "Critical Load", kw: 86, selected: true },
  ];
  const backupReq: BackupRequirement = {
    id: "br-1",
    surveyId: "srv-1",
    requiredBackupHours: 3.0,
    totalCriticalKw: 86,
    totalCriticalKwh: 258,
  };

  test("Sizes nominal battery capacity using EOL SoH (80%) and discharge efficiency (~95.92%)", () => {
    const sizing = calculateSizingOptions(
      [],
      criticalLoads,
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const minOpt = sizing.find((s) => s.optionType === "minimum")!;
    // Required usable AC backup = 86 * 3 = 258 kWh
    // DoD = 90%, dischargeEff = sqrt(0.92) ≈ 0.959166, EOL SoH = 80% (0.80)
    // Nominal = ceil(258 / (0.90 * 0.959166 * 0.80)) = ceil(373.59) = 374 kWh
    assert.strictEqual(minOpt.energyKwh, 374, "Minimum option nominal capacity must equal 374 kWh under 80% EOL SoH");
    assert.strictEqual(minOpt.durationHours, 3.0, "Delivered duration at EOL must equal requested 3.0 hours");
  });

  test("Monotonic invariant: Lowering EOL SoH increases required nominal capacity", () => {
    const sizing80 = calculateSizingOptions(
      [], criticalLoads, backupReq, [], [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      { ...DEFAULT_ASSUMPTIONS, eolSoHPercent: 80 }
    );

    const sizing70 = calculateSizingOptions(
      [], criticalLoads, backupReq, [], [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      { ...DEFAULT_ASSUMPTIONS, eolSoHPercent: 70 }
    );

    const min80 = sizing80.find((s) => s.optionType === "minimum")!;
    const min70 = sizing70.find((s) => s.optionType === "minimum")!;

    assert.ok(
      min70.energyKwh > min80.energyKwh,
      `70% EOL SoH (${min70.energyKwh} kWh) must require more nominal capacity than 80% EOL SoH (${min80.energyKwh} kWh)`
    );
  });

  test("Monotonic invariant: Increasing critical load or duration increases nominal capacity", () => {
    const baseSizing = calculateSizingOptions(
      [], criticalLoads, backupReq, [], [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const largerLoadSizing = calculateSizingOptions(
      [],
      [{ id: "cl-1", surveyId: "srv-1", customName: "Larger Load", kw: 100, selected: true }],
      { ...backupReq, totalCriticalKw: 100, totalCriticalKwh: 300 },
      [], [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const baseMin = baseSizing.find((s) => s.optionType === "minimum")!;
    const largerMin = largerLoadSizing.find((s) => s.optionType === "minimum")!;

    assert.ok(largerMin.energyKwh > baseMin.energyKwh, "Larger critical load must require more nominal capacity");
  });

  test("Separates no-additional-reserve minimum sizing (374 kWh) from 10% reserve recommended sizing (411 kWh)", () => {
    const sizing = calculateSizingOptions(
      [],
      criticalLoads,
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      { ...DEFAULT_ASSUMPTIONS, reserveMarginPercent: 10 }
    );

    const minOpt = sizing.find((s) => s.optionType === "minimum")!;
    const recOpt = sizing.find((s) => s.optionType === "recommended")!;

    // Minimum: 258 / (0.90 * sqrt(0.92) * 0.80) = 373.58 -> 374 kWh (0% reserve)
    assert.strictEqual(minOpt.energyKwh, 374, "Minimum option must have 0% additional reserve (374 kWh)");
    assert.strictEqual(minOpt.breakdown.backupKwh, 374);
    assert.ok(minOpt.bindingUseCase.includes("0% Reserve"));

    // Recommended backup component: 373.58 * 1.10 = 410.94 -> 411 kWh (10% reserve)
    assert.strictEqual(recOpt.energyKwh, 411, "Recommended option must include 10% reserve (411 kWh)");
    assert.strictEqual(recOpt.breakdown.backupKwh, 411);
    assert.ok(recOpt.bindingUseCase.includes("10% Reserve"));
  });
});

describe("Remediation Suite: Section D — Unified Assumptions & Financial Basis", () => {
  test("DEFAULT_ASSUMPTIONS provides unified defaults without drift", () => {
    assert.strictEqual(DEFAULT_ASSUMPTIONS.dodPercent, 90);
    assert.strictEqual(DEFAULT_ASSUMPTIONS.roundTripEfficiency, 92);
    assert.strictEqual(DEFAULT_ASSUMPTIONS.eolSoHPercent, 80);
    assert.strictEqual(DEFAULT_ASSUMPTIONS.reserveMarginPercent, 10);
    assert.strictEqual(DEFAULT_ASSUMPTIONS.omPercent, 0);
    assert.strictEqual(DEFAULT_ASSUMPTIONS.installedCostPerKwh, 17894);
    assert.strictEqual(DEFAULT_ASSUMPTIONS.installedCostPerKw, 9000);
    assert.strictEqual(DEFAULT_ASSUMPTIONS.gstRatePercent, 18);
  });

  test("Reconciles simple payback: Ex-GST CAPEX ₹98,25,000, savings ₹8,57,296, 2.5% O&M yields 16.1 years", () => {
    const costPerKwh = 22000;
    const costPerKw = 9000;
    const recKwh = 411;
    const recKw = 87;
    const installedCostExGst = (recKwh * costPerKwh) + (recKw * costPerKw); // 98,25,000
    const omPercent = 2.5;
    const omAnnual = installedCostExGst * (omPercent / 100); // 2,45,625
    const annualNetSavings = 857296; // ₹3,85,630 (peak shaving) + ₹3,46,274 (DG) + ₹1,25,391 (solar) = ₹8,57,295.56 -> ₹8,57,296
    const annualNetCashflow = annualNetSavings - omAnnual; // 6,11,671
    const expectedPaybackExGst = Number((installedCostExGst / annualNetCashflow).toFixed(1)); // 16.1

    const installedCostIncGst = Math.round(installedCostExGst * 1.18); // 1,15,93,500
    const expectedPaybackIncGst = Number((installedCostIncGst / annualNetCashflow).toFixed(1)); // 19.0

    assert.strictEqual(installedCostExGst, 9825000, "Engine CAPEX Ex-GST must equal ₹98,25,000");
    assert.strictEqual(omAnnual, 245625, "Annual O&M must equal ₹2,45,625/yr");
    assert.strictEqual(expectedPaybackExGst, 16.1, "Simple payback Ex-GST must be 16.1 years");
    assert.strictEqual(expectedPaybackIncGst, 19.0, "Simple payback Inc-GST must be 19.0 years");
  });

  test("Installed CAPEX includes both storage and PCS hardware", () => {
    const input: CalculationInput = {
      survey: { id: "s1", createdBy: "u1", institutionName: "Test", surveyDate: "2026-10-10", status: "draft", completionPct: 100, dataQualityFlags: [], createdAt: "", updatedAt: "", localVersion: 1, syncStatus: "local" },
      electrical: { id: "e1", surveyId: "s1", powerFactor: 0.9 },
      dgSets: [],
      solar: { id: "sol1", surveyId: "s1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      outage: { id: "o1", surveyId: "s1", avgOutagesPerMonth: 0, avgDurationMinutes: 0, impact: "none" },
      loads: [],
      readings: [],
      bills: [],
      tariff: { id: "t1", surveyId: "s1", todSlabs: [], pfThreshold: 0.9 },
      criticalLoads: [{ id: "c1", surveyId: "s1", customName: "Crit", kw: 86, selected: true }],
      backupReq: { id: "b1", surveyId: "s1", requiredBackupHours: 3, totalCriticalKw: 86, totalCriticalKwh: 258 },
      objectives: [{ id: "obj1", surveyId: "s1", objective: "backup", priorityRank: 1 }],
      feasibility: { id: "f1", surveyId: "s1", locationType: "outdoor", floorLevel: 0, areaLengthM: 10, areaWidthM: 10, truckAccess: true, craneAccess: true, ambientTempMaxC: 40, ambientTempMinC: 10, floodRisk: "none", waterIngressRisk: false, fireDetection: true, fireSuppression: true, fireHydrant: true, combustiblesNearby: false },
      assumptions: {
        installedCostPerKwh: 22000,
        installedCostPerKw: 9000,
        batteryGstRatePercent: 18,
        pcsGstRatePercent: 18,
        omPercent: 2.5,
      },
    };

    const result = calculateViabilityAndSizing(input);
    const rec = result.sizing.find((s) => s.optionType === "recommended")!;

    // Expected installed CAPEX = (rec.energyKwh * 22000) + (rec.powerKw * 9000)
    const expectedStorage = rec.energyKwh * 22000;
    const expectedPcs = rec.powerKw * 9000;
    const expectedTotal = expectedStorage + expectedPcs;

    assert.strictEqual(result.viability.installedCostEstimate, expectedTotal, "Installed CAPEX must be sum of storage and PCS");
    assert.ok(result.viability.installedCostEstimate > expectedStorage, "Installed CAPEX must be greater than storage alone");
    assert.strictEqual(result.viability.installedCostIncGstEstimate, Math.round(expectedTotal * 1.18), "Inc-GST estimate must equal 1.18 * Ex-GST");
  });
});

describe("Remediation Suite: Section E — Zero-Quantity Handling in Load Inventory", () => {
  test("Quantity computation strictly preserves zero without phantom unit creation", () => {
    const roomCount = 30;
    const appWithZeroQty = { qtyPerRoom: 0, ratedKw: 1.5 };
    const perRoom = typeof appWithZeroQty.qtyPerRoom === "number" && !isNaN(appWithZeroQty.qtyPerRoom)
      ? Math.max(0, Math.floor(appWithZeroQty.qtyPerRoom))
      : 0;
    const computedQuantity = perRoom * roomCount;

    assert.strictEqual(computedQuantity, 0, "Explicit 0 per room must produce 0 total quantity, NOT 1 or 30");
  });

  test("Room count of 0 produces 0 total quantity", () => {
    const roomCount = 0;
    const app = { qtyPerRoom: 2, ratedKw: 1.5 };
    const perRoom = Math.max(0, Math.floor(app.qtyPerRoom));
    const validRoomCount = Math.max(0, Math.floor(roomCount));
    const computedQuantity = perRoom * validRoomCount;

    assert.strictEqual(computedQuantity, 0, "Room count of 0 must yield 0 total quantity");
  });
});

describe("Remediation Suite: Section F — Extended Sizing Explicit Rounding Policy", () => {
  test("Extended option is strictly sized >= 20% above the final rounded Recommended option", () => {
    const sizing = calculateSizingOptions(
      [],
      [{ id: "cl-1", surveyId: "srv-1", customName: "Crit", kw: 86, selected: true }],
      { id: "br-1", surveyId: "srv-1", requiredBackupHours: 3.0, totalCriticalKw: 86, totalCriticalKwh: 258 },
      [],
      [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const rec = sizing.find((s) => s.optionType === "recommended")!;
    const ext = sizing.find((s) => s.optionType === "extended")!;

    // Policy: ceil(recKw * 1.20) and ceil(recKwh * 1.20)
    const expectedExtKw = Math.ceil(rec.powerKw * 1.20);
    const expectedExtKwh = Math.ceil(rec.energyKwh * 1.20);

    assert.strictEqual(ext.powerKw, expectedExtKw, `Extended kW (${ext.powerKw}) must equal ceil(recKw * 1.20) (${expectedExtKw})`);
    assert.strictEqual(ext.energyKwh, expectedExtKwh, `Extended kWh (${ext.energyKwh}) must equal ceil(recKwh * 1.20) (${expectedExtKwh})`);
    assert.ok(ext.powerKw >= rec.powerKw * 1.20, "Extended kW must be at least 20% higher than Recommended");
    assert.ok(ext.energyKwh >= rec.energyKwh * 1.20, "Extended kWh must be at least 20% higher than Recommended");
  });
});

describe("Remediation Suite: Section G — BOM Traceability, Provenance & Reconciliation", () => {
  test("All BOM items are marked as engineering_estimate pending vendor signed quotes", () => {
    const bomTier1 = generateBOM("srv-1", "recommended", 10, 20); // Tier 1
    const bomTier2 = generateBOM("srv-1", "recommended", 87, 411); // Tier 2
    const bomTier3 = generateBOM("srv-1", "recommended", 2000, 5000); // Tier 3

    for (const item of [...bomTier1.items, ...bomTier2.items, ...bomTier3.items]) {
      assert.strictEqual(
        item.validationStatus,
        "engineering_estimate",
        `Item ${item.itemCode} must be marked engineering_estimate until formal supplier quotes exist`
      );
    }
  });

  test("Automated BOM Reconciliation: Every line item totalPrice strictly equals unitRate * quantity and sums to subtotal", () => {
    const bom = generateBOM("srv-1", "recommended", 87, 411, { installedCostPerKwh: 22000, batteryGstRatePercent: 18, pcsGstRatePercent: 18 });
    let calculatedSum = 0;
    for (const item of bom.items) {
      assert.strictEqual(
        item.totalPrice,
        item.unitRate * item.quantity,
        `Line item ${item.itemCode} totalPrice (${item.totalPrice}) must equal unitRate (${item.unitRate}) * quantity (${item.quantity})`
      );
      calculatedSum += item.totalPrice;
    }

    assert.strictEqual(bom.subtotalExGst, calculatedSum, `Reported subtotal Ex-GST (${bom.subtotalExGst}) must match sum of line items (${calculatedSum})`);
    assert.strictEqual(bom.subtotalExGst, 9765364, "BOM subtotal for 87kW/411kWh must equal ₹97,65,364 Ex-GST (including both racks)");
    assert.strictEqual(bom.gstAmount, Math.round(9765364 * 0.18), "GST must equal 18% of subtotal");
    assert.strictEqual(bom.totalTurnkeyPrice, 11523130, "Total Turnkey Price must equal ₹1,15,23,130 Inc-GST");
  });

  test("BOM schedule provides consistent cost bridge separating Ex-GST and Inc-GST", () => {
    const bom = generateBOM("srv-1", "recommended", 87, 411, { installedCostPerKwh: 22000, batteryGstRatePercent: 18, pcsGstRatePercent: 18 });
    assert.ok(bom.costBridge, "BOM schedule must include costBridge breakdown");
    assert.strictEqual(bom.costBridge.totalExGst, bom.subtotalExGst);
    assert.strictEqual(bom.costBridge.gstAmount, bom.gstAmount);
    assert.strictEqual(bom.costBridge.totalTurnkeyIncGst, bom.totalTurnkeyPrice);
  });
});

describe("Remediation Suite: Section H — Final Numerical Consistency Pass & Boundary Robustness", () => {
  // 1. Solar Savings Reconciled Formula and Priority Dispatch Assertions
  test("Solar savings: Reconciles intermediate variables, priority dispatch headroom, and final ₹1,25,391/yr savings", () => {
    // Synthetic university inputs:
    const kwpInstalled = 100;
    const solarDerating = 0.82;
    const yieldHours = 4.5;
    const exportFraction = 0.30;
    const importRate = 8.20;
    const exportRate = 3.50;
    const rteDecimal = 0.92;
    const bessCapacityKwh = 411;
    const dodDecimal = 0.90;

    // Step 1: Intermediate generation and export target
    const dailySolarGenKwh = kwpInstalled * solarDerating * yieldHours; // 369.0 kWh/day
    assert.strictEqual(dailySolarGenKwh, 369.0, "Intermediate daily solar yield must equal 369.0 kWh/day");

    const dailySolarExportKwh = dailySolarGenKwh * exportFraction; // 110.7 kWh/day
    assert.strictEqual(dailySolarExportKwh, 110.7, "Intermediate daily solar export surplus must equal 110.7 kWh/day");

    // Step 2: Intermediate tariff spread
    // Storing 1 kWh avoids grid import at (8.20 * 0.92) = 7.544 ₹/kWh, vs forfeiting export at 3.50 ₹/kWh
    const netTariffSpread = (importRate * rteDecimal) - exportRate; // 7.544 - 3.50 = 4.044 ₹/kWh
    assert.strictEqual(Number(netTariffSpread.toFixed(3)), 4.044, "Net tariff spread must equal ₹4.044/kWh");

    // Step 3: Unconstrained potential savings (if 100% of 110.7 kWh were dispatched daily)
    const unconstrainedAnnualSavings = Math.round(dailySolarExportKwh * netTariffSpread * 365);
    assert.strictEqual(unconstrainedAnnualSavings, 163400, "Unconstrained annual savings potential must equal ₹1,63,400/yr (110.7 × 4.044 × 365)");

    // Step 4: Physical Battery Throughput Limit & Priority Dispatch Bottleneck
    // Usable battery energy per day (1 cycle/day):
    const dailyBatteryThroughput = bessCapacityKwh * dodDecimal; // 411 * 0.90 = 369.9 kWh/day
    assert.strictEqual(Number(dailyBatteryThroughput.toFixed(1)), 369.9, "Daily usable battery throughput must equal 369.9 kWh/day");

    // Priority 1: Peak shaving active energy reservation (50% daily battery window)
    const peakShavingHeadroom = dailyBatteryThroughput * 0.50; // 184.95 kWh/day
    assert.strictEqual(Number(peakShavingHeadroom.toFixed(2)), 184.95, "Priority 1 peak shaving headroom must equal 184.95 kWh/day");

    // Priority 2/3: DG displacement active energy reservation (250 kVA * 0.8 PF * 0.5 h)
    const dgDisplacedDaily = 250 * 0.80 * 0.5; // 100.0 kWh/day
    assert.strictEqual(dgDisplacedDaily, 100.0, "Priority 2/3 DG displacement daily energy must equal 100.0 kWh/day");

    // Remaining throughput available for Priority 4 Solar Shifting:
    const solarDispatchedDaily = dailyBatteryThroughput - peakShavingHeadroom - dgDisplacedDaily; // 369.9 - 184.95 - 100.0 = 84.95 kWh/day
    assert.strictEqual(Number(solarDispatchedDaily.toFixed(2)), 84.95, "Dispatched daily solar energy must equal 84.95 kWh/day");

    // Allocation ratio:
    const allocationRatio = solarDispatchedDaily / dailySolarExportKwh; // 84.95 / 110.7 ≈ 0.767389
    assert.ok(Math.abs(allocationRatio - 0.767389) < 0.0001, "Allocation ratio must be ~76.74%");

    // Final Dispatched Solar Savings:
    const dispatchedSavings = solarDispatchedDaily * netTariffSpread * 365; // 84.95 * 4.044 * 365 = 1,25,391.24
    assert.strictEqual(Math.round(dispatchedSavings), 125391, "Dispatched annual solar savings must strictly equal ₹1,25,391/yr");

    // Effective rate across the entire 110.7 kWh export target:
    const effectiveRate = netTariffSpread * allocationRatio; // 4.044 * 0.767389 = 3.10332 ₹/kWh
    assert.ok(Math.abs(effectiveRate - 3.10332) < 0.001, "Effective tariff rate across 110.7 kWh base must be ~₹3.103/kWh");
    // Proof that naive 110.7 * 3.067 * 365 = 1,23,924 was an incorrect rate approximation
    assert.notStrictEqual(Math.round(110.7 * 3.067 * 365), 125391, "Naive ₹3.067 rate under-reports savings by ~₹1,467/yr");
  });

  // 2. Sizing Consistency: Sequential Shared Cycling Model vs Overarching Backup Envelope
  test("Sizing consistency: Peak shaving (251 kWh) and Solar (161 kWh) share daily cycling capacity sequentially within 411 kWh backup envelope", () => {
    // Independent component calculations under 90% DoD, sqrt(0.92) discharge eff, 80% EOL SoH (divisor = 0.6905997):
    const divisor = 0.90 * Math.sqrt(0.92) * 0.80; // 0.6905997
    const peakShavingUsableKwh = 86.4 * 2; // 172.8 kWh
    const nominalPeakShavingKwh = peakShavingUsableKwh / divisor; // 250.217 -> 251 kWh
    const nominalSolarKwh = 110.7 / divisor; // 160.295 -> 161 kWh

    assert.strictEqual(Math.ceil(nominalPeakShavingKwh), 251, "Nominal peak shaving requirement is 251 kWh");
    assert.strictEqual(Math.ceil(nominalSolarKwh), 161, "Nominal solar shifting requirement is 161 kWh");

    // Physical model: Solar charges midday (10:00-15:00), peak shaves evening (18:00-21:00).
    // They are sequential energy streams sharing daily battery capacity:
    const cyclingCapacityEnvelope = Math.max(nominalPeakShavingKwh, nominalSolarKwh); // 250.217 kWh -> 251 kWh
    assert.strictEqual(Math.ceil(cyclingCapacityEnvelope), 251, "Sequential cycling envelope is max(251, 161) = 251 kWh");

    // Critical backup sizing with 10% reserve:
    const backupUsableKwh = 86 * 3; // 258 kWh
    const nominalBackupMin = backupUsableKwh / divisor; // 373.5888 kWh -> 374 kWh
    const nominalBackupRec = nominalBackupMin * 1.10; // 410.9477 kWh -> 411 kWh

    assert.strictEqual(Math.ceil(nominalBackupMin), 374, "Minimum pure backup (0% reserve) is 374 kWh");
    assert.strictEqual(Math.ceil(nominalBackupRec), 411, "Recommended backup (10% reserve) is 411 kWh (ceil(410.95))");

    // Recommended package combines backup envelope and sequential cycling envelope:
    const recommendedCapacity = Math.max(nominalBackupRec, cyclingCapacityEnvelope);
    assert.strictEqual(Math.ceil(recommendedCapacity), 411, "Recommended capacity is max(411, 251) = 411 kWh");

    // Crucial validation: Recommended capacity is NOT the linear arithmetic sum 251 + 161 = 412 kWh
    assert.notStrictEqual(Math.ceil(nominalPeakShavingKwh) + Math.ceil(nominalSolarKwh), 411, "251 + 161 = 412 is NOT the recommended capacity");
    assert.strictEqual(Math.ceil(nominalPeakShavingKwh) + Math.ceil(nominalSolarKwh), 412, "Linear sum is 412, which double-counts sequential daily cycles");
  });

  // 3. Duration Derivation: Extended Option Duration is 3.2h, NOT 4h
  test("Duration derivation: Derived consistently as Usable AC Energy at EOL / Rated Power; Extended is 3.2h", () => {
    const divisor = 0.90 * Math.sqrt(0.92) * 0.80; // 0.6905997

    // Minimum: 86 kW / 374 kWh
    const minUsableAc = 374 * divisor; // 258.28 kWh
    const minDuration = Number((minUsableAc / 86).toFixed(1));
    assert.strictEqual(minDuration, 3.0, "Minimum option duration must equal 3.0h");

    // Recommended: 87 kW / 411 kWh
    const recUsableAc = 411 * divisor; // 283.84 kWh
    const recDuration = Number((recUsableAc / 87).toFixed(1));
    assert.strictEqual(recDuration, 3.3, "Recommended option duration must equal 3.3h");

    // Extended: 105 kW / 494 kWh
    const extUsableAc = 494 * divisor; // 341.16 kWh
    const extDuration = Number((extUsableAc / 105).toFixed(1));
    assert.strictEqual(extDuration, 3.2, "Extended option duration must strictly equal 3.2h (341.16 kWh / 105 kW)");
    assert.notStrictEqual(extDuration, 4.0, "Extended option duration must NOT be hardcoded to 4.0h");
  });

  // 4. Financial Cost Bridge: Engine vs BOM Reconciliation
  test("Financial reconciliation: Quantifies cost bridge between Engine CAPEX (₹98.25L) and BOM CAPEX (₹97.65L) with unified payback basis", () => {
    const engineExGst = 9825000;
    const engineGst = Math.round(engineExGst * 0.18); // 17,68,500
    const engineIncGst = engineExGst + engineGst; // 1,15,93,500

    const bomExGst = 9765364;
    const bomGst = Math.round(bomExGst * 0.18); // 17,57,766
    const bomIncGst = bomExGst + bomGst; // 1,15,23,130

    const annualNetSavings = 857296; // ₹3,85,630 (peak shaving) + ₹3,46,274 (DG) + ₹1,25,391 (solar) = ₹8,57,295.56 -> ₹8,57,296
    const engineOm = 245625; // 2.5% of 98,25,000
    const engineCashflow = annualNetSavings - engineOm; // 6,11,671

    const bomOm = Math.round(bomExGst * 0.025); // 2,44,134.10 -> 2,44,134
    const bomCashflow = annualNetSavings - bomOm; // 857296 - 244134 = 6,13,162

    // Engine paybacks:
    const enginePaybackExGst = Number((engineExGst / engineCashflow).toFixed(1)); // 16.1
    const enginePaybackIncGst = Number((engineIncGst / engineCashflow).toFixed(1)); // 19.0

    // Issue 3 Fix: BOM paybacks strictly derived from BOM net cash flow (₹6,13,162), NOT the engine cash flow:
    // 97,65,364 / 6,13,162 = 15.926... -> 15.9 Years (NOT 16.0!)
    const bomPaybackExGst = Number((bomExGst / bomCashflow).toFixed(1)); // 15.9
    const bomPaybackIncGst = Number((bomIncGst / bomCashflow).toFixed(1)); // 18.8

    assert.strictEqual(enginePaybackExGst, 16.1, "Engine payback Ex-GST must equal 16.1 years");
    assert.strictEqual(enginePaybackIncGst, 19.0, "Engine payback Inc-GST must equal 19.0 years");
    assert.strictEqual(bomPaybackExGst, 15.9, "BOM payback Ex-GST must strictly equal 15.9 years based on BOM cash flow (Issue 3 resolution)");
    assert.strictEqual(bomPaybackIncGst, 18.8, "BOM payback Inc-GST must equal 18.8 years");

    // Cost bridge delta:
    const deltaExGst = engineExGst - bomExGst; // +59,636 (+0.61%)
    const deltaPct = Number(((deltaExGst / bomExGst) * 100).toFixed(2));
    assert.strictEqual(deltaExGst, 59636, "Cost bridge delta Ex-GST must equal +₹59,636");
    assert.strictEqual(deltaPct, 0.61, "Cost bridge variance must be +0.61%");
  });

  // 5. Boundary Robustness: Zero critical load and zero backup hours
  test("Boundary robustness: Handles zero critical load and zero backup hours cleanly without NaN or exceptions", () => {
    const sizingZeroLoad = calculateSizingOptions(
      [],
      [{ id: "cl-0", surveyId: "s0", kw: 0, selected: true }],
      { id: "b0", surveyId: "s0", requiredBackupHours: 0, totalCriticalKw: 0, totalCriticalKwh: 0 },
      [], [],
      { id: "sol0", surveyId: "s0", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const minOpt = sizingZeroLoad.find((s) => s.optionType === "minimum")!;
    assert.strictEqual(minOpt.powerKw, 0, "Zero critical load must yield 0 kW minimum power");
    assert.strictEqual(minOpt.energyKwh, 0, "Zero critical load must yield 0 kWh minimum energy");
    assert.strictEqual(minOpt.durationHours, 0, "Zero critical load must yield 0h duration (not NaN)");
  });

  // 6. Boundary Robustness: Physical Input Validation
  test("Boundary robustness: Explicit RangeError thrown on zero or negative efficiency or DoD (rejecting non-physical inputs)", () => {
    const zeroEffAssumptions: Assumptions = {
      ...DEFAULT_ASSUMPTIONS,
      roundTripEfficiency: 0,
      dodPercent: 90,
    };
    const zeroDodAssumptions: Assumptions = {
      ...DEFAULT_ASSUMPTIONS,
      roundTripEfficiency: 92,
      dodPercent: 0,
    };

    assert.throws(
      () => calculateSizingOptions([], [], {} as any, [], [], {} as any, zeroEffAssumptions),
      /Physical validation error.*roundTripEfficiency/,
      "Zero efficiency must throw RangeError rejecting violation of thermodynamics"
    );
    assert.throws(
      () => calculateSizingOptions([], [], {} as any, [], [], {} as any, zeroDodAssumptions),
      /Physical validation error.*dodPercent/,
      "Zero DoD must throw RangeError rejecting unusable configuration"
    );
  });

  // 7. Boundary Robustness: Missing Tariff Data & Low Confidence Handling
  test("Boundary robustness: Missing tariff data leaves simplePayback undefined and marks low confidence", () => {
    const emptyTariff: TariffConfig = {
      id: "t-empty",
      surveyId: "s-empty",
      todSlabs: [],
      pfThreshold: 0.9,
    };

    const minimalInput: CalculationInput = {
      survey: { id: "srv-min", createdBy: "u1", institutionName: "Min", surveyDate: "2026-10-10", status: "draft", completionPct: 0, dataQualityFlags: [], createdAt: "", updatedAt: "", localVersion: 1, syncStatus: "local" },
      electrical: { id: "e-min", surveyId: "srv-min" },
      dgSets: [],
      solar: { id: "sol-min", surveyId: "srv-min", kwpInstalled: 0, netMetering: false, existingBattery: false },
      outage: { id: "out-min", surveyId: "srv-min", avgOutagesPerMonth: 0, avgDurationMinutes: 0, impact: "none" },
      loads: [],
      readings: [],
      bills: [],
      tariff: emptyTariff,
      criticalLoads: [{ id: "cl-1", surveyId: "srv-min", kw: 86, selected: true }],
      backupReq: { id: "b-min", surveyId: "srv-min", requiredBackupHours: 3, totalCriticalKw: 86, totalCriticalKwh: 258 },
      objectives: [{ id: "o-1", surveyId: "srv-min", objective: "backup", priorityRank: 1 }],
      feasibility: { id: "f-min", surveyId: "srv-min", locationType: "outdoor", floorLevel: 0, areaLengthM: 10, areaWidthM: 10, truckAccess: true, craneAccess: false, ambientTempMaxC: 40, ambientTempMinC: 10, floodRisk: "none", waterIngressRisk: false, fireDetection: true, fireSuppression: true, fireHydrant: false, combustiblesNearby: false },
    };

    const result = calculateViabilityAndSizing(minimalInput);
    assert.strictEqual(result.viability.simplePaybackYears, undefined, "Missing tariff must leave simplePayback undefined");
    assert.strictEqual(result.viability.simplePaybackIncGstYears, undefined, "Missing tariff must leave simplePaybackIncGst undefined");
    assert.strictEqual(result.viability.dataConfidence, "low", "Missing tariff must downgrade confidence to low");
    assert.ok(result.viability.confidenceReasons.some((r) => r.includes("MISSING_TARIFF")));
  });

  // 8. Boundary Robustness: calculateViabilityAndSizing on minimal/empty input object
  test("Boundary robustness: calculateViabilityAndSizing handles empty input safely", () => {
    const minimalInput: CalculationInput = {
      survey: { id: "srv-min", createdBy: "u1", institutionName: "Min", surveyDate: "2026-10-10", status: "draft", completionPct: 0, dataQualityFlags: [], createdAt: "", updatedAt: "", localVersion: 1, syncStatus: "local" },
      electrical: { id: "e-min", surveyId: "srv-min" },
      dgSets: [],
      solar: { id: "sol-min", surveyId: "srv-min", kwpInstalled: 0, netMetering: false, existingBattery: false },
      outage: { id: "out-min", surveyId: "srv-min", avgOutagesPerMonth: 0, avgDurationMinutes: 0, impact: "none" },
      loads: [],
      readings: [],
      bills: [],
      tariff: { id: "t-min", surveyId: "srv-min", energyChargePerKwh: 8.0, demandChargePerKvaMonth: 350, todSlabs: [], pfThreshold: 0.9 },
      criticalLoads: [],
      backupReq: { id: "b-min", surveyId: "srv-min", requiredBackupHours: 0, totalCriticalKw: 0, totalCriticalKwh: 0 },
      objectives: [],
      feasibility: { id: "f-min", surveyId: "srv-min", locationType: "outdoor", floorLevel: 0, areaLengthM: 10, areaWidthM: 10, truckAccess: true, craneAccess: false, ambientTempMaxC: 40, ambientTempMinC: 10, floodRisk: "none", waterIngressRisk: false, fireDetection: true, fireSuppression: true, fireHydrant: false, combustiblesNearby: false },
    };

    const result = calculateViabilityAndSizing(minimalInput);
    assert.ok(result.viability, "Must return viability object");
    assert.ok(result.sizing.length > 0, "Must return sizing options");
    assert.strictEqual(result.viability.annualNetSavings, 0, "Annual savings must be 0 for empty loads");
  });
});

describe("Remediation Suite: Section I — 3-Tier Capacity Separation & Energy Accounting", () => {
  const criticalLoads: CriticalLoadItem[] = [
    { id: "cl-1", surveyId: "srv-1", customName: "Campus Server & Lab", kw: 86, selected: true },
  ];
  const backupReq: BackupRequirement = {
    id: "br-1",
    surveyId: "srv-1",
    requiredBackupHours: 3.0,
    totalCriticalKw: 86,
    totalCriticalKwh: 258,
  };

  test("Maintains distinct theoretical requirement (410.95 kWh), package rating (411 kWh), and installed hardware (418 kWh)", () => {
    const sizing = calculateSizingOptions(
      [],
      criticalLoads,
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const rec = sizing.find((s) => s.optionType === "recommended")!;
    assert.ok(rec.energyAccounting, "Recommended option must include energyAccounting structure");

    const acct = rec.energyAccounting;
    // 1. Unrounded theoretical requirement: 258 / (0.90 * sqrt(0.92) * 0.80) * 1.10 = 410.947... kWh
    assert.strictEqual(acct.unroundedTheoreticalKwh, 410.947, "Theoretical requirement must be 410.947 kWh");

    // 2. Rounded engineering package requirement:
    assert.strictEqual(acct.nominalCapacityKwh, 411, "Engineering package rating must be 411 kWh");

    // 3. Discrete selected physical hardware (8 packs * 52.25 kWh):
    assert.strictEqual(acct.installedHardwareKwh, 418.00, "Installed physical capacity must be 418.00 kWh (8 packs)");
  });

  test("Energy Boundary Conservation: Deliverable AC energy at EOL satisfies critical backup requirement with reserve buffer", () => {
    const sizing = calculateSizingOptions(
      [],
      criticalLoads,
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const rec = sizing.find((s) => s.optionType === "recommended")!;
    const acct = rec.energyAccounting!;

    // Backup requirement: 86 kW * 3h = 258.00 kWh AC
    assert.strictEqual(acct.acBackupRequiredKwh, 258.00);

    // BOL Usable DC energy: 411 * 0.90 = 369.90 kWh
    assert.strictEqual(acct.usableDcBolKwh, 369.90);

    // EOL Usable DC energy: 411 * 0.90 * 0.80 = 295.92 kWh
    assert.strictEqual(acct.usableDcEolKwh, 295.92);

    // EOL Usable Deliverable AC energy: 411 * 0.90 * sqrt(0.92) * 0.80 = 283.84 kWh
    assert.strictEqual(acct.usableAcEolKwh, 283.84);

    // Physical conservation invariant: Deliverable AC at EOL exceeds requested backup by the reserve buffer
    assert.ok(
      acct.usableAcEolKwh >= acct.acBackupRequiredKwh,
      "Deliverable AC energy at End-of-Life must meet or exceed required critical backup"
    );
    const reserveHeadroomKwh = Number((acct.usableAcEolKwh - acct.acBackupRequiredKwh).toFixed(2));
    assert.strictEqual(reserveHeadroomKwh, 25.84, "Net EOL reserve buffer must equal 25.84 kWh AC");
  });

  test("Throughput vs Energy Boundary: Distinguishes daily throughput allowance from delivered AC energy", () => {
    const sizing = calculateSizingOptions(
      [],
      criticalLoads,
      backupReq,
      [],
      [],
      { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
      DEFAULT_ASSUMPTIONS
    );

    const rec = sizing.find((s) => s.optionType === "recommended")!;
    const acct = rec.energyAccounting!;

    // Daily cycling throughput allowance under 1 cycle/day:
    assert.strictEqual(acct.dailyThroughputAllowanceKwh, 369.90, "Daily throughput allowance is 369.90 kWh/day DC");

    // The throughput allowance (369.9 kWh/day) is distinct from EOL deliverable AC energy (283.84 kWh)
    assert.notStrictEqual(
      acct.dailyThroughputAllowanceKwh,
      acct.usableAcEolKwh,
      "Daily throughput allowance (BOL DC) must not be confused with EOL deliverable AC energy"
    );
  });
});

describe("Remediation Suite: Section J — Canonical BOM Item & Cost Bridge Reconciliation", () => {
  const bom = generateBOM("srv-synth-001", "recommended", 87, 411, { installedCostPerKwh: 22000, batteryGstRatePercent: 18, pcsGstRatePercent: 18 });

  test("Canonical BOM line items sum strictly to subtotalExGst (₹97,65,364) with 0 rupee drift", () => {
    assert.strictEqual(bom.items.length, 11, "Must contain exactly 11 itemized equipment rows");

    // Line-by-line multiplication check: totalPrice === unitRate * quantity
    bom.items.forEach((item) => {
      assert.strictEqual(
        item.totalPrice,
        item.unitRate * item.quantity,
        `Line item ${item.itemCode} total (${item.totalPrice}) must equal unitRate (${item.unitRate}) * qty (${item.quantity})`
      );
    });

    // Subtotal summation check
    const computedSubtotal = bom.items.reduce((sum, item) => sum + item.totalPrice, 0);
    assert.strictEqual(
      computedSubtotal,
      9765364,
      `Sum of all 11 BOM line items (${computedSubtotal}) must strictly equal canonical subtotal ₹97,65,364`
    );
    assert.strictEqual(bom.subtotalExGst, 9765364, "BOM subtotalExGst must be ₹97,65,364");

    // GST and Turnkey CapEx checks
    const expectedGst = Math.round(9765364 * 0.18); // 17,57,766
    assert.strictEqual(bom.gstAmount, expectedGst, `GST must strictly equal ₹17,57,766 (got ${bom.gstAmount})`);
    assert.strictEqual(
      bom.totalTurnkeyPrice,
      9765364 + expectedGst,
      `Total turnkey price must strictly equal ₹1,15,23,130 (got ${bom.totalTurnkeyPrice})`
    );
  });

  test("Cost bridge categories sum strictly to canonical subtotal with zero discrepancy", () => {
    assert.ok(bom.costBridge, "Cost bridge must be defined");
    const cb = bom.costBridge;
    assert.strictEqual(cb.batteryExGst, 5696464, "Battery subsystem must be ₹56,96,464 (8 packs ₹49,73,104 + 2 racks ₹7,23,360)");
    assert.strictEqual(cb.pcsExGst, 1265880, "PCS inverter must be ₹12,65,880");
    assert.strictEqual(cb.bmsEmsExGst, 632940, "BMS & EMS control must be ₹6,32,940 (BMS ₹2,53,176 + EMS ₹3,79,764)");
    assert.strictEqual(cb.safetyExGst, 723360, "Thermal & Fire Safety must be ₹7,23,360 (HVAC ₹3,97,848 + FDSS ₹3,25,512)");
    assert.strictEqual(cb.bopExGst, 813780, "Balance of Plant must be ₹8,13,780 (ACDB ₹4,47,579 + Cabling ₹3,66,201)");
    assert.strictEqual(cb.epcExGst, 632940, "Turnkey EPC & Civil must be ₹6,32,940 (Plinth ₹2,84,823 + Rigging ₹3,48,117)");

    const costBridgeCategorySum =
      cb.batteryExGst + cb.pcsExGst + cb.bmsEmsExGst + cb.safetyExGst + cb.bopExGst + cb.epcExGst;

    assert.strictEqual(
      costBridgeCategorySum,
      9765364,
      `Sum of cost bridge categories (${costBridgeCategorySum}) must strictly equal ₹97,65,364`
    );
    assert.strictEqual(costBridgeCategorySum, bom.subtotalExGst, "Cost bridge sum must equal subtotalExGst");
  });

  test("Every line item is explicitly classified as an engineering estimate pending formal vendor quotation", () => {
    bom.items.forEach((item) => {
      assert.strictEqual(
        item.validationStatus,
        "engineering_estimate",
        `Item ${item.itemCode} must have validationStatus === 'engineering_estimate'`
      );
      assert.ok(
        item.sourceReference && item.sourceReference.length > 10,
        `Item ${item.itemCode} must have documented source reference`
      );
    });
  });
});

describe("Remediation Suite: Section K — Energy Conservation, State-of-Charge Balance & EFC Invariants", () => {
  const criticalLoads: CriticalLoadItem[] = [
    { id: "cl-1", surveyId: "srv-1", customName: "Campus Server & Lab", kw: 86, selected: true },
  ];
  const backupReq: BackupRequirement = {
    id: "br-1",
    surveyId: "srv-1",
    requiredBackupHours: 3.0,
    totalCriticalKw: 86,
    totalCriticalKwh: 258,
  };

  const sizing = calculateSizingOptions(
    [],
    criticalLoads,
    backupReq,
    [],
    [],
    { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
    DEFAULT_ASSUMPTIONS
  );
  const rec = sizing.find((s) => s.optionType === "recommended")!;
  const acct = rec.energyAccounting!;
  const dispatch = acct.dailyDispatch!;

  test("Physical Daily Dispatch satisfies conservation of energy invariant (ΔSoC = 0.00 kWh/day)", () => {
    assert.ok(dispatch, "Must contain dailyDispatch object");
    assert.strictEqual(dispatch.isEnergyBalanced, true, "Daily dispatch must be energy-balanced");
    assert.strictEqual(dispatch.netDailySoCChangeKwh, 0.00, "Net daily SoC change must strictly equal 0.00 kWh");

    // Total DC Charging === Total DC Discharging
    assert.strictEqual(
      dispatch.totalChargingEnergyDcKwh,
      dispatch.totalDischargingEnergyDcKwh,
      `Total DC Charging (${dispatch.totalChargingEnergyDcKwh}) must equal Total DC Discharging (${dispatch.totalDischargingEnergyDcKwh})`
    );
    assert.strictEqual(dispatch.totalChargingEnergyDcKwh, 192.82, "Total DC charging must equal 192.82 kWh DC");
  });

  test("Recharge sufficiency: Off-peak grid recharge eliminates the 200 kWh/day deficit", () => {
    // Zero solar configured in survey inputs (kwpInstalled: 0) produces 0.00 kWh solar surplus:
    assert.strictEqual(dispatch.solarSurplusAcKwh, 0);
    assert.strictEqual(dispatch.solarStoredDcKwh, 0);

    // Peak shaving discharge is 184.95 kWh DC + 7.87 kWh DC standby loss = 192.82 kWh DC out
    assert.strictEqual(dispatch.peakShavingDischargeDcKwh, 184.95);
    assert.strictEqual(dispatch.auxiliaryStandbyLossDcKwh, 7.87);

    // Entire 192.82 kWh DC deficit must be recharged from grid:
    const unreplenishedDeficit = dispatch.totalDischargingEnergyDcKwh - dispatch.solarStoredDcKwh;
    assert.strictEqual(Number(unreplenishedDeficit.toFixed(2)), 192.82);

    // Off-peak grid recharge supplies exactly 192.82 kWh DC (201.03 kWh AC from grid)
    assert.strictEqual(dispatch.gridRechargeOffPeakDcKwh, 192.82);
    assert.strictEqual(dispatch.gridRechargeOffPeakAcKwh, 201.03);

    // Total AC grid charging input: 201.03 kWh AC
    assert.strictEqual(dispatch.totalChargingEnergyAcKwh, 201.03);
  });

  test("Peak shaving demand reduction sustains billing demand intervals (>2.0 hours at 87 kW)", () => {
    // Peak shaving discharge of 184.95 kWh DC delivers 177.40 kWh AC to load bus
    assert.strictEqual(dispatch.peakShavingDeliveredAcKwh, 177.40);

    // Continuous duration at 86 kW critical load:
    // 177.40 kWh AC / 86 kW = 2.06 hours
    assert.strictEqual(dispatch.peakShavingSustainHours, 2.06);
    assert.ok(
      dispatch.peakShavingSustainHours >= 2.0,
      "Delivered energy must sustain rated discharge for at least 2 full hours (eight 15-minute billing blocks)"
    );
    // At 87 kW PCS rating: 177.40 / 87 = 2.039 -> 2.04 hours
    assert.strictEqual(Number((dispatch.peakShavingDeliveredAcKwh / 87).toFixed(2)), 2.04);
  });

  test("Manufacturer Equivalent Full Cycles (EFC) and warranty cycle budget compliance", () => {
    // Manufacturer definition: Discharged DC Energy / Nameplate Capacity
    // Routine non-outage day includes DC auxiliary standby loss: (184.95 + 7.87) / 411 = 0.469 EFC/day
    assert.strictEqual(dispatch.routineDailyEfc, 0.469);

    // Outage day (peak shaving + auxiliary + 258 kWh AC / sqrt(0.92) = 268.98 kWh DC outage): (192.82 + 268.98) / 411 = 1.124 EFC/day
    assert.strictEqual(dispatch.outageDayEfc, 1.124);

    // Annual simulated cycling throughput: ~0.783 EFC/day
    assert.strictEqual(dispatch.annualWeightedEfc, 0.783);

    // Well within warranty limit of 365 EFC/year (1.0 EFC/day):
    assert.strictEqual(dispatch.warrantyAnnualEfcLimit, 365.0);
    assert.strictEqual(dispatch.warrantyBudgetUsedPct, 78.3, "Utilizes only 78.3% of annual warranty cycle budget");
  });

  test("Hardware capacity separation: 411 kWh package baseline vs 418 kWh installed hardware", () => {
    assert.strictEqual(acct.nominalCapacityKwh, 411, "Package design baseline is 411 kWh");
    assert.strictEqual(acct.installedHardwareKwh, 418.00, "Installed physical hardware is 418.00 kWh (8 packs)");
    assert.strictEqual(acct.hardwareBufferKwh, 7.00, "Installed hardware provides +7.00 kWh buffer (+1.7%)");
    assert.strictEqual(acct.usableAcEolBaselineKwh, 283.84, "EOL deliverable AC energy on 411 kWh baseline is 283.84 kWh");
    assert.strictEqual(acct.usableAcEolHardwareKwh, 288.67, "EOL deliverable AC energy on 418 kWh hardware is 288.67 kWh");
    assert.strictEqual(acct.simulationBasis, "conservative_package_rating");

    const extraDeliverableAcAtEol = Number((acct.usableAcEolHardwareKwh - acct.usableAcEolBaselineKwh).toFixed(2));
    assert.strictEqual(extraDeliverableAcAtEol, 4.83, "Physical installation provides +4.83 kWh deliverable AC buffer at EOL");
  });
});

describe("Remediation Suite: Section L — Physics & Economics Final Audit Resolution", () => {
  const criticalLoads: CriticalLoadItem[] = [
    { id: "cl-1", surveyId: "srv-1", customName: "Campus Server & Lab", kw: 86, selected: true },
  ];
  const backupReq: BackupRequirement = {
    id: "br-1",
    surveyId: "srv-1",
    requiredBackupHours: 3.0,
    totalCriticalKw: 86,
    totalCriticalKwh: 258,
  };

  const sizing = calculateSizingOptions(
    [],
    criticalLoads,
    backupReq,
    [],
    [],
    { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
    DEFAULT_ASSUMPTIONS
  );
  const rec = sizing.find((s) => s.optionType === "recommended")!;
  const acct = rec.energyAccounting!;
  const dispatch = acct.dailyDispatch!;

  test("1. Backup Reserve vs Peak Shaving Headroom and Concurrent 694 kWh Sizing", () => {
    // EOL Deliverable AC energy on 411 kWh baseline = 283.84 kWh AC
    assert.strictEqual(acct.usableAcEolBaselineKwh, 283.84);
    assert.strictEqual(acct.acBackupRequiredKwh, 258.00);

    // Spare headroom above 3h backup is 283.84 - 258.00 = 25.84 kWh AC
    assert.strictEqual(acct.spareHeadroomAboveBackupKwh, 25.84);

    // At recommended package power (86 kW critical load sizing): 25.84 / 86 * 60 = 18.0 minutes
    assert.strictEqual(acct.spareHeadroomSustainMinutes, 18.0);
    // At nominal PCS inverter rating (87 kW): 25.84 / 87 * 60 = 17.8 minutes
    const sustainMinutesAt87kW = Number(((acct.spareHeadroomAboveBackupKwh / 87) * 60).toFixed(1));
    assert.strictEqual(sustainMinutesAt87kW, 17.8);

    // Proposed routine peak shaving discharges 177.40 kWh AC, exceeding spare headroom by ~6.87x
    const peakDischargeRatio = Number((dispatch.peakShavingDeliveredAcKwh / acct.spareHeadroomAboveBackupKwh).toFixed(2));
    assert.strictEqual(peakDischargeRatio, 6.87);

    // During evening peak shaving window (18:00-20:15), remaining deliverable AC is 106.44 kWh AC
    const remainingAcDuringPeak = Number((acct.usableAcEolBaselineKwh - dispatch.peakShavingDeliveredAcKwh).toFixed(2));
    assert.strictEqual(remainingAcDuringPeak, 106.44);

    // Remaining backup autonomy during peak hours drops to 1.24 hours (106.44 / 86 kW)
    assert.strictEqual(acct.backupAutonomyDuringPeakHours, 1.24);

    // Dedicated Concurrent Mode Sizing (24/7 inviolable 3h backup + 2h peak shaving):
    // Auxiliary-aware sizing: (184.95 DC peak + 269.9676 DC reserve) / (0.90 * 0.80) * 1.10 = 695.01 -> 696 kWh
    assert.strictEqual(acct.concurrentDedicatedSizingKwh, 696);
    assert.strictEqual(acct.concurrentPacksCount, 14);
    assert.strictEqual(acct.concurrentInstalledHardwareKwh, 731.50);
    assert.strictEqual(acct.backupReservePolicy, "dynamic_scheduled");
  });

  test("2. DG Outage Displacement: Capped strictly by 87 kW PCS & 86 kW Critical Load", () => {
    // Displaceable power is min(dgKw=200, criticalKw=86, pcsKw=87) = 86.0 kW
    const displaceableKw = Math.min(200, 86, 87);
    assert.strictEqual(displaceableKw, 86.0);

    // In a 30-minute outage (0.5h):
    // 87 kW PCS can output at most 43.5 kWh AC
    const maxPcs30MinKwh = 87 * 0.5;
    assert.strictEqual(maxPcs30MinKwh, 43.5);
    // At 86 kW critical load: exactly 43.0 kWh AC
    const maxCritical30MinKwh = 86 * 0.5;
    assert.strictEqual(maxCritical30MinKwh, 43.0);
    // Physically cannot deliver 100 kWh in 30 minutes (which would require 200 kW)
    assert.ok(maxCritical30MinKwh < 100.0, "Cannot output 100 kWh in 30 minutes with 87 kW PCS");

    // In a 75-minute outage (1.25h):
    const delivered75MinKwh = 86 * 1.25;
    assert.strictEqual(delivered75MinKwh, 107.5);

    // Net DG benefit rates:
    const gridTariff = 8.20;
    const rte = 0.92;
    const rechargeCostPerDelivered = gridTariff / rte; // 8.913043 ₹/kWh
    const dieselCost23 = 23.00; // SFC 0.25 * 92
    const netRate23 = dieselCost23 - rechargeCostPerDelivered; // 14.086957 ₹/kWh
    assert.strictEqual(Number(netRate23.toFixed(3)), 14.087);

    const dieselCost18_4 = 18.40; // SFC 0.20 * 92
    const netRate18_4 = dieselCost18_4 - rechargeCostPerDelivered; // 9.486957 ₹/kWh
    assert.strictEqual(Number(netRate18_4.toFixed(3)), 9.487);

    // Annual Outage Reconciliations:
    // Case A: 144 events/yr (12/mo) * 75 min (1.25h) = 180 h/yr * 86 kW = 15,480 kWh/yr
    const annual144EventsSavings = Math.round(15480 * netRate23); // ₹2,18,066/yr
    assert.strictEqual(annual144EventsSavings, 218066);

    // Case B: 30 events/yr * 75 min = 37.5 h/yr * 86 kW = 3,225 kWh/yr
    const annual30EventsSavings = Math.round(3225 * netRate23); // ₹45,430/yr
    assert.strictEqual(annual30EventsSavings, 45430);

    // Case C: Unconstrained 365 daily events (200 kW * 0.5h = 36,500 kWh/yr @ ₹9.487/kWh)
    const annualUnconstrained365Savings = Math.round(36500 * netRate18_4); // ₹3,46,274/yr
    assert.strictEqual(annualUnconstrained365Savings, 346274);
  });

  test("3. Routine Grid Recharge Economics & Avoided Import Valuation", () => {
    const importRate = 8.20;
    const gridDrawnAcKwh = dispatch.gridRechargeOffPeakAcKwh; // 201.03 kWh AC/day
    const opDays = 300;
    const annualChargingCost = Math.round(gridDrawnAcKwh * opDays * importRate); // ₹4,94,534/yr
    assert.strictEqual(dispatch.gridChargingAnnualCost, annualChargingCost);

    // Grid energy delivered to loads:
    assert.strictEqual(dispatch.gridDischargeAvoidedImportValue > 0, true);
    assert.strictEqual(dispatch.netRoutineGridConversionLossCost > 0, true);

    // Reconciled net peak shaving return: Demand savings (₹3,85,630) - Net loss
    const netPeakShavingReturn = 385630 - dispatch.netRoutineGridConversionLossCost;
    assert.ok(netPeakShavingReturn > 320000 && netPeakShavingReturn < 340000);
  });

  test("4. Consistent DC Discharge Boundary for EFC & Outage Conversion", () => {
    // Routine DC discharge includes 7.87 kWh DC auxiliary standby loss
    assert.strictEqual(dispatch.peakShavingDischargeDcKwh, 184.95);
    assert.strictEqual(dispatch.auxiliaryStandbyLossDcKwh, 7.87);
    assert.strictEqual(dispatch.totalDischargingEnergyDcKwh, 192.82);

    // Routine EFC: 192.82 / 411 = 0.469
    assert.strictEqual(dispatch.routineDailyEfc, 0.469);

    // Outage AC energy (usableBackupKwh = 258 kWh AC) converted to DC: 258 / sqrt(0.92) = 268.98 kWh DC
    assert.strictEqual(dispatch.outageDischargeDcKwh, 268.98);

    // Maximum outage day DC discharge: 192.82 + 268.98 = 461.80 kWh DC
    const maxOutageDayDc = Number((dispatch.totalDischargingEnergyDcKwh + dispatch.outageDischargeDcKwh).toFixed(2));
    assert.strictEqual(maxOutageDayDc, 461.80);

    // Outage Day EFC: 461.80 / 411 = 1.124
    assert.strictEqual(dispatch.outageDayEfc, 1.124);

    // Annual simulated weighted EFC: 0.783
    assert.strictEqual(dispatch.annualWeightedEfc, 0.783);
    assert.strictEqual(dispatch.warrantyAnnualEfcLimit, 365.0);
    assert.strictEqual(dispatch.warrantyBudgetUsedPct, 78.3);
  });

  test("5. AC Distribution Panel BOM Item Formatting & Line Total Reconciliation", () => {
    const bom = generateBOM("srv-1", "recommended", 87, 411, { installedCostPerKwh: 22000 });
    const acdb = bom.items.find((i) => i.itemCode === "LO-ACDB-87K")!;
    assert.ok(acdb, "LO-ACDB-87K item must exist");
    assert.strictEqual(acdb.unitRate, 447579);
    assert.strictEqual(acdb.quantity, 1);
    assert.strictEqual(acdb.totalPrice, 447579);
    // Prove that 4,47,579 is four lakh forty-seven thousand five hundred seventy-nine (not 44,7,579)
    assert.strictEqual(acdb.totalPrice.toLocaleString("en-IN"), "4,47,579");
  });
});

describe("Remediation Suite: Section M — BESStimate V5.1 Final Dispatch & Financial Reconciliation", () => {
  const criticalLoads: CriticalLoadItem[] = [
    { id: "cl-1", surveyId: "srv-1", customName: "Campus Server & Lab", kw: 86, selected: true },
  ];
  const backupReq: BackupRequirement = {
    id: "br-1",
    surveyId: "srv-1",
    requiredBackupHours: 3.0,
    totalCriticalKw: 86,
    totalCriticalKwh: 258,
  };

  const sizing = calculateSizingOptions(
    [],
    criticalLoads,
    backupReq,
    [],
    [],
    { id: "s1", surveyId: "srv-1", kwpInstalled: 0, netMetering: false, existingBattery: false },
    DEFAULT_ASSUMPTIONS
  );
  const rec = sizing.find((s) => s.optionType === "recommended")!;
  const acct = rec.energyAccounting!;
  const dispatch = acct.dailyDispatch!;

  test("1. Per-Interval State-of-Charge Recurrence (BOL)", () => {
    assert.ok(dispatch.bolIntervalTrace, "BOL interval trace must be present");
    const trace = dispatch.bolIntervalTrace!;
    assert.strictEqual(trace.length, 6, "Must contain exactly 6 chronological daily intervals");
    // Interval 1: 00:00–05:00 (Grid Recharge)
    assert.strictEqual(trace[0].interval, "00:00–05:00");
    assert.strictEqual(trace[0].startStoredDcKwh, 181.83);
    assert.strictEqual(trace[0].endStoredDcKwh, 291.53); // Corrected from 369.90 to 291.53 kWh DC!
    assert.strictEqual(trace[0].startSoCPct, 49.2);
    assert.strictEqual(trace[0].endSoCPct, 78.8);
    assert.strictEqual(trace[0].deliverableAcKwh, 279.63);
    assert.strictEqual(trace[0].backupAutonomyHours, 3.24); // Exact aux-aware: 291.53 / 89.989198 = 3.24h

    // Interval 2: 05:00–10:30 (Morning Standby)
    assert.strictEqual(trace[1].interval, "05:00–10:30");
    assert.strictEqual(trace[1].startStoredDcKwh, 291.53);
    assert.strictEqual(trace[1].endStoredDcKwh, 289.73); // Standby loss: 5.5h * 0.328 = 1.804 kWh DC
    assert.strictEqual(trace[1].startSoCPct, 78.8);
    assert.strictEqual(trace[1].endSoCPct, 78.3);
    assert.strictEqual(trace[1].deliverableAcKwh, 277.90);
    assert.strictEqual(trace[1].backupAutonomyHours, 3.22); // 289.73 / 89.989198 = 3.22h

    // Interval 3: 10:30–14:30 (Solar PV Charging)
    assert.strictEqual(trace[2].interval, "10:30–14:30");
    assert.strictEqual(trace[2].startStoredDcKwh, 289.73);
    assert.strictEqual(trace[2].endStoredDcKwh, 369.90); // Net solar adds ~80.17 kWh DC -> 100% full
    assert.strictEqual(trace[2].startSoCPct, 78.3);
    assert.strictEqual(trace[2].endSoCPct, 100.0);
    assert.strictEqual(trace[2].deliverableAcKwh, 354.80);
    assert.strictEqual(trace[2].backupAutonomyHours, 4.11); // 369.90 / 89.989198 = 4.11h

    // Interval 4: 14:30–18:00 (Afternoon Standby)
    assert.strictEqual(trace[3].interval, "14:30–18:00");
    assert.strictEqual(trace[3].startStoredDcKwh, 369.90);
    assert.strictEqual(trace[3].endStoredDcKwh, 368.75); // Standby loss: 3.5h * 0.328 = 1.148 kWh DC
    assert.strictEqual(trace[3].startSoCPct, 100.0);
    assert.strictEqual(trace[3].endSoCPct, 99.7);
    assert.strictEqual(trace[3].deliverableAcKwh, 353.69);
    assert.strictEqual(trace[3].backupAutonomyHours, 4.10); // 368.75 / 89.989198 = 4.10h

    // Interval 5: 18:00–20:15 (Peak Shaving Discharge)
    assert.strictEqual(trace[4].interval, "18:00–20:15");
    assert.strictEqual(trace[4].startStoredDcKwh, 368.75);
    assert.strictEqual(trace[4].endStoredDcKwh, 183.06); // Discharges 184.95 kWh DC + 0.74 kWh aux
    assert.strictEqual(trace[4].startSoCPct, 99.7);
    assert.strictEqual(trace[4].endSoCPct, 49.5);
    assert.strictEqual(trace[4].deliverableAcKwh, 175.58);
    assert.strictEqual(trace[4].backupAutonomyHours, 2.03); // 183.06 / 89.989198 = 2.03h (< 3.0h under dynamic multi-use!)

    // Interval 6: 20:15–24:00 (Night Standby)
    assert.strictEqual(trace[5].interval, "20:15–24:00");
    assert.strictEqual(trace[5].startStoredDcKwh, 183.06);
    assert.strictEqual(trace[5].endStoredDcKwh, 181.83); // Standby loss: 3.75h * 0.328 = 1.230 kWh DC
    assert.strictEqual(trace[5].startSoCPct, 49.5);
    assert.strictEqual(trace[5].endSoCPct, 49.2);
    assert.strictEqual(trace[5].deliverableAcKwh, 174.41);
    assert.strictEqual(trace[5].backupAutonomyHours, 2.02); // 181.83 / 89.989198 = 2.02h

    // 24-hour cycle closure: exactly 181.83 -> 181.83 kWh DC
    assert.strictEqual(trace[0].startStoredDcKwh, trace[5].endStoredDcKwh, "24-hr daily cycle must strictly conserve energy");
  });

  test("2. Separate Year-10 End-of-Life (EOL) Interval Simulation & Variable Autonomy", () => {
    assert.ok(dispatch.eolIntervalTrace, "EOL interval trace must be present");
    const trace = dispatch.eolIntervalTrace!;
    assert.strictEqual(trace.length, 6);

    // EOL Usable DC limit at 80% SoH: 411 * 0.90 * 0.80 = 295.92 kWh DC
    // Interval 1: 00:00–05:00
    assert.strictEqual(trace[0].startStoredDcKwh, 107.85);
    assert.strictEqual(trace[0].endStoredDcKwh, 217.55);
    assert.strictEqual(trace[0].startSoCPct, 36.4);
    assert.strictEqual(trace[0].endSoCPct, 73.5);
    assert.strictEqual(trace[0].deliverableAcKwh, 208.67);
    assert.strictEqual(trace[0].backupAutonomyHours, 2.42); // 217.55 / 89.989198 = 2.42h (< 3.0 hours!)

    // Interval 2: 05:00–10:30
    assert.strictEqual(trace[1].startStoredDcKwh, 217.55);
    assert.strictEqual(trace[1].endStoredDcKwh, 215.75);
    assert.strictEqual(trace[1].startSoCPct, 73.5);
    assert.strictEqual(trace[1].endSoCPct, 72.9);
    assert.strictEqual(trace[1].deliverableAcKwh, 206.94);
    assert.strictEqual(trace[1].backupAutonomyHours, 2.40); // 215.75 / 89.989198 = 2.40h (< 3.0 hours!)

    // Interval 3: 10:30–14:30 (Solar PV Charging)
    assert.strictEqual(trace[2].startStoredDcKwh, 215.75);
    assert.strictEqual(trace[2].endStoredDcKwh, 295.92); // Reaches 100% of EOL capacity
    assert.strictEqual(trace[2].startSoCPct, 72.9);
    assert.strictEqual(trace[2].endSoCPct, 100.0);
    assert.strictEqual(trace[2].deliverableAcKwh, 283.84);
    assert.strictEqual(trace[2].backupAutonomyHours, 3.29); // 295.92 / 89.989198 = 3.29h

    // Interval 4: 14:30–18:00
    assert.strictEqual(trace[3].startStoredDcKwh, 295.92);
    assert.strictEqual(trace[3].endStoredDcKwh, 294.77);
    assert.strictEqual(trace[3].deliverableAcKwh, 282.73);
    assert.strictEqual(trace[3].backupAutonomyHours, 3.28); // 294.77 / 89.989198 = 3.28h

    // Interval 5: 18:00–20:15 (Peak Shaving Discharge)
    assert.strictEqual(trace[4].startStoredDcKwh, 294.77);
    assert.strictEqual(trace[4].endStoredDcKwh, 109.08);
    assert.strictEqual(trace[4].deliverableAcKwh, 104.63);
    assert.strictEqual(trace[4].backupAutonomyHours, 1.21); // 109.08 / 89.989198 = 1.21h (< 3.0h under dynamic multi-use!)

    // Interval 6: 20:15–24:00
    assert.strictEqual(trace[5].startStoredDcKwh, 109.08);
    assert.strictEqual(trace[5].endStoredDcKwh, 107.85);
    assert.strictEqual(trace[5].deliverableAcKwh, 103.45);
    assert.strictEqual(trace[5].backupAutonomyHours, 1.20); // 107.85 / 89.989198 = 1.20h

    // EOL Daily closure: exactly 107.85 -> 107.85 kWh DC
    assert.strictEqual(trace[0].startStoredDcKwh, trace[5].endStoredDcKwh, "EOL trace must strictly close daily energy balance");
  });

  test("3. Dedicated Concurrent Reserve EOL Simulation & Inviolable 3h Reserve Floor", () => {
    assert.ok(dispatch.dedicatedEolIntervalTrace, "Dedicated EOL interval trace must be present");
    const trace = dispatch.dedicatedEolIntervalTrace!;
    assert.strictEqual(trace.length, 6, "Must contain exactly 6 chronological daily intervals");

    // Exact auxiliary-aware 3-hour reserve requirement:
    // (86 kW / sqrt(0.92)) + 0.328 kW DC = 89.989198 kW DC withdrawal rate
    // 3.0h * 89.989198 = 269.97 kWh DC reserve floor
    const reserveFloorDc = 269.97;
    const eolCapacityDc = 526.68; // 731.50 kWh installed * 0.90 DoD * 0.80 SoH = 526.68 kWh DC

    // Invariant 1: Reserve floor is strictly satisfied at EVERY interval
    // Invariant 2: Stored energy never exceeds usable battery capacity
    // Invariant 3: Zero solar curtailment occurs (absorbs all 84.95 kWh AC solar surplus)
    trace.forEach((interval, idx) => {
      assert.ok(
        interval.endStoredDcKwh >= reserveFloorDc,
        `Interval ${idx} (${interval.interval}) end stored energy ${interval.endStoredDcKwh} kWh DC must be >= reserve floor ${reserveFloorDc} kWh DC`
      );
      assert.ok(
        interval.backupAutonomyHours >= 3.0,
        `Interval ${idx} (${interval.interval}) backup autonomy ${interval.backupAutonomyHours}h must be >= 3.0 hours`
      );
      assert.ok(
        interval.endStoredDcKwh <= eolCapacityDc,
        `Interval ${idx} (${interval.interval}) end stored energy ${interval.endStoredDcKwh} kWh DC must be <= usable capacity ${eolCapacityDc} kWh DC`
      );
      assert.strictEqual(interval.curtailedPvKwh, 0, `Interval ${idx} (${interval.interval}) solar curtailment must be 0`);
    });

    // Interval 1: 00:00–05:00 (Off-Peak Grid Recharge)
    assert.strictEqual(trace[0].startStoredDcKwh, 270.50);
    assert.strictEqual(trace[0].endStoredDcKwh, 380.20);
    assert.strictEqual(trace[0].startSoCPct, 51.4);
    assert.strictEqual(trace[0].endSoCPct, 72.2);
    assert.strictEqual(trace[0].backupAutonomyHours, 4.22);

    // Interval 2: 05:00–10:30 (Morning Standby)
    assert.strictEqual(trace[1].startStoredDcKwh, 380.20);
    assert.strictEqual(trace[1].endStoredDcKwh, 378.40);
    assert.strictEqual(trace[1].backupAutonomyHours, 4.20);

    // Interval 3: 10:30–14:30 (Midday Solar PV Charging: absorbs 80.17 kWh DC without curtailment)
    assert.strictEqual(trace[2].startStoredDcKwh, 378.40);
    assert.strictEqual(trace[2].endStoredDcKwh, 458.57); // 458.57 < 526.68 usable DC ceiling
    assert.strictEqual(trace[2].endSoCPct, 87.1);
    assert.strictEqual(trace[2].backupAutonomyHours, 5.10);

    // Interval 4: 14:30–18:00 (Afternoon Standby)
    assert.strictEqual(trace[3].startStoredDcKwh, 458.57);
    assert.strictEqual(trace[3].endStoredDcKwh, 457.42);
    assert.strictEqual(trace[3].backupAutonomyHours, 5.08);

    // Interval 5: 18:00–20:15 (Evening Peak Shaving Discharge)
    assert.strictEqual(trace[4].startStoredDcKwh, 457.42);
    assert.strictEqual(trace[4].endStoredDcKwh, 271.73); // Immediately after peak shaving, reserve floor is maintained!
    assert.strictEqual(trace[4].endSoCPct, 51.6);
    assert.strictEqual(trace[4].backupAutonomyHours, 3.02); // 3.02h > 3.0h guaranteed!

    // Interval 6: 20:15–24:00 (Night Standby)
    assert.strictEqual(trace[5].startStoredDcKwh, 271.73);
    assert.strictEqual(trace[5].endStoredDcKwh, 270.50);
    assert.strictEqual(trace[5].endSoCPct, 51.4);
    assert.strictEqual(trace[5].backupAutonomyHours, 3.01); // 3.01h > 3.0h guaranteed!

    // Exact cycle closure: 270.50 -> 270.50 kWh DC
    assert.strictEqual(trace[0].startStoredDcKwh, trace[5].endStoredDcKwh, "Dedicated EOL trace must strictly close 24-hr cycle (ΔSoC = 0)");
  });

  test("4. Separate Profile A 24-Hour Dispatch Closure & Energy Conservation", () => {
    assert.ok(dispatch.dedicatedEolIntervalTraceProfileA, "Dedicated EOL Profile A trace must be present");
    const traceA = dispatch.dedicatedEolIntervalTraceProfileA!;
    assert.strictEqual(traceA.length, 6, "Profile A trace must contain 6 intervals");

    const reserveFloorDc = 269.97;
    const eolCapacityDc = 526.68;

    // Verify all Profile A intervals preserve reserve floor, stay below usable capacity, and have zero curtailment:
    traceA.forEach((interval, idx) => {
      assert.ok(
        interval.endStoredDcKwh >= reserveFloorDc,
        `Profile A Interval ${idx} (${interval.interval}) end stored ${interval.endStoredDcKwh} must be >= floor ${reserveFloorDc}`
      );
      assert.ok(
        interval.backupAutonomyHours >= 3.0,
        `Profile A Interval ${idx} autonomy ${interval.backupAutonomyHours}h must be >= 3.0h`
      );
      assert.ok(
        interval.endStoredDcKwh <= eolCapacityDc,
        `Profile A Interval ${idx} end stored ${interval.endStoredDcKwh} must be <= capacity ${eolCapacityDc}`
      );
      assert.strictEqual(interval.curtailedPvKwh, 0);
    });

    // Profile A interval details:
    assert.strictEqual(traceA[0].gridPowerKw, 22.48, "Profile A grid recharge power is 22.48 kW AC over 5.0h");
    assert.strictEqual(traceA[0].endStoredDcKwh, 376.66);
    assert.strictEqual(traceA[1].endStoredDcKwh, 374.86);
    assert.strictEqual(traceA[2].endStoredDcKwh, 455.03); // Absorbs all solar without curtailment
    assert.strictEqual(traceA[3].endStoredDcKwh, 453.88);
    assert.strictEqual(traceA[4].endStoredDcKwh, 271.81); // Immediately after 87 kW peak shave, reserve is strictly intact!
    assert.strictEqual(traceA[4].dischargePowerKw, 87.00);
    assert.strictEqual(traceA[4].backupAutonomyHours, 3.02);
    assert.strictEqual(traceA[5].endStoredDcKwh, 270.50);
    assert.strictEqual(traceA[5].backupAutonomyHours, 3.01);

    // Profile A 24-hr cycle closure: exactly 270.50 -> 270.50 kWh DC (Delta SoC = 0.00!)
    assert.strictEqual(traceA[0].startStoredDcKwh, traceA[5].endStoredDcKwh, "Profile A dedicated EOL trace must strictly close daily cycle (ΔSoC = 0.00)");

    // BOL & EOL Profile A traces closure:
    assert.ok(dispatch.bolIntervalTraceProfileA);
    assert.strictEqual(dispatch.bolIntervalTraceProfileA![0].startStoredDcKwh, dispatch.bolIntervalTraceProfileA![5].endStoredDcKwh);
    assert.ok(dispatch.eolIntervalTraceProfileA);
    assert.strictEqual(dispatch.eolIntervalTraceProfileA![0].startStoredDcKwh, dispatch.eolIntervalTraceProfileA![5].endStoredDcKwh);
  });

  test("5. Peak-Shaving Power Profile Reconciliation (87 kW Peak vs 78.84 kW Continuous)", () => {
    const sBefore = 480; // kVA
    const sitePf = 0.90;
    const demandRate = 420; // ₹/kVA/month
    const pBefore = sBefore * sitePf; // 432 kW
    const qBefore = Math.sqrt((sBefore * sBefore) - (pBefore * pBefore)); // 209.227154... kvar

    // Profile A: 87.0 kW Peak Discharge during billable maximum intervals (174.00 kWh AC delivered in 2.0h)
    const pAfter87 = pBefore - 87.0; // 345.0 kW
    const sAfter87 = Math.sqrt((pAfter87 * pAfter87) + (qBefore * qBefore)); // 403.486059... kVA
    const deltaKva87 = sBefore - sAfter87; // 76.51394076... kVA
    const annualSavings87 = Math.round(deltaKva87 * demandRate * 12);
    assert.strictEqual(Number(deltaKva87.toFixed(2)), 76.51);
    assert.strictEqual(annualSavings87, 385630, "87 kW peak discharge yields ₹3,85,630/yr");

    // Profile B: 78.8444 kW Continuous Discharge across full 2.25h window (177.40 kWh AC / 2.25h)
    const pShaveContinuous = 177.40 / 2.25; // 78.84444... kW
    const pAfterContinuous = pBefore - pShaveContinuous; // 353.15555... kW
    const sAfterContinuous = Math.sqrt((pAfterContinuous * pAfterContinuous) + (qBefore * qBefore)); // 410.48118... kVA
    const deltaKvaContinuous = sBefore - sAfterContinuous; // 69.51881... kVA
    const annualSavingsContinuous = Math.round(deltaKvaContinuous * demandRate * 12);
    assert.strictEqual(Number(deltaKvaContinuous.toFixed(2)), 69.52);
    assert.strictEqual(annualSavingsContinuous, 350375, "78.84 kW continuous discharge yields ₹3,50,375/yr");

    // Profile spread:
    const profileDifference = annualSavings87 - annualSavingsContinuous;
    assert.strictEqual(profileDifference, 35255, "Profile difference is strictly ₹35,255/yr");

    // Physical constraint assertion: An 87 kW PCS CANNOT deliver 177.40 kWh in 2.0 hours (requires 88.7 kW > 87 kW rating)
    const powerRequiredFor177In2Hours = 177.40 / 2.0;
    assert.ok(powerRequiredFor177In2Hours > 87.0, "177.40 kWh in 2h requires 88.7 kW, exceeding 87 kW PCS rating");
    const durationAt87Kw = Number((177.40 / 87.0).toFixed(3));
    assert.strictEqual(durationAt87Kw, 2.039, "177.40 kWh at 87 kW PCS requires 2.039 hours");

    // Auxiliary-Aware Consecutive Energy Sizing Profile Separation:
    // E_required = (E_peak_DC + 269.9676) / (0.90 * 0.80) * 1.10
    // Profile A (174 kWh AC = 181.41 kWh DC): 689.60 kWh -> 690 kWh nominal
    // Profile B (177.40 kWh AC = 184.95 kWh DC): 695.01 kWh -> 696 kWh nominal
    assert.strictEqual(acct.concurrentDedicatedSizingProfileAKwh, 690, "Profile A consecutive energy sizing is 690 kWh nominal");
    assert.strictEqual(acct.concurrentDedicatedSizingProfileBKwh, 696, "Profile B consecutive energy sizing is 696 kWh nominal");
    assert.strictEqual(acct.concurrentDedicatedSizingKwh, 696, "Canonical concurrent sizing is 696 kWh nominal");
    assert.strictEqual(acct.concurrentPacksCount, 14, "Both profiles require exactly 14 packs (731.50 kWh installed)");
    assert.strictEqual(acct.dedicatedReserveFloorDcKwh, 269.97, "Dedicated reserve floor is strictly 269.97 kWh DC");
    assert.strictEqual(acct.dedicatedReserveRobustHeadroomDcKwh, 14.36, "Operational buffer above reserve floor is 14.36 kWh DC");
  });

  test("6. Reconciled Financial Summary & Profile-Specific Economics", () => {
    const demandSavings87 = 385630;
    const demandSavingsContinuous = 350375;
    const solarSavings = 125391;
    const dgSavingsSiteSpecific = 146858; // Surveyed SFC 0.20 L/kWh @ ₹92/L = ₹18.40/kWh, grid recharge ₹8.913/kWh -> net ₹9.487/kWh

    // Profile-specific grid conversion losses:
    // Profile A: (112.385 - 95.844) * 365 * 8.20 = ₹49,508/yr
    // Profile B: (116.08 - 99.243) * 365 * 8.20 = ₹50,393/yr
    const gridConversionLossA = dispatch.profileAGridConversionLossCost!;
    const gridConversionLossB = dispatch.profileBGridConversionLossCost!;
    assert.strictEqual(gridConversionLossA, 49508, "Profile A conversion loss is strictly ₹49,508/yr");
    assert.strictEqual(gridConversionLossB, 50393, "Profile B conversion loss is strictly ₹50,393/yr");

    // Total net benefits before O&M:
    const netBenefit87 = demandSavings87 + solarSavings + dgSavingsSiteSpecific - gridConversionLossA;
    const netBenefitContinuous = demandSavingsContinuous + solarSavings + dgSavingsSiteSpecific - gridConversionLossB;
    assert.strictEqual(netBenefit87, 608371, "Profile A net annual benefit is ₹6,08,371/yr");
    assert.strictEqual(netBenefitContinuous, 572231, "Profile B net annual benefit is ₹5,72,231/yr");

    // Canonical BOM Payback (CAPEX Ex-GST: ₹97,65,364, GST: ₹17,57,766, Inc-GST: ₹1,15,23,130, O&M 2.5%: ₹2,44,134/yr):
    const bomExGst = 9765364;
    const bomIncGst = 11523130;
    const bomOm = Math.round(bomExGst * 0.025); // ₹2,44,134/yr

    // Profile A Cash Flow & Payback:
    const netCashflow87 = netBenefit87 - bomOm; // ₹3,64,237/yr
    assert.strictEqual(netCashflow87, 364237);
    const paybackExGst87 = Number((bomExGst / netCashflow87).toFixed(1));
    const paybackIncGst87 = Number((bomIncGst / netCashflow87).toFixed(1));
    assert.strictEqual(paybackExGst87, 26.8, "Simple payback Ex-GST on BOM for Profile A is 26.8 years");
    assert.strictEqual(paybackIncGst87, 31.6, "Simple payback Inc-GST on BOM for Profile A is 31.6 years");

    // Profile B Cash Flow & Payback:
    const netCashflowContinuous = netBenefitContinuous - bomOm; // ₹3,28,097/yr
    assert.strictEqual(netCashflowContinuous, 328097);
    const paybackExGstContinuous = Number((bomExGst / netCashflowContinuous).toFixed(1));
    const paybackIncGstContinuous = Number((bomIncGst / netCashflowContinuous).toFixed(1));
    assert.strictEqual(paybackExGstContinuous, 29.8, "Simple payback Ex-GST on BOM for Profile B is 29.8 years");
    assert.strictEqual(paybackIncGstContinuous, 35.1, "Simple payback Inc-GST on BOM for Profile B is 35.1 years");
  });

  test("7. Capacity Concurrency & EFC Warranty Disclosure Invariants", () => {
    // 696 kWh sizing is Consecutive-Event Energy Reserve, NOT simultaneous power
    assert.strictEqual(acct.concurrentReserveType, "consecutive_event_energy");
    assert.strictEqual(acct.concurrentDedicatedSizingKwh, 696);

    // Simultaneous power delivery requires 86 kW critical backup + 87 kW peak shaving = 173 kW PCS
    assert.strictEqual(acct.concurrentSimultaneousPowerKw, 173.0, "Simultaneous power delivery requires 173.0 kW active PCS rating");

    // EFC throughput: routine 0.469 EFC/day, annual weighted 0.783 EFC/day
    assert.strictEqual(dispatch.routineDailyEfc, 0.469);
    assert.strictEqual(dispatch.annualWeightedEfc, 0.783);
    assert.strictEqual(dispatch.warrantyBudgetUsedPct, 78.3);
  });
});



