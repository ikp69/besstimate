import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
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

export function buildAietRecord(): SurveyRecord {
  const surveyId = "srv-17101710202601";

  // Step 1: Site Info
  const survey: Survey = {
    id: surveyId,
    createdBy: "7217832050",
    campusName: "Azad Puram Campus",
    city: "Lucknow",
    state: "Uttar Pradesh",
    pincode: "226002",
    address: "Azad Puram, Post Chandrawal, Via Bangla Bazar, Lucknow, Uttar Pradesh - 226002",
    contactName: "Sachiv / Registrar, AIET",
    contactPhone: "9876543210",
    contactEmail: "contact@aiet.ac.in",
    surveyorName: "Ishwar",
    surveyorPhone: "7217832050",
    surveyDate: "2026-10-17",
    status: "draft",
    completionPct: 100,
    dataQualityFlags: [],
    createdAt: "2026-10-17T12:00:00.000Z",
    updatedAt: new Date().toISOString(),
    localVersion: 1,
    syncStatus: "uploaded",
  };

  // Step 2: Electrical Infrastructure
  const electrical: ElectricalInfra = {
    id: `ei-${surveyId}`,
    surveyId,
    connectionType: "HT",
    sanctionedLoadKw: 180, // 200 kVA sanctioned load @ 0.99 PF (~180 kW active)
    contractDemandKva: 200, // 200 kVA contract demand (150 kVA minimum billed demand under UPPCL)
    powerFactor: 0.99,
    transformerKva: 250,
    transformerCount: 1,
    meterType: "Three-Phase HT Smart TOD DLMS Meter",
    meterMake: "Secure Premier 300",
    utilityProvider: "MVVNL / UPPCL",
    supplyVoltage: 11000,
  };

  const dgSets: DgSet[] = [
    {
      id: `dg-1-${surveyId}`,
      surveyId,
      label: "DG-1 + DG-2 Primary Campus Backup (2 x 58.5 kVA = 117 kVA)",
      kvaRating: 117,
      powerFactor: 0.8,
      kwRatingDerived: 93.6,
      fuelType: "diesel",
      autoChangeover: true,
      avgRunHoursDay: 2.0,
      dieselCostPerLitre: 96,
      litresPerHour: 26.04167, // 26.042 L/h * 2h * Rs 96/L * 30 days = Rs 1,50,000/month (Rs 18.00 Lakhs/yr)
    },
    {
      id: `dg-2-${surveyId}`,
      surveyId,
      label: "DG-2 Secondary Unit (58.5 kVA / 46.8 kW)",
      kvaRating: 58.5,
      powerFactor: 0.8,
      kwRatingDerived: 46.8,
      fuelType: "diesel",
      autoChangeover: true,
      avgRunHoursDay: 2.0,
      dieselCostPerLitre: 96,
      litresPerHour: 13.02,
    },
  ];

  const solar: SolarInstallation = {
    id: `sol-${surveyId}`,
    surveyId,
    status: "proposed",
    kwpInstalled: 200, // 200 kWp Solar co-located with BESS for zero-marginal-cost charging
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
  };

  const outage: OutageInfo = {
    id: `out-${surveyId}`,
    surveyId,
    impact: "hvac_it_down",
    avgOutagesPerMonth: 180,
    avgDurationMinutes: 120,
    notes: "5 to 8 short intermittent grid cuts daily, totaling ~2.0 hours daily blackout across campus.",
  };

  // Step 3: Load Inventory (Option C - Full Campus Breakdown)
  const loads: LoadItem[] = [
    {
      id: "ld-1",
      surveyId,
      equipmentName: "Computer Science, AI & Engineering Computer Labs (300+ Workstations)",
      category: "it",
      quantity: 1,
      ratedKw: 55.0,
      usageHours: 8,
      daysPerWeek: 6,
      isCritical: true,
      utilizationFactor: 0.85,
      diversityFactor: 0.9,
      loadType: "shared",
    },
    {
      id: "ld-2",
      surveyId,
      equipmentName: "Central Data Center, Server Racks, Campus Wi-Fi & CCTV Surveillance",
      category: "it",
      quantity: 1,
      ratedKw: 15.0,
      usageHours: 24,
      daysPerWeek: 7,
      isCritical: true,
      utilizationFactor: 0.9,
      diversityFactor: 1.0,
      loadType: "shared",
    },
    {
      id: "ld-3",
      surveyId,
      equipmentName: "Department Classrooms, Faculty Chambers & Central Library Lighting",
      category: "lighting",
      quantity: 1,
      ratedKw: 25.0,
      usageHours: 10,
      daysPerWeek: 6,
      isCritical: true,
      utilizationFactor: 0.8,
      diversityFactor: 0.85,
      loadType: "shared",
    },
    {
      id: "ld-4",
      surveyId,
      equipmentName: "Domestic Overhead Water Supply & Fire Safety Booster Pumps",
      category: "pumps",
      quantity: 2,
      ratedKw: 12.0,
      usageHours: 4,
      daysPerWeek: 7,
      isCritical: true,
      utilizationFactor: 0.75,
      diversityFactor: 0.8,
      loadType: "shared",
    },
    {
      id: "ld-5",
      surveyId,
      equipmentName: "Administrative Block Air Conditioning & Auditorium AHUs",
      category: "hvac",
      quantity: 1,
      ratedKw: 35.0,
      usageHours: 8,
      daysPerWeek: 6,
      isCritical: true,
      utilizationFactor: 0.7,
      diversityFactor: 0.75,
      loadType: "shared",
    },
  ];

  // Step 4: Meter Point & Readings
  const meterPoint: MeterPoint = {
    id: `mp-${surveyId}`,
    surveyId,
    pointName: "Main 11kV Substation & LT Incomer Distribution Panel",
  };

  const readings: MeterReading[] = [
    {
      id: `rd-1-${surveyId}`,
      meterPointId: meterPoint.id,
      readingTimestamp: "2026-10-17T11:30:00.000Z",
      kw: 118.8,
      kva: 120.0,
      kvar: 16.9,
      powerFactor: 0.99,
      voltageR: 240.0,
      voltageY: 240.5,
      voltageB: 239.8,
      currentR: 166.7,
      currentY: 167.0,
      currentB: 166.5,
    },
    {
      id: `rd-2-${surveyId}`,
      meterPointId: meterPoint.id,
      readingTimestamp: "2026-10-17T14:00:00.000Z",
      kw: 104.0,
      kva: 105.0,
      kvar: 14.8,
      powerFactor: 0.99,
      voltageR: 241.0,
      voltageY: 241.2,
      voltageB: 240.5,
      currentR: 145.2,
      currentY: 145.8,
      currentB: 145.0,
    },
    {
      id: `rd-3-${surveyId}`,
      meterPointId: meterPoint.id,
      readingTimestamp: "2026-10-17T17:00:00.000Z",
      kw: 41.5,
      kva: 42.0,
      kvar: 5.9,
      powerFactor: 0.99,
      voltageR: 242.0,
      voltageY: 242.4,
      voltageB: 241.8,
      currentR: 58.2,
      currentY: 58.5,
      currentB: 58.0,
    },
    {
      id: `rd-4-${surveyId}`,
      meterPointId: meterPoint.id,
      readingTimestamp: "2026-10-17T22:00:00.000Z",
      kw: 20.0,
      kva: 20.2,
      kvar: 2.8,
      powerFactor: 0.99,
      voltageR: 243.0,
      voltageY: 243.5,
      voltageB: 242.8,
      currentR: 28.0,
      currentY: 28.2,
      currentB: 28.1,
    },
  ];

  // Step 5: Monthly Bills (Verified records from AIET_Electricity_Analysis.xlsx)
  const bills: BillEntry[] = [
    {
      id: `bill-1-${surveyId}`,
      surveyId,
      billMonth: "2026-03",
      kwhConsumed: 15976.0,
      maxDemandKva: 80.0,
      billAmount: 219106,
      avgPowerFactor: 0.99,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-2-${surveyId}`,
      surveyId,
      billMonth: "2026-04",
      kwhConsumed: 27832.0,
      maxDemandKva: 96.0,
      billAmount: 319472,
      avgPowerFactor: 0.99,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-3-${surveyId}`,
      surveyId,
      billMonth: "2026-05",
      kwhConsumed: 35016.0,
      maxDemandKva: 112.0,
      billAmount: 423303,
      avgPowerFactor: 0.99,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-4-${surveyId}`,
      surveyId,
      billMonth: "2026-06",
      kwhConsumed: 33664.0,
      maxDemandKva: 120.0,
      billAmount: 356314,
      avgPowerFactor: 0.99,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-5-${surveyId}`,
      surveyId,
      billMonth: "2026-07",
      kwhConsumed: 29160.0,
      maxDemandKva: 104.0,
      billAmount: 323993,
      avgPowerFactor: 0.99,
      excessDemandSurchargePerKva: 0,
    },
    {
      id: `bill-6-${surveyId}`,
      surveyId,
      billMonth: "2026-08",
      kwhConsumed: 31888.0,
      maxDemandKva: 104.0,
      billAmount: 329630,
      avgPowerFactor: 0.99,
      excessDemandSurchargePerKva: 0,
    },
  ];

  const todSlabs: TodSlab[] = [
    { name: "Night Off-Peak Hours", startHour: 23, endHour: 5, ratePerKwh: 6.65 },
    { name: "Day / Solar Normal Hours", startHour: 5, endHour: 11, ratePerKwh: 8.32 },
    { name: "Day Peak Hours", startHour: 11, endHour: 17, ratePerKwh: 9.98 },
    { name: "Evening Normal Hours", startHour: 17, endHour: 23, ratePerKwh: 8.32 },
  ];

  const tariff: TariffConfig = {
    id: `tar-${surveyId}`,
    surveyId,
    tariffCategory: "UPPCL High Tension Commercial / Institutional (HV-1)",
    energyChargePerKwh: 8.32,
    demandChargePerKvaMonth: 430,
    pfThreshold: 0.95,
    exportRatePerKwh: 3.5,
    todEnabled: true,
    todSlabs,
  };

  // Step 6: Critical Loads & Backup Requirement (Bill-Derived: 1,024 kWh/day -> 42.7 kW continuous load)
  const criticalLoads: CriticalLoadItem[] = [
    {
      id: "cl-1",
      surveyId,
      customName: "Full Campus Continuous Baseline Load (Derived from 1,024 kWh/day Bill: Labs, IT, Admin & Pumps)",
      kw: 42.7, // Exact 24-hour average from 173,536 kWh over 169.4 days
      selected: true,
    },
    {
      id: "cl-2",
      surveyId,
      customName: "Academic Labs, IT Server Center & Water Pumps",
      kw: 35.0,
      selected: true,
    },
  ];

  const backupReq: BackupRequirement = {
    id: `br-${surveyId}`,
    surveyId,
    requiredBackupHours: 3.0, // 3.0 hours full campus blackout autonomy
    totalCriticalKw: 42.7,
    totalCriticalKwh: 128.1, // 42.7 kW * 3.0 hours = 128.1 kWh
  };

  const assumptions = {
    sizingStrategy: "contract_demand" as const,
    solarSelfConsumptionFraction: 0.72,
    annualOperatingDays: 360, // 12 months * 30 days = 360 operating days for year-round campus operations
    dailyCycles: 1.0,
    installedCostPerKwh: 8851,  // Updated to template pricing
    installedCostPerKw: 12320,   // Updated to template pricing
    gstRatePercent: 18,
    batteryGstRatePercent: 18,
    pcsGstRatePercent: 5,
  };

  // Step 7: BESS Strategic Objectives
  const objectives: BessObjective[] = [
    { id: "obj-1", surveyId, objective: "reduce_dg", priorityRank: 1 },
    { id: "obj-2", surveyId, objective: "backup", priorityRank: 2 },
    { id: "obj-3", surveyId, objective: "solar_storage", priorityRank: 3 },
    { id: "obj-4", surveyId, objective: "peak_shaving", priorityRank: 4 },
    { id: "obj-5", surveyId, objective: "tod_arbitrage", priorityRank: 5 },
  ];

  // Step 8: Feasibility & Safety
  const feasibility: FeasibilitySafety = {
    id: `fs-${surveyId}`,
    surveyId,
    areaLengthM: 15.0,
    areaWidthM: 10.0, // 150 m2 outdoor yard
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
    notes: "Spacious paved outdoor switchyard adjacent to the 11kV substation and DG compound. Unrestricted crane, trailer, and truck access.",
  };

  // Step 9: Site Photos
  const sampleBase64 = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iIzAyODRhYyIvPjwvc3ZnPg==";
  const photos: Photo[] = [
    {
      id: `ph-1-${surveyId}`,
      surveyId,
      tag: "bess_location",
      caption: "Proposed outdoor switchyard area for containerized Lith-On BESS",
      dataUrl: sampleBase64,
      latitude: 26.7825,
      longitude: 80.9125,
      capturedAt: "2026-10-17T11:00:00.000Z",
      syncStatus: "uploaded",
    },
    {
      id: `ph-2-${surveyId}`,
      tag: "main_panel",
      surveyId,
      caption: "Main 11kV Substation & LT Incomer Distribution Panel",
      dataUrl: sampleBase64,
      latitude: 26.7825,
      longitude: 80.9125,
      capturedAt: "2026-10-17T11:10:00.000Z",
      syncStatus: "uploaded",
    },
    {
      id: `ph-3-${surveyId}`,
      tag: "dg",
      surveyId,
      caption: "Two 58.5 kVA diesel generators (DG-1 and DG-2) in acoustic enclosures",
      dataUrl: sampleBase64,
      latitude: 26.7825,
      longitude: 80.9125,
      capturedAt: "2026-10-17T11:15:00.000Z",
      syncStatus: "uploaded",
    },
    {
      id: `ph-4-${surveyId}`,
      tag: "meter",
      surveyId,
      caption: "MVVNL / UPPCL Three-Phase HT Smart TOD Energy Meter",
      dataUrl: sampleBase64,
      latitude: 26.7825,
      longitude: 80.9125,
      capturedAt: "2026-10-17T11:20:00.000Z",
      syncStatus: "uploaded",
    },
  ];

  return {
    survey,
    collegeProfile: {
      id: `cp-${surveyId}`,
      surveyId,
      institutionName: "Azad Institute of Engineering & Technology (AIET)",
      institutionType: "college",
      studentStrength: 2000,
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
  console.log("=== Populating Azad Institute of Engineering & Technology (AIET) Survey ===");
  const record = buildAietRecord();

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

  // 3. User profile for submission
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

  // 4. Reset survey status in DB if exists to permit re-submission
  const preConn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  await preConn.query("UPDATE surveys SET status = 'DRAFT' WHERE id = ?", [record.survey.id]);
  await preConn.end();

  // 5. Submit through submitSurveyService
  console.log("Submitting survey through authoritative submitSurveyService...");
  const submission = await submitSurveyService(user, record);
  console.log("Submission Result:", submission);

  if (!submission.success) {
    console.error("Submission failed:", submission.error);
    process.exit(1);
  }

  // 6. Query DB to confirm
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  const [surveyRows] = await conn.query<any[]>(
    "SELECT id, institution_name, status, feasibility_status, current_calculation_run_id, data_quality_score FROM surveys WHERE id = ?",
    [record.survey.id]
  );
  console.log("\nConfirmed Survey in DB:", surveyRows[0]);

  const [calcRows] = await conn.query<any[]>(
    "SELECT id, engine_version, viability_output, sizing_output FROM calculation_runs WHERE survey_id = ? ORDER BY created_at DESC LIMIT 1",
    [record.survey.id]
  );
  if (calcRows && calcRows.length > 0) {
    console.log("Authoritative Calculation Run ID:", calcRows[0].id);
    const viability = typeof calcRows[0].viability_output === "string" ? JSON.parse(calcRows[0].viability_output) : calcRows[0].viability_output;
    const sizing = typeof calcRows[0].sizing_output === "string" ? JSON.parse(calcRows[0].sizing_output) : calcRows[0].sizing_output;
    console.log("Verdict:", viability.verdict);
    console.log("Sizing Packages Count:", sizing.length);
    sizing.forEach((s: any) => {
      console.log(`- ${s.optionType}: Power ${s.powerKw} kW | Energy ${s.energyKwh} kWh | CAPEX Rs ${s.financials?.totalCapexLakhs}L | Payback ${s.financials?.simplePaybackYears} yrs`);
    });
  }

  await conn.end();
  console.log(`\n🎉 Survey ${record.survey.id} successfully created, calculated, and submitted into BESStimate!`);
}

if (process.argv[1]?.includes("populate-aiet-survey")) {
  main().catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
  });
}
