// ============================================================
// End-to-End Verification Test Script
// ============================================================

import assert from "node:assert";
import { test, describe } from "node:test";
import { calculateViabilityAndSizing } from "./index";
import { DEFAULT_ASSUMPTIONS } from "../assumptions";
import type { SurveyRecord } from "../survey-context";

describe("End-to-End User Flow Verification", () => {
  test("Surveyor completes survey for Delhi Technological University and submits to Engineer", () => {
    // Step 1: Create blank survey draft
    const surveyId = `srv-test-${Date.now()}`;
    const record: SurveyRecord = {
      survey: {
        id: surveyId,
        createdBy: "usr-001",
        institutionName: "Delhi Technological University",
        institutionType: "university",
        campusName: "Bawana Road Campus",
        address: "Shahbad Daulatpur, Main Bawana Road, Delhi 110042",
        surveyorName: "Ravi Kumar",
        surveyDate: "2026-09-29",
        status: "draft",
        completionPct: 10,
        dataQualityFlags: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        localVersion: 1,
        syncStatus: "local",
      },
      electrical: {
        id: `ei-${surveyId}`,
        surveyId,
        connectionType: "HT",
        sanctionedLoadKw: 600,
        contractDemandKva: 500,
        transformerKva: 750,
        transformerCount: 2,
        meterType: "ABT",
      },
      dgSets: [
        {
          id: `dg-1`,
          surveyId,
          label: "DG-1",
          kvaRating: 250,
          fuelType: "diesel",
          autoChangeover: true,
          avgRunHoursDay: 2,
          dieselCostPerLitre: 92,
        },
      ],
      solar: {
        id: `sol-1`,
        surveyId,
        kwpInstalled: 150,
        netMetering: true,
        existingBattery: false,
      },
      outage: {
        id: `out-1`,
        surveyId,
        avgOutagesPerMonth: 6,
        avgDurationMinutes: 60,
        impact: "labs_affected",
      },
      loads: [
        {
          id: "li-1",
          surveyId,
          category: "hvac",
          equipmentName: "Standard Classroom (x10): 1.5 Ton Split AC",
          quantity: 20,
          ratedKw: 1.65,
          usageHours: 8,
          daysPerWeek: 5,
          isCritical: false,
          utilizationFactor: 0.8,
          diversityFactor: 0.8,
        },
        {
          id: "li-2",
          surveyId,
          category: "lighting",
          equipmentName: "Standard Classroom (x10): LED Panels (40W)",
          quantity: 120,
          ratedKw: 0.04,
          usageHours: 8,
          daysPerWeek: 5,
          isCritical: true,
          utilizationFactor: 0.9,
          diversityFactor: 0.8,
        },
      ],
      meterPoint: { id: "mp-1", surveyId, pointName: "Main HT Incomer" },
      readings: [
        { id: "mr-1", meterPointId: "mp-1", readingTimestamp: "2026-09-29T10:00:00Z", kw: 420, kva: 480, powerFactor: 0.88 },
        { id: "mr-2", meterPointId: "mp-1", readingTimestamp: "2026-09-29T14:00:00Z", kw: 580, kva: 650, powerFactor: 0.89 },
      ],
      bills: [
        { id: "b-1", surveyId, billMonth: "2026-08", kwhConsumed: 140000, maxDemandKva: 620, billAmount: 1100000, excessDemandSurchargePerKva: 750 },
        { id: "b-2", surveyId, billMonth: "2026-07", kwhConsumed: 155000, maxDemandKva: 640, billAmount: 1220000, excessDemandSurchargePerKva: 750 },
      ],
      tariff: {
        id: "tar-1",
        surveyId,
        energyChargePerKwh: 7.8,
        demandChargePerKvaMonth: 380,
        todSlabs: [],
        pfThreshold: 0.9,
      },
      criticalLoads: [
        { id: "cl-1", surveyId, customName: "Server & Campus IT", kw: 25, selected: true },
        { id: "cl-2", surveyId, customName: "Emergency Lighting", kw: 15, selected: true },
      ],
      backupReq: {
        id: "br-1",
        surveyId,
        requiredBackupHours: 3,
        totalCriticalKw: 40,
        totalCriticalKwh: 120,
      },
      objectives: [
        { id: "obj-1", surveyId, objective: "backup", priorityRank: 1 },
        { id: "obj-2", surveyId, objective: "peak_shaving", priorityRank: 2 },
      ],
      feasibility: {
        id: "fs-1",
        surveyId,
        areaLengthM: 10,
        areaWidthM: 6,
        locationType: "outdoor",
        floorLevel: 0,
        distanceToPanelM: 25,
        distanceToTransformerM: 15,
        truckAccess: true,
        craneAccess: true,
        ambientTempMaxC: 45,
        ambientTempMinC: 5,
        floodRisk: "none",
        waterIngressRisk: false,
        fireDetection: true,
        fireSuppression: true,
        fireHydrant: true,
        combustiblesNearby: false,
      },
      photos: [],
    };

    // Step 2: Run calculation engine on submitted record
    const { viability, sizing } = calculateViabilityAndSizing({
      survey: record.survey,
      electrical: record.electrical,
      dgSets: record.dgSets,
      solar: record.solar,
      outage: record.outage,
      loads: record.loads,
      readings: record.readings,
      bills: record.bills,
      tariff: record.tariff,
      criticalLoads: record.criticalLoads,
      backupReq: record.backupReq,
      objectives: record.objectives,
      feasibility: record.feasibility,
      assumptions: DEFAULT_ASSUMPTIONS,
    });

    // Step 3: Verify outputs
    assert.strictEqual(record.survey.institutionName, "Delhi Technological University");
    assert.strictEqual(viability.verdict, "green");
    assert.strictEqual(viability.gateResults.filter(g => g.severity === "hard" && !g.pass).length, 0);
    assert.ok(viability.valueStreams.totalNetSavings > 0);
    assert.strictEqual(sizing.length, 3);

    const recOption = sizing.find(s => s.optionType === "recommended");
    assert.ok(recOption && recOption.powerKw > 0 && recOption.energyKwh > 0);
  });
});
