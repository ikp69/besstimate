import fs from "node:fs";
import path from "node:path";
import { calculateViabilityAndSizing, calculateSizingOptions, calculateValueStreams, evaluateTechnicalGates } from "../src/lib/engine/index";
import { generateBOM } from "../src/lib/bom-generator";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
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
  TodSlab,
} from "../src/lib/types";

// Load synthetic data
const rawDataPath = path.resolve(__dirname, "../BESStimate_Synthetic_University_Test_Data.json");
const rawData = JSON.parse(fs.readFileSync(rawDataPath, "utf-8"));

console.log("Loaded synthetic data successfully.");

// Map survey
const survey: Survey = {
  id: "srv-synth-001",
  createdBy: "user-qa",
  institutionName: rawData.survey.institutionName,
  institutionType: rawData.survey.institutionType,
  campusName: rawData.survey.campusName,
  address: rawData.survey.address,
  latitude: rawData.survey.latitude ?? undefined,
  longitude: rawData.survey.longitude ?? undefined,
  contactName: rawData.survey.contactName,
  contactPhone: rawData.survey.contactPhone,
  contactEmail: rawData.survey.contactEmail,
  surveyorName: rawData.survey.surveyorName,
  surveyorPhone: rawData.survey.surveyorPhone,
  surveyDate: rawData.survey.surveyDate,
  status: "submitted",
  completionPct: 100,
  dataQualityFlags: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  localVersion: 1,
  syncStatus: "uploaded",
};

// Map electrical
const electrical: ElectricalInfra = {
  id: "elec-synth-001",
  surveyId: survey.id,
  connectionType: rawData.electrical.connectionType,
  sanctionedLoadKw: rawData.electrical.sanctionedLoadKw,
  powerFactor: rawData.electrical.powerFactor,
  contractDemandKva: rawData.electrical.contractDemandKva,
  transformerKva: rawData.electrical.transformerKva,
  transformerCount: rawData.electrical.transformerCount,
  meterType: rawData.electrical.meterType,
};

// Map dgSets
const dgSets: DgSet[] = rawData.dgSets.map((dg: any, idx: number) => ({
  id: `dg-synth-${idx}`,
  surveyId: survey.id,
  label: dg.label,
  kvaRating: dg.kvaRating,
  powerFactor: dg.powerFactor,
  kwRatingDerived: dg.kwRatingDerived,
  fuelType: "diesel",
  autoChangeover: true,
  avgRunHoursDay: dg.avgRunHoursDay,
  dieselCostPerLitre: dg.dieselCostPerLitre,
  litresPerHour: dg.litresPerHour,
}));

// Map solar
const solar: SolarInstallation = {
  id: "sol-synth-001",
  surveyId: survey.id,
  kwpInstalled: rawData.solar.kwpInstalled,
  peakPowerKw: rawData.solar.peakPowerKw,
  inverterCapacityKw: rawData.solar.inverterCapacityKw,
  annualGenerationKwh: rawData.solar.annualGenerationKwh,
  netMetering: rawData.solar.netMetering,
  exportRatePerKwh: rawData.solar.exportRatePerKwh,
  existingBattery: false,
};

// Map outage
const outage: OutageInfo = {
  id: "out-synth-001",
  surveyId: survey.id,
  avgOutagesPerMonth: rawData.outage.avgOutagesPerMonth,
  avgDurationMinutes: rawData.outage.avgDurationMinutes,
  impact: "hvac_it_down",
  notes: rawData.outage.notes,
};

// Map loads
const loads: LoadItem[] = rawData.loads.map((l: any, idx: number) => ({
  id: `load-synth-${idx}`,
  surveyId: survey.id,
  equipmentName: l.equipmentName,
  category: l.category === "industrial" ? "other" : l.category,
  quantity: l.quantity,
  ratedKw: l.ratedKw,
  peakKw: l.peakKw,
  usageHours: l.usageHours,
  daysPerWeek: 6,
  isCritical: !!l.isCritical,
  utilizationFactor: l.utilizationFactor ?? 0.8,
  diversityFactor: l.diversityFactor ?? 0.8,
}));

// Map readings
const readings: MeterReading[] = rawData.readings.map((r: any, idx: number) => ({
  id: `reading-synth-${idx}`,
  meterPointId: "mp-synth-001",
  readingTimestamp: r.timestamp,
  kw: r.kw,
  kva: r.kva,
  powerFactor: r.powerFactor,
  voltageR: r.voltageR,
  voltageY: r.voltageY,
  voltageB: r.voltageB,
}));

