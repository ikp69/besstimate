import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { calculateAuthoritativeResults } from "../src/services/calculation-service";
import { getActiveAssumptions } from "../src/services/assumption-service";
import { validateSurveyCompleteness } from "../src/lib/survey-validation";
import { submitSurveyService } from "../src/services/submission-service";
import { generateBOM } from "../src/lib/bom-generator";
import { auditSurveyPlausibility } from "../src/lib/engine/survey-audit";
import type {
  Survey,
  ElectricalInfra,
  DgSet,
  SolarInstallation,
  OutageInfo,
  LoadItem,
  MeterPoint,
  MeterReading,
  BillEntry,
  TariffConfig,
  CriticalLoadItem,
  BackupRequirement,
  BessObjective,
  FeasibilitySafety,
  Photo,
  TodSlab,
} from "../src/lib/types";
import type { SurveyRecord } from "../src/lib/survey-context";

dotenv.config({ path: ".env.local" });

export function buildArihantRecord(): SurveyRecord {
  const surveyId = "srv-16101610202603";

  // Step 1: Site Info
  const survey: Survey = {
    id: surveyId,
    createdBy: "7217832050",
    campusName: "Sector 136",
    city: "Noida",
    state: "Uttar Pradesh",
    pincode: "201304",
    address: "A - 162, Sector 136, Noida - 201304",
    contactName: "Mr Sunil",
    contactPhone: "9090898967",
    contactEmail: "sunil@arihant.co.in",
    surveyorName: "Ishwar",
    surveyorPhone: "7217832050",
    surveyDate: "2026-10-16",
    status: "draft",
    completionPct: 100,
    dataQualityFlags: [],
    createdAt: "2026-10-16T10:40:01.954Z",
    updatedAt: new Date().toISOString(),
    localVersion: 1,
    syncStatus: "uploaded",
  };

  // Step 2: Electrical Infrastructure
  const electrical: ElectricalInfra = {
    id: `ei-${surveyId}`,
    surveyId,
    connectionType: "HT",
    sanctionedLoadKw: 152,
    contractDemandKva: 190,
    powerFactor: 0.88,
    transformerKva: 250,
    transformerCount: 1,
    meterType: "Three-Phase HT Smart TOD DLMS Meter",
    meterMake: "Secure Premier 300",
    utilityProvider: "PVVNL / UPPCL",
    supplyVoltage: 11000,
  };

  const dgSets: DgSet[] = [
    {
      id: `dg-1-${surveyId}`,
      surveyId,
      label: "DG-1 Primary Building Backup (320 kVA)",
      kvaRating: 320,
      powerFactor: 0.8,
      kwRatingDerived: 256,
      fuelType: "diesel",
      autoChangeover: true,
      avgRunHoursDay: 2.0,
      dieselCostPerLitre: 96,
      litresPerHour: 37,
    },
  ];

  const solar: SolarInstallation = {
    id: `sol-${surveyId}`,
    surveyId,
    status: "proposed",
    kwpInstalled: 0,
    proposedKwp: 190,
    benchmarkCostPerWp: 40,
    peakPowerKw: 142.5,
    inverterCapacityKw: 190,
    annualGenerationKwh: 256500,
    solarType: "rooftop_on_grid",
    netMetering: true,
    exportRatePerKwh: 3.5,
    existingBattery: false,
    batteryKwh: 0,
  };

  const outage: OutageInfo = {
    id: `out-${surveyId}`,
    surveyId,
    impact: "hvac_it_down",
    avgOutagesPerMonth: 30,
    avgDurationMinutes: 120,
    notes: "Daily approximately 2 hours grid outages during peak commercial hours. Powers entire commercial facility via 320 kVA DG.",
  };

  // Step 3: Load Inventory
  const loads: LoadItem[] = [
    {
      id: "ld-1",
      surveyId,
      equipmentName: "Central Office HVAC & Air Handling Units (AHUs)",
      category: "hvac",
      quantity: 1,
      ratedKw: 80.0,
      usageHours: 10,
      daysPerWeek: 6,
      isCritical: true,
      utilizationFactor: 0.85,
      diversityFactor: 0.9,
      loadType: "shared",
    },
    {
      id: "ld-2",
      surveyId,
      equipmentName: "Commercial Floor & Common Area Lighting",
      category: "lighting",
      quantity: 1,
      ratedKw: 15.0,
      usageHours: 12,
      daysPerWeek: 7,
      isCritical: true,
      utilizationFactor: 0.9,
      diversityFactor: 0.95,
      loadType: "shared",
    },
    {
      id: "ld-3",
      surveyId,
      equipmentName: "IT Server Room, Network Racks & Workstations",
      category: "it",
      quantity: 1,
      ratedKw: 12.0,
      usageHours: 24,
      daysPerWeek: 7,
      isCritical: true,
      utilizationFactor: 0.9,
      diversityFactor: 1.0,
      loadType: "shared",
    },
    {
      id: "ld-4",
      surveyId,
      equipmentName: "Passenger Elevators / Lifts (2 Units)",
      category: "other",
      quantity: 2,
      ratedKw: 15.0,
      usageHours: 12,
      daysPerWeek: 7,
      isCritical: true,
      utilizationFactor: 0.7,
      diversityFactor: 0.8,
      loadType: "shared",
    },
    {
      id: "ld-5",
      surveyId,
      equipmentName: "Domestic Water & Fire Booster Pumps",
      category: "pumps",
      quantity: 1,
      ratedKw: 10.0,
      usageHours: 6,
      daysPerWeek: 7,
      isCritical: true,
      utilizationFactor: 0.75,
      diversityFactor: 0.85,
      loadType: "shared",
    },
  ];

  // Step 4: Meter Point & Readings
  const meterPoint: MeterPoint = {
    id: `mp-${surveyId}`,
    surveyId,
    pointName: "Main 11kV Substation & LT Incomer Panel",
  };

  const readings: MeterReading[] = [
    {
      id: `rd-1-${surveyId}`,
      meterPointId: meterPoint.id,
      readingTimestamp: "2026-10-16T11:30:00.000Z",
      kw: 125.4,
      kva: 142.5,
      kvar: 67.5,
      powerFactor: 0.88,
      voltageR: 238.4,
      voltageY: 239.1,
      voltageB: 237.8,
      currentR: 198.5,
      currentY: 197.2,
      currentB: 196.8,
    },
    {
      id: `rd-2-${surveyId}`,
      meterPointId: meterPoint.id,
      readingTimestamp: "2026-10-16T14:00:00.000Z",
      kw: 138.2,
      kva: 157.0,
      kvar: 74.3,
      powerFactor: 0.88,
      voltageR: 237.2,
      voltageY: 238.0,
      voltageB: 236.9,
      currentR: 218.4,
      currentY: 219.1,
      currentB: 217.5,
    },
    {
      id: `rd-3-${surveyId}`,
      meterPointId: meterPoint.id,
      readingTimestamp: "2026-10-16T16:30:00.000Z",
      kw: 110.5,
      kva: 125.5,
      kvar: 59.5,
      powerFactor: 0.88,
      voltageR: 239.5,
      voltageY: 240.2,
      voltageB: 238.9,
      currentR: 174.8,
      currentY: 175.2,
      currentB: 173.9,
    },
    {
      id: `rd-4-${surveyId}`,
      meterPointId: meterPoint.id,
      readingTimestamp: "2026-10-16T22:00:00.000Z",
      kw: 42.0,
      kva: 47.7,
      kvar: 22.6,
      powerFactor: 0.88,
      voltageR: 241.0,
      voltageY: 241.8,
      voltageB: 240.5,
      currentR: 66.4,
      currentY: 66.1,
      currentB: 65.8,
    },
  ];

  // Step 5: Monthly Bills (Exact values from Arihant Business Center UPPCL Sheet)
  const bills: BillEntry[] = [
    {
      id: `bill-1-${surveyId}`,
      surveyId,
      billMonth: "2025-08",
      kwhConsumed: 8898.6,
      maxDemandKva: 44.52,
      billAmount: 107112,
      avgPowerFactor: 0.83,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-2-${surveyId}`,
      surveyId,
      billMonth: "2025-09",
      kwhConsumed: 8919.8,
      maxDemandKva: 51.68,
      billAmount: 103931,
      avgPowerFactor: 0.82,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-3-${surveyId}`,
      surveyId,
      billMonth: "2025-10",
      kwhConsumed: 7000.8,
      maxDemandKva: 37.92,
      billAmount: 94481,
      avgPowerFactor: 0.79,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-4-${surveyId}`,
      surveyId,
      billMonth: "2025-11",
      kwhConsumed: 5203.0,
      maxDemandKva: 27.04,
      billAmount: 81529,
      avgPowerFactor: 0.76,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-5-${surveyId}`,
      surveyId,
      billMonth: "2026-01",
      kwhConsumed: 13042.4,
      maxDemandKva: 41.92,
      billAmount: 93602,
      avgPowerFactor: 0.82,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-6-${surveyId}`,
      surveyId,
      billMonth: "2026-02",
      kwhConsumed: 6266.2,
      maxDemandKva: 34.4,
      billAmount: 71297,
      avgPowerFactor: 0.9,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-7-${surveyId}`,
      surveyId,
      billMonth: "2026-03",
      kwhConsumed: 9049.6,
      maxDemandKva: 54.8,
      billAmount: 96024,
      avgPowerFactor: 0.91,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-8-${surveyId}`,
      surveyId,
      billMonth: "2026-04",
      kwhConsumed: 13030.6,
      maxDemandKva: 86.44,
      billAmount: 134503,
      avgPowerFactor: 0.93,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-9-${surveyId}`,
      surveyId,
      billMonth: "2026-05",
      kwhConsumed: 12457.2,
      maxDemandKva: 141.12,
      billAmount: 264810,
      avgPowerFactor: 0.92,
      excessDemandSurchargePerKva: 24672,
    },
    {
      id: `bill-10-${surveyId}`,
      surveyId,
      billMonth: "2026-06",
      kwhConsumed: 11365.8,
      maxDemandKva: 77.64,
      billAmount: 194156,
      avgPowerFactor: 0.88,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-11-${surveyId}`,
      surveyId,
      billMonth: "2026-07",
      kwhConsumed: 16879.0,
      maxDemandKva: 98.56,
      billAmount: 208125,
      avgPowerFactor: 0.89,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-12-${surveyId}`,
      surveyId,
      billMonth: "2026-08",
      kwhConsumed: 14500.0,
      maxDemandKva: 85.0,
      billAmount: 156844,
      avgPowerFactor: 0.89,
      excessDemandSurchargePerKva: 0,
    },
  ];

  const todSlabs: TodSlab[] = [
    { name: "Off-Peak Night Hours", startHour: 23, endHour: 5, ratePerKwh: 6.16 },
    { name: "Day / Solar Normal Hours", startHour: 5, endHour: 11, ratePerKwh: 7.25 },
    { name: "Day Peak Hours", startHour: 11, endHour: 17, ratePerKwh: 8.7 },
    { name: "Evening Normal Hours", startHour: 17, endHour: 23, ratePerKwh: 7.25 },
  ];

  const tariff: TariffConfig = {
    id: `tar-${surveyId}`,
    surveyId,
    tariffCategory: "UPPCL Commercial / C&I (HV-1 / LMV-2)",
    energyChargePerKwh: 7.25,
    demandChargePerKvaMonth: 350,
    pfThreshold: 0.9,
    exportRatePerKwh: 3.5,
    todEnabled: true,
    todSlabs,
  };

  // Step 6: Critical Loads & 5.0 Hours Backup Requirement (Option A: Essential Circuits)
  const criticalLoads: CriticalLoadItem[] = [
    {
      id: "cl-1",
      surveyId,
      customName: "IT Server Room, Network Data Center & Surveillance",
      kw: 12.0,
      selected: true,
    },
    {
      id: "cl-2",
      surveyId,
      customName: "Emergency Common Lighting, Security Desk & Workstations",
      kw: 6.0,
      selected: true,
    },
    {
      id: "cl-3",
      surveyId,
      customName: "Essential Elevators & Domestic Water Booster Pumps",
      kw: 6.0,
      selected: true,
    },
  ];

  const backupReq: BackupRequirement = {
    id: `br-${surveyId}`,
    surveyId,
    requiredBackupHours: 5.0, // Minimum 5 hours essential backup
    totalCriticalKw: 24.0,
    totalCriticalKwh: 120.0, // 24 kW * 5 hours = 120 kWh
  };

  const assumptions = {
    sizingStrategy: "critical_load" as const,
    solarSelfConsumptionFraction: 0.68, // 68% direct campus load consumption (65-70% specified by site engineer)
    dailyCycles: 1.0,
  };

  // Step 7: BESS Strategic Objectives
  const objectives: BessObjective[] = [
    { id: "obj-1", surveyId, objective: "reduce_dg", priorityRank: 1 },
    { id: "obj-2", surveyId, objective: "backup", priorityRank: 2 },
    { id: "obj-3", surveyId, objective: "peak_shaving", priorityRank: 3 },
    { id: "obj-4", surveyId, objective: "solar_storage", priorityRank: 4 },
    { id: "obj-5", surveyId, objective: "tod_arbitrage", priorityRank: 5 },
  ];

  // Step 8: Feasibility & Safety
  const feasibility: FeasibilitySafety = {
    id: `fs-${surveyId}`,
    surveyId,
    areaLengthM: 12.0,
    areaWidthM: 8.0, // 96 m2 yard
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
    notes: "Paved open equipment ground adjacent to the 320 kVA DG yard and main LT panel room. Ample crane and trailer clearance.",
  };

  // Step 9: Site Photos
  const sampleBase64 = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iIzAyODRhYyIvPjwvc3ZnPg==";
  const photos: Photo[] = [
    {
      id: `ph-1-${surveyId}`,
      surveyId,
      tag: "bess_location",
      caption: "Proposed outdoor concrete yard next to DG enclosure for containerized BESS",
      dataUrl: sampleBase64,
      latitude: 28.5022,
      longitude: 77.4095,
      capturedAt: "2026-10-16T11:00:00.000Z",
      syncStatus: "uploaded",
    },
    {
      id: `ph-2-${surveyId}`,
      surveyId,
      tag: "main_panel",
      caption: "Main LT distribution panel & incomer ACB",
      dataUrl: sampleBase64,
      latitude: 28.5022,
      longitude: 77.4095,
      capturedAt: "2026-10-16T11:10:00.000Z",
      syncStatus: "uploaded",
    },
    {
      id: `ph-3-${surveyId}`,
      surveyId,
      tag: "dg",
      caption: "Existing 320 kVA Cummins diesel generator set",
      dataUrl: sampleBase64,
      latitude: 28.5022,
      longitude: 77.4095,
      capturedAt: "2026-10-16T11:15:00.000Z",
      syncStatus: "uploaded",
    },
    {
      id: `ph-4-${surveyId}`,
      surveyId,
      tag: "meter",
      caption: "UPPCL 3-Phase TOD Electronic Energy Meter",
      dataUrl: sampleBase64,
      latitude: 28.5022,
      longitude: 77.4095,
      capturedAt: "2026-10-16T11:20:00.000Z",
      syncStatus: "uploaded",
    },
  ];

  return {
    survey,
    collegeProfile: {
      id: `cp-${surveyId}`,
      surveyId,
      institutionName: "Arihant Institute of Technology",
      institutionType: "college",
      studentStrength: 1500,
      climateZone: "composite",
    },
    electrical,
    dgSets,
    solar,
    outage,
    loads,
    meterPoint,
    readings,
    bills,
    tariff,
    criticalLoads,
    backupReq,
    objectives,
    feasibility,
    photos,
    assumptions,
  };
}

