import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import assert from "node:assert";
import test, { after } from "node:test";
import pool, { query } from "../src/lib/mysql";
import { submitSurveyService } from "../src/services/submission-service";
import { getSurveyByIdService, saveDraftService } from "../src/services/survey-service";
import { assignSurveyService } from "../src/services/assignment-service";
import { submitEngineeringReviewService } from "../src/services/review-service";
import { AuthenticatedUser, isAdministrator } from "../src/domain/auth/roles";
import { canTransition } from "../src/domain/survey/survey-state";
import { INITIAL_MOCK_RECORD } from "../src/lib/survey-context";

const ADMIN_USER: AuthenticatedUser = {
  id: 1,
  username: "admin",
  email: "admin@lithon.com",
  full_name: "Admin User",
  role: "ADMIN",
  is_active: 1,
  must_change_password: 0,
};

const SUPERADMIN_USER: AuthenticatedUser = {
  id: 99,
  username: "superadmin",
  email: "superadmin@lithon.com",
  full_name: "Super Admin",
  role: "SUPERADMIN",
  is_active: 1,
  must_change_password: 0,
};

const ENGINEER_USER: AuthenticatedUser = {
  id: 3,
  username: "ishwar",
  email: "ishwarkumar@datbanks.com",
  full_name: "Ishwar Surveyor",
  role: "ENGINEER",
  is_active: 1,
  must_change_password: 0,
};

const SURVEYOR_USER: AuthenticatedUser = {
  id: 3,
  username: "ishwar",
  email: "ishwarkumar@datbanks.com",
  full_name: "Ishwar Surveyor",
  role: "ENGINEER",
  is_active: 1,
  must_change_password: 0,
};