// Map bills
const bills: BillEntry[] = rawData.bills.map((b: any, idx: number) => ({
  id: `bill-synth-${idx}`,
  surveyId: survey.id,
  billMonth: b.billMonth,
  kwhConsumed: b.kwhConsumed,
  maxDemandKva: b.maxDemandKva,
  billAmount: b.billAmount,
  excessDemandSurchargePerKva: b.excessDemandSurchargePerKva,
}));

// Map tariff
const todSlabs: TodSlab[] = (rawData.tariff.todSlabs || []).map((slab: any) => {
  const startHour = parseInt(slab.startTime?.split(":")[0] || "0", 10);
  const endHour = parseInt(slab.endTime?.split(":")[0] || "0", 10);
  return {
    name: slab.label,
    startHour,
    endHour,
    ratePerKwh: slab.ratePerKwh,
  };
});

const tariff: TariffConfig = {
  id: "tar-synth-001",
  surveyId: survey.id,
  energyChargePerKwh: rawData.tariff.energyChargePerKwh,
  demandChargePerKvaMonth: rawData.tariff.demandChargePerKvaMonth,
  exportRatePerKwh: rawData.tariff.exportRatePerKwh,
  todSlabs,
  pfThreshold: 0.9,
};

// Map critical loads
const criticalLoads: CriticalLoadItem[] = rawData.criticalLoads.map((cl: any, idx: number) => ({
  id: `cl-synth-${idx}`,
  surveyId: survey.id,
  customName: cl.customName,
  kw: cl.kw,
  selected: cl.selected,
}));

const totalCriticalKw = criticalLoads.filter(c => c.selected).reduce((acc, c) => acc + c.kw, 0);
const backupHours = rawData.backupReq.requiredBackupHours;

// Map backupReq
const backupReq: BackupRequirement = {
  id: "br-synth-001",
  surveyId: survey.id,
  requiredBackupHours: backupHours,
  totalCriticalKw,
  totalCriticalKwh: totalCriticalKw * backupHours,
};

// Map objectives
const objectives: BessObjective[] = [
  { id: "obj-1", surveyId: survey.id, objective: "peak_shaving", priorityRank: 1 },
  { id: "obj-2", surveyId: survey.id, objective: "reduce_dg", priorityRank: 2 },
  { id: "obj-3", surveyId: survey.id, objective: "backup", priorityRank: 3 },
  { id: "obj-4", surveyId: survey.id, objective: "solar_storage", priorityRank: 4 },
];

// Map feasibility
const feasibility: FeasibilitySafety = {
  id: "feas-synth-001",
  surveyId: survey.id,
  areaLengthM: rawData.feasibility.areaLengthM,
  areaWidthM: rawData.feasibility.areaWidthM,
  locationType: "outdoor",
  floorLevel: 0,
  distanceToPanelM: rawData.feasibility.distanceToPanelM,
  distanceToTransformerM: rawData.feasibility.distanceToTransformerM,
  truckAccess: rawData.feasibility.truckAccess,
  craneAccess: rawData.feasibility.craneAccess,
  ambientTempMaxC: rawData.feasibility.ambientTempMaxC,
  ambientTempMinC: rawData.feasibility.ambientTempMinC,
  floodRisk: rawData.feasibility.floodRisk,
  waterIngressRisk: rawData.feasibility.waterIngressRisk,
  fireDetection: rawData.feasibility.fireDetection,
  fireSuppression: rawData.feasibility.fireSuppression,
  fireHydrant: true,
  combustiblesNearby: rawData.feasibility.combustiblesNearby,
};

const input: CalculationInput = {
  survey,
  electrical,
  dgSets,
  solar,
  outage,
  loads,
  readings,
  bills,
  tariff,
  criticalLoads,
  backupReq,
  objectives,
  feasibility,
};

console.log("\n=======================================================");
console.log("RUNNING calculateViabilityAndSizing...");
console.log("=======================================================");

const result = calculateViabilityAndSizing(input);
const { viability, sizing } = result;

console.log("\n--- SIZING OPTIONS ---");
sizing.forEach(s => {
  console.log(`Option [${s.optionType.toUpperCase()}]: ${s.powerKw} kW / ${s.energyKwh} kWh, Duration: ${s.durationHours}h, UseCase: ${s.bindingUseCase}`);
  console.log(`   Breakdown: Backup=${s.breakdown.backupKwh} kWh, PeakShave=${s.breakdown.peakShavingKwh} kWh, Solar=${s.breakdown.solarKwh} kWh, Growth=${s.breakdown.growthMargin} kWh`);
});