async function main() {
  console.log("=== Populating Arihant Business Center Survey (srv-16101610202603) ===");
  const record = buildArihantRecord();

  // 1. Validate completeness
  const valResult = validateSurveyCompleteness(record);
  console.log("Completeness Score:", valResult.completionScore, "%");
  console.log("Is Complete:", valResult.isComplete);
  if (!valResult.isComplete) {
    console.error("Validation failed:", valResult.incompleteSteps);
    process.exit(1);
  }

  // 2. Run Survey Plausibility Audit
  const audit = auditSurveyPlausibility(record);
  console.log("=== Survey Plausibility Audit ===");
  console.log("Overall Score:", audit.overallScore, "% | Rating:", audit.plausibilityRating);
  audit.checks.forEach((c) => {
    console.log(`- [${c.status}] ${c.title}: ${c.surveyValueDisplay} (Expected: ${c.expectedBenchmarkDisplay})`);
    if (c.status !== "PASS") console.log(`   Warning/Error: ${c.message}`);
  });

  // 3. Mock engineer user for submission
  const user = {
    id: 3,
    username: "ishwar",
    full_name: "Ishwar",
    role: "ENGINEER" as const,
    phone: "7217832050",
    email: "ishwar@besstimate.local",
    is_active: 1,
    must_change_password: 0,
  };

  // 3. Reset survey status to DRAFT to allow re-submission
  const preConn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  await preConn.query("UPDATE surveys SET status = 'DRAFT' WHERE id = ?", [record.survey.id]);
  await preConn.end();

  // 4. Submit through submitSurveyService
  console.log("Executing authoritative submission service...");
  const submission = await submitSurveyService(user, record);
  console.log("Submission Response:", submission);

  if (!submission.success) {
    console.error("Submission failed:", submission.error);
    process.exit(1);
  }

  // 4. Query MySQL to confirm the survey and calculation run
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  const [surveyRows] = await conn.query<any[]>(
    "SELECT id, status, feasibility_status, current_calculation_run_id, data_quality_score FROM surveys WHERE id = ?",
    [record.survey.id]
  );
  console.log("Updated Survey in DB:", surveyRows[0]);

  const [calcRows] = await conn.query<any[]>(
    "SELECT id, engine_version, assumptions_applied, viability_output, sizing_output FROM calculation_runs WHERE survey_id = ? ORDER BY created_at DESC LIMIT 1",
    [record.survey.id]
  );
  if (calcRows && calcRows.length > 0) {
    console.log("Authoritative Calculation Run ID:", calcRows[0].id);
    const viability = typeof calcRows[0].viability_output === "string" ? JSON.parse(calcRows[0].viability_output) : calcRows[0].viability_output;
    const sizing = typeof calcRows[0].sizing_output === "string" ? JSON.parse(calcRows[0].sizing_output) : calcRows[0].sizing_output;
    console.log("Viability Verdict:", viability.verdict, "Score:", viability.overallScore);
    console.log("Sizing Options count:", sizing.length);
    sizing.forEach((s: any) => {
      console.log(`- Option: ${s.optionType} | Power: ${s.powerKw} kW | Energy: ${s.energyKwh} kWh | Duration: ${s.durationHours} hrs | Nameplate: ${s.installedNameplateKwh} kWh`);
    });
  }

  await conn.end();
  console.log("Survey srv-16101610202603 successfully populated, calculated, and submitted!");
}

if (process.argv[1]?.includes("populate-arihant-survey")) {
  main().catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
  });
}