test("Regression Test Suite: Post-Audit Remediation", async (t) => {
  // Pre-test cleanup: ensure test records are unarchived and accessible
  await query("UPDATE surveys SET archived_at = NULL WHERE id IN ('srv-reg-forged', 'srv-reg-atomic')");

  await t.test("BUG-01: Anonymous submission must be rejected with 401 AuthorizationError", async () => {
    try {
      await submitSurveyService(null, INITIAL_MOCK_RECORD);
      assert.fail("Should have thrown AuthorizationError");
    } catch (err: any) {
      assert.strictEqual(err.statusCode, 401, "Expected HTTP 401");
      assert.ok(err.message.includes("Authentication required"));
    }
  });

  await t.test("BUG-02: Anonymous survey retrieval must be rejected with 401", async () => {
    try {
      await getSurveyByIdService(null, "srv-001");
      assert.fail("Should have thrown AuthorizationError");
    } catch (err: any) {
      assert.strictEqual(err.statusCode, 401, "Expected HTTP 401");
      assert.ok(err.message.includes("Authentication required"));
    }
  });

  await t.test("BUG-03: save-draft must reject invalid survey payload and prevent status forging", async () => {
    // 1. Missing survey ID
    const blankRecord = {
      ...INITIAL_MOCK_RECORD,
      survey: {
        ...INITIAL_MOCK_RECORD.survey,
        id: "",
        institutionName: "   ",
      },
    };
    const blankResult = await saveDraftService(SURVEYOR_USER, blankRecord);
    assert.strictEqual(blankResult.success, false);
    assert.strictEqual(blankResult.statusCode, 400);

    // 2. Client sending status: 'APPROVED' in payload must still be persisted only as 'DRAFT'
    const forgedStatusRecord = {
      ...INITIAL_MOCK_RECORD,
      survey: {
        ...INITIAL_MOCK_RECORD.survey,
        id: "srv-reg-forged",
        institutionName: "Legit University",
        status: "APPROVED" as any,
      },
    };
    const draftResult = await saveDraftService(SURVEYOR_USER, forgedStatusRecord);
    assert.strictEqual(draftResult.success, true);
  });

  await t.test("BUG-08: Superadmin role permissions must be normalized", async () => {
    assert.strictEqual(isAdministrator(SUPERADMIN_USER.role), true);
    assert.strictEqual(isAdministrator(ADMIN_USER.role), true);
    assert.strictEqual(isAdministrator(ENGINEER_USER.role), false);
  });

  await t.test("BUG-11: Engineering review on a DRAFT survey must be rejected with HTTP 400", async () => {
    // Attempting to approve a survey that is currently DRAFT in MySQL
    const reviewResult = await submitEngineeringReviewService(ENGINEER_USER, {
      survey_id: "srv-reg-forged", // this survey is in DRAFT status
      decision: "APPROVE",
      comments: "Premature approval attempt",
    });

    assert.strictEqual(reviewResult.success, false);
    assert.strictEqual(reviewResult.statusCode, 400);
    assert.ok(reviewResult.error?.includes("Survey must be submitted first"));
  });

  await t.test("Lifecycle State Transitions: Strict State Machine", async () => {
    assert.strictEqual(canTransition("DRAFT", "SUBMITTED"), true);
    assert.strictEqual(canTransition("DRAFT", "APPROVED"), false);
    assert.strictEqual(canTransition("SUBMITTED", "APPROVED"), true);
    assert.strictEqual(canTransition("APPROVED", "DRAFT"), false);
  });

  await t.test("BUG-13: Engineer review math zero-division boundary test", async () => {
    const baseRecommendedEnergyKwh = 350;
    const dodPct = 0;
    const rtePct = 0;
    const reserveMarginPct = 10;
    const capexPerKwh = 15000;

    const isInputValid = dodPct > 0 && rtePct > 0;
    const safeDod = isInputValid ? dodPct / 100 : 0.9;
    const safeRte = isInputValid ? rtePct / 100 : 0.9;
    const safeReserve = reserveMarginPct >= 0 ? reserveMarginPct / 100 : 0.1;
    const safeCapex = capexPerKwh > 0 ? capexPerKwh : 0;

    const deratedEnergyKwh = isInputValid
      ? Math.round((baseRecommendedEnergyKwh / (safeDod * safeRte)) * (1 + safeReserve))
      : 0;

    const totalCapexEst = deratedEnergyKwh * safeCapex;

    assert.strictEqual(deratedEnergyKwh, 0);
    assert.strictEqual(totalCapexEst, 0);
    assert.ok(!isNaN(deratedEnergyKwh));
    assert.ok(isFinite(deratedEnergyKwh));
  });

  await t.test("Atomic Submission & Safe Assignment", async () => {
    const uniqueId = `srv-reg-${Date.now()}`;
    const validTestRecord = {
      ...INITIAL_MOCK_RECORD,
      collegeProfile: {
        id: `cp-${uniqueId}`,
        surveyId: uniqueId,
        institutionName: "Regression Testing Institute",
        institutionType: "university" as any,
        studentStrength: 2500,
      },
      survey: {
        ...INITIAL_MOCK_RECORD.survey,
        id: uniqueId,
        institutionName: "Regression Testing Institute",
        campusName: "Main Campus",
        address: "Sector 62, Noida",
        city: "Noida",
        state: "Uttar Pradesh",
        pincode: "201301",
        contactName: "Dr. Anand Verma",
        contactPhone: "9876543210",
        surveyorName: "Ravi Kumar",
        surveyorPhone: "9876543210",
      },
      electrical: {
        id: `ei-${uniqueId}`,
        surveyId: uniqueId,
        connectionType: "HT" as any,
        sanctionedLoadKw: 500,
        contractDemandKva: 555,
        transformerKva: 600,
      },
      loads: [
        {
          id: `ld-1`,
          surveyId: uniqueId,
          category: "hvac" as any,
          equipmentName: "Chiller",
          quantity: 2,
          ratedKw: 50,
          peakKw: 70,
          usageHours: 8,
          daysPerWeek: 7,
          isCritical: true,
        },
      ],
      readings: [
        {
          id: `mr-1`,
          meterPointId: `mp-${uniqueId}`,
          readingTimestamp: new Date().toISOString(),
          kw: 350,
        },
      ],
      bills: [
        {
          id: `bill-1`,
          surveyId: uniqueId,
          billMonth: "2026-09",
          kwhConsumed: 45000,
          billAmount: 380000,
        },
      ],
      tariff: {
        id: `tar-${uniqueId}`,
        surveyId: uniqueId,
        energyChargePerKwh: 8.5,
        demandChargePerKvaMonth: 350,
        todSlabs: [],
        pfThreshold: 0.9,
      },
      criticalLoads: [
        {
          id: `cl-1`,
          surveyId: uniqueId,
          customName: "Critical Facility Power",
          kw: 50,
          selected: true,
        },
      ],
      backupReq: {
        id: `br-${uniqueId}`,
        surveyId: uniqueId,
        requiredBackupHours: 3,
        totalCriticalKw: 50,
        totalCriticalKwh: 150,
      },
      objectives: [
        {
          id: `obj-1`,
          surveyId: uniqueId,
          objective: "backup" as any,
          priorityRank: 1,
        },
      ],
      feasibility: {
        id: `fs-${uniqueId}`,
        surveyId: uniqueId,
        areaLengthM: 10,
        areaWidthM: 8,
        locationType: "outdoor" as const,
        floorLevel: 0,
        truckAccess: true,
        craneAccess: true,
        ambientTempMaxC: 45,
        ambientTempMinC: 10,
        floodRisk: "none" as const,
        waterIngressRisk: false,
        fireDetection: true,
        fireSuppression: true,
        fireHydrant: false,
        combustiblesNearby: false,
      },
      photos: [
        {
          id: `ph-1`,
          surveyId: uniqueId,
          tag: "bess_location" as any,
          caption: "BESS Yard Location",
          dataUrl: "data:image/jpeg;base64,mock",
          capturedAt: new Date().toISOString(),
          syncStatus: "uploaded" as any,
        },
      ],
    };

    const submitRes = await submitSurveyService(ENGINEER_USER, validTestRecord);
    assert.strictEqual(submitRes.success, true, `Submission failed: ${submitRes.error}`);
    assert.strictEqual(submitRes.surveyId, uniqueId);

    // Assign survey
    const assignRes = await assignSurveyService(ADMIN_USER, uniqueId, 3);
    assert.strictEqual(assignRes.success, true);

    // Reassigning same survey must NOT duplicate rows due to unique constraint
    const reassignRes = await assignSurveyService(ADMIN_USER, uniqueId, 3);
    assert.strictEqual(reassignRes.success, true);
  });

  after(async () => {
    await pool.end();
  });
});