console.log("\n--- VALUE STREAMS ---");
console.log(`DG Displacement Savings: ₹${viability.valueStreams.backupSavings.toLocaleString()}/yr`);
console.log(`Peak Shaving Savings:   ₹${viability.valueStreams.peakShavingSavings.toLocaleString()}/yr`);
console.log(`ToD Arbitrage Savings:   ₹${viability.valueStreams.todSavings.toLocaleString()}/yr`);
console.log(`Solar Shift Savings:     ₹${viability.valueStreams.solarShiftSavings.toLocaleString()}/yr`);
console.log(`Total Net Savings:       ₹${viability.valueStreams.totalNetSavings.toLocaleString()}/yr`);
console.log(`Dispatch Priority:       ${viability.valueStreams.dispatchPriority.join(" -> ")}`);
console.log(`Overlap Notes:           ${viability.valueStreams.overlapNotes}`);

console.log("\n--- FINANCIALS & VIABILITY ---");
console.log(`Verdict:                 ${viability.verdict}`);
console.log(`Installed Cost (CAPEX):  ₹${viability.installedCostEstimate?.toLocaleString()} (₹${((viability.installedCostEstimate || 0) / 100000).toFixed(2)} Lakh)`);
console.log(`Annual Net Savings:      ₹${viability.annualNetSavings.toLocaleString()}`);
console.log(`Simple Payback:          ${viability.simplePaybackYears} years`);
console.log(`Data Confidence:         ${viability.dataConfidence}`);

console.log("\n--- TECHNICAL GATES ---");
viability.gateResults.forEach(g => {
  console.log(`[${g.severity.toUpperCase()}] ${g.gate}: ${g.pass ? 'PASS' : 'FAIL'} - ${g.reason}`);
});

// Run BOM generation for Recommended
const recSizing = sizing.find(s => s.optionType === "recommended")!;
const bom = generateBOM(survey.id, "recommended", recSizing.powerKw, recSizing.energyKwh);

console.log("\n--- BOM GENERATION (RECOMMENDED) ---");
console.log(`System Architecture: ${bom.systemArchitecture}`);
console.log(`Enclosure:           ${bom.enclosureType}`);
console.log(`Footprint:           ${bom.footprintSqm} m²`);
// Check Connected Loads
const totalConnectedKw = loads.reduce((sum, l) => sum + (l.quantity * l.ratedKw), 0);
console.log(`\n--- LOAD TOTALS ---`);
console.log(`Total Connected Load:    ${totalConnectedKw.toFixed(1)} kW`);
console.log(`Total Selected Critical: ${totalCriticalKw.toFixed(1)} kW`);
console.log(`Requested Backup Hours:  ${backupHours} h`);
console.log(`Usable AC Backup Energy: ${backupReq.totalCriticalKwh} kWh`);

// Check Bills
const totalBillKwh = bills.reduce((sum, b) => sum + (b.kwhConsumed || 0), 0);
const totalBillAmount = bills.reduce((sum, b) => sum + (b.billAmount || 0), 0);
const blendedTariff = totalBillKwh > 0 ? totalBillAmount / totalBillKwh : 0;
console.log(`\n--- BILLING SUMMARY ---`);
console.log(`Total 4-Month Kwh:       ${totalBillKwh.toLocaleString()} kWh`);
console.log(`Total 4-Month Amount:    ₹${totalBillAmount.toLocaleString()}`);
console.log(`Blended Tariff Rate:     ₹${blendedTariff.toFixed(2)}/kWh`);

console.log("\n--- BOM GENERATION (RECOMMENDED) ---");
console.log(`System Architecture: ${bom.systemArchitecture}`);
console.log(`Enclosure:           ${bom.enclosureType}`);
console.log(`Footprint:           ${bom.footprintSqm} m²`);
console.log(`Subtotal (Ex-GST):   ₹${bom.subtotalExGst.toLocaleString()}`);
console.log(`GST (${(bom.gstRate * 100).toFixed(0)}%):           ₹${bom.gstAmount.toLocaleString()}`);
console.log(`Total Turnkey Price: ₹${bom.totalTurnkeyPrice.toLocaleString()}`);
console.log(`Items Count:         ${bom.items.length}`);
bom.items.forEach(i => {
  console.log(`  - [${i.category}] ${i.name} (Code: ${i.itemCode}) x${i.quantity} ${i.unit} @ ₹${i.unitRate} = ₹${i.totalPrice}`);
});
