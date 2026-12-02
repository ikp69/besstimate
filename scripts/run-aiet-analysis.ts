import { calculateViabilityAndSizing } from "../src/lib/engine";
import { generateBOM } from "../src/lib/bom-generator";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
import type { CalculationInput } from "../src/lib/types";

const input: CalculationInput = {
  survey: {
    id: "srv-aiet-01",
    createdBy: "antigravity",
    institutionName: "Azad Institute of Engineering & Technology (AIET)",
    institutionType: "educational" as any,
    campusName: "Main Campus, Lucknow",
    address: "Azad Puram, Post Chandrawal, Via Bangla Bazar, Lucknow, Uttar Pradesh - 226002",
    contactName: "Sachiv / Registrar, AIET",
    surveyorName: "Antigravity Engineering",
    surveyDate: "2026-10-17",
    status: "draft",
    localVersion: 1,
    syncStatus: "uploaded",
    completionPct: 100,
    dataQualityFlags: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  electrical: {
    id: "ei-aiet-01",
    surveyId: "srv-aiet-01",
    connectionType: "HT",
    sanctionedLoadKw: 160,
    contractDemandKva: 200,
    powerFactor: 0.99,
    transformerKva: 250,
    transformerCount: 1,
    meterType: "Three-Phase HT Smart TOD Meter",
    supplyVoltage: 11000,
    utilityProvider: "MVVNL / UPPCL",
  },
  dgSets: [
    {
      id: "dg-1",
      surveyId: "srv-aiet-01",
      label: "DG-1 + DG-2 (2 x 58.5 kVA)",
      kvaRating: 117,
      powerFactor: 0.8,
      kwRatingDerived: 93.6,
      fuelType: "diesel",
      autoChangeover: true,
      avgRunHoursDay: 2.0,
      dieselCostPerLitre: 96,
      litresPerHour: 15,
    },
  ],
  solar: {
    id: "sol-aiet-01",
    surveyId: "srv-aiet-01",
    status: "proposed",
    kwpInstalled: 0,
    proposedKwp: 200,
    benchmarkCostPerWp: 40,
    peakPowerKw: 150,
    inverterCapacityKw: 200,
    annualGenerationKwh: 270000,
    solarType: "rooftop_on_grid",
    netMetering: true,
    exportRatePerKwh: 3.5,
    existingBattery: false,
    batteryKwh: 0,
  },
  outage: {
    id: "out-aiet-01",
    surveyId: "srv-aiet-01",
    impact: "ac_labs_down",
    avgOutagesPerMonth: 180,
    avgDurationMinutes: 120,
    notes: "5-8 cuts daily, total ~2 hours daily outage.",
  },
  loads: [
    {
      id: "ld-1",
      surveyId: "srv-aiet-01",
      equipmentName: "Campus Active Load (Option C - Full Campus)",
      category: "other",
      quantity: 1,
      ratedKw: 120,
      usageHours: 12,
      daysPerWeek: 6,
      isCritical: true,
      utilizationFactor: 0.8,
      diversityFactor: 0.9,
      loadType: "shared",
    },
  ],
  readings: [
    {
      id: "rd-1",
      meterPointId: "mp-1",
      readingTimestamp: "2026-10-17T12:00:00.000Z",
      kw: 118.8,
      kva: 120.0,
      kvar: 16.9,
      powerFactor: 0.99,
      voltageR: 240,
      voltageY: 240,
      voltageB: 240,
      currentR: 166,
      currentY: 166,
      currentB: 166,
    },
  ],
  bills: [
    { id: "b-1", surveyId: "srv-aiet-01", billMonth: "2026-04", kwhConsumed: 27832, maxDemandKva: 96, billAmount: 319472, avgPowerFactor: 0.99, excessDemandSurchargePerKva: 0 },
    { id: "b-2", surveyId: "srv-aiet-01", billMonth: "2026-05", kwhConsumed: 35016, maxDemandKva: 112, billAmount: 423303, avgPowerFactor: 0.99, excessDemandSurchargePerKva: 0 },
    { id: "b-3", surveyId: "srv-aiet-01", billMonth: "2026-06", kwhConsumed: 33664, maxDemandKva: 120, billAmount: 356314, avgPowerFactor: 0.99, excessDemandSurchargePerKva: 0 },
    { id: "b-4", surveyId: "srv-aiet-01", billMonth: "2026-07", kwhConsumed: 29160, maxDemandKva: 104, billAmount: 323993, avgPowerFactor: 0.99, excessDemandSurchargePerKva: 0 },
    { id: "b-5", surveyId: "srv-aiet-01", billMonth: "2026-08", kwhConsumed: 31888, maxDemandKva: 104, billAmount: 329629, avgPowerFactor: 0.99, excessDemandSurchargePerKva: 0 },
  ],
  tariff: {
    id: "tar-aiet-01",
    surveyId: "srv-aiet-01",
    tariffCategory: "UPPCL HV-1 Institutional / Commercial",
    energyChargePerKwh: 8.32,
    demandChargePerKvaMonth: 430,
    pfThreshold: 0.95,
    exportRatePerKwh: 3.5,
    todEnabled: true,
    todSlabs: [
      { name: "Night Off-Peak", startHour: 23, endHour: 5, ratePerKwh: 6.65 },
      { name: "Normal Hours", startHour: 5, endHour: 11, ratePerKwh: 8.32 },
      { name: "Peak Day", startHour: 11, endHour: 17, ratePerKwh: 9.98 },
      { name: "Evening Normal", startHour: 17, endHour: 23, ratePerKwh: 8.32 },
    ],
  },
  criticalLoads: [
    { id: "cl-1", surveyId: "srv-aiet-01", customName: "Full Campus Running Load (Option C)", kw: 93.6, selected: true },
  ],
  backupReq: {
    id: "br-aiet-01",
    surveyId: "srv-aiet-01",
    requiredBackupHours: 2.0,
    totalCriticalKw: 93.6,
    totalCriticalKwh: 187.2,
  },
  objectives: [
    { id: "ob-1", surveyId: "srv-aiet-01", objective: "reduce_dg", priorityRank: 1 },
    { id: "ob-2", surveyId: "srv-aiet-01", objective: "backup", priorityRank: 2 },
    { id: "ob-3", surveyId: "srv-aiet-01", objective: "solar_storage", priorityRank: 3 },
    { id: "ob-4", surveyId: "srv-aiet-01", objective: "peak_shaving", priorityRank: 4 },
  ],
  feasibility: {
    id: "fs-aiet-01",
    surveyId: "srv-aiet-01",
    areaLengthM: 15.0,
    areaWidthM: 10.0,
    locationType: "outdoor",
    floorLevel: 0,
    distanceToPanelM: 20.0,
    distanceToTransformerM: 15.0,
    truckAccess: true,
    craneAccess: true,
    ambientTempMaxC: 45.0,
    ambientTempMinC: 5.0,
    floodRisk: "none",
    waterIngressRisk: false,
    fireDetection: true,
    fireSuppression: true,
    fireHydrant: true,
    combustiblesNearby: false,
    notes: "Ample open outdoor yard with truck & crane access near substation.",
  },
  assumptions: {
    ...DEFAULT_ASSUMPTIONS,
    sizingStrategy: "critical_load",
    annualOperatingDays: 300,
    solarSelfConsumptionFraction: 0.68,
    dailyCycles: 1.0,
  },
};

const result = calculateViabilityAndSizing(input);
console.log("=== CALCULATION RESULTS ===");
console.log("Viability Verdict:", result.viability.verdict);
console.log("Gate Results:", result.viability.gateResults.map(g => `${g.gate}: ${g.pass}`));
console.log("\n=== SIZING OPTIONS ===");
result.sizing.forEach((s) => {
  console.log(`\nOption: ${s.optionType.toUpperCase()}`);
  console.log(`- Power: ${s.powerKw} kW | Energy: ${s.energyKwh} kWh`);
  console.log(`- Duration: ${s.durationHours} hrs | Nameplate: ${s.installedNameplateKwh} kWh`);
  console.log(`- Financials:`, s.financials);
});

console.log("\n=== SOLAR COMPARISON PROPOSAL ===");
console.log(JSON.stringify(result.viability.solarComparison, null, 2));


console.log("\n=== VALUE STREAMS (Recommended) ===");
console.log(JSON.stringify(result.viability.valueStreams, null, 2));

console.log("\n=== GENERATING BOMS ===");
const bomMin = generateBOM("srv-aiet-01", "minimum", result.sizing[0].powerKw, result.sizing[0].energyKwh);
const bomRec = generateBOM("srv-aiet-01", "recommended", result.sizing[1].powerKw, result.sizing[1].energyKwh);
const bomExt = generateBOM("srv-aiet-01", "extended", result.sizing[2].powerKw, result.sizing[2].energyKwh);

console.log("\nBOM Rec Items Count:", bomRec.items.length);
console.log("BOM Rec Total (Ex-GST):", bomRec.subtotalExGst, "Inc-GST:", bomRec.totalTurnkeyPrice);
bomRec.items.forEach(i => console.log(`- [${i.category}] ${i.name} (${i.specs}): Qty ${i.quantity} ${i.unit} @ Rs ${i.unitRate} = Rs ${i.totalPrice}`));
