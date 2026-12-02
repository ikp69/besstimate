// ============================================================
// End-to-End Anti-Tamper & Server Authority Integration Tests
// Validates Stage 3: Proves backend enforces calculation authority
// ============================================================

import test, { after } from "node:test";
import assert from "node:assert/strict";
import pool, { query } from "../src/lib/mysql";
import { submitSurveyService } from "../src/services/submission-service";
import { submitEngineeringReviewService } from "../src/services/review-service";
import {
  MOCK_SURVEY,
  MOCK_ELECTRICAL,
  MOCK_DG_SETS,
  MOCK_SOLAR,
  MOCK_OUTAGE,
  MOCK_LOAD_ITEMS,
  MOCK_METER_POINT,
  MOCK_READINGS,
  MOCK_BILLS,
  MOCK_TARIFF,
  MOCK_CRITICAL_LOADS,
  MOCK_BACKUP_REQ,
  MOCK_OBJECTIVES,
  MOCK_FEASIBILITY,
  MOCK_PHOTOS,
} from "../src/lib/mock-data";
import type { SurveyRecord } from "../src/lib/survey-context";
import type { AuthenticatedUser } from "../src/domain/auth/roles";

const testSurveyId = `srv-anti-tamper-${Date.now()}`;

const testSurveyor: AuthenticatedUser = {
  id: 3,
  username: "ishwar",
  email: "ishwar@lithon.in",
  role: "ENGINEER",
  full_name: "Ishwar Kumar Pal",
  phone: "9876543210",
  is_active: 1,
  must_change_password: 0,
};

const testReviewer: AuthenticatedUser = {
  id: 1,
  username: "admin",
  email: "admin@lithon.in",
  role: "ADMIN", // Admin role avoids self-approval constraints
  full_name: "Lith-On Administrator",
  phone: "9811044552",
  is_active: 1,
  must_change_password: 0,
};

import { buildAietRecord as buildApexUniversityRecord } from "./populate-aiet-survey";

function createCleanSurveyRecord(id: string): SurveyRecord {
  const base = buildApexUniversityRecord();
  base.survey.id = id;
  base.survey.institutionName = "Anti-Tamper Institute of Technology";
  base.survey.campusName = "Cyber Security Wing";
  base.survey.status = "draft" as any;
  base.electrical.surveyId = id;
  return base;
}

test("Stage 3 Integration: submitSurveyService overwrites tampered client outputs in MySQL", async () => {
  const record = createCleanSurveyRecord(testSurveyId);

  // Inject malicious client-side figures
  record.viability = {
    verdict: "green",
    annualNetSavings: 999999999,  // Tampered ₹99.9 Cr
    installedCostEstimate: 1,     // Tampered ₹1
    simplePaybackYears: 0.0001,
    gateResults: [],
    valueStreams: {} as any,
    dataConfidence: "high",
    confidenceReasons: [],
    reasonsPlainLanguage: [],
    computedAt: new Date().toISOString(),
    id: "viab-fake",
    surveyId: testSurveyId,
  } as any;

  record.sizing = [
    {
      id: "fake-1",
      surveyId: testSurveyId,
      optionType: "recommended",
      powerKw: 99999,
      energyKwh: 999999,
      durationHours: 10,
      bindingUseCase: "Tampered Hack",
      breakdown: {} as any,
      computedAt: new Date().toISOString(),
    },
  ] as any;

  // Submit survey through backend service
  const submitRes = await submitSurveyService(testSurveyor, record);
  assert.equal(submitRes.success, true, `Submission should succeed: ${submitRes.error}`);

  // Query database directly to verify what was actually written to MySQL
  const dbRows = await query<any[]>("SELECT feasibility_status, survey_data FROM surveys WHERE id = ?", [testSurveyId]);
  assert.equal(dbRows.length, 1, "Survey row must exist in database");

  const savedSurveyData: SurveyRecord = JSON.parse(dbRows[0].survey_data);

  // Crucial assertions:
  // 1. Client-supplied tampered numbers MUST NOT be in MySQL!
  assert.notEqual(savedSurveyData.viability?.annualNetSavings, 999999999, "Tampered ₹99.9 Cr must be overwritten");
  assert.notEqual(savedSurveyData.viability?.installedCostEstimate, 1, "Tampered ₹1 CAPEX must be overwritten");
  assert.notEqual(savedSurveyData.sizing?.[0].powerKw, 99999, "Tampered 99999 kW power must be overwritten");

  // 2. Authoritative server calculation must be present
  assert.equal(savedSurveyData.sizing?.length, 3, "Database must store all 3 authoritative sizing options");
  assert.ok(savedSurveyData.viability?.annualNetSavings! > 0, "Real savings must be computed");
  assert.ok(savedSurveyData.viability?.installedCostEstimate! > 100000, "Real CAPEX must be computed");

  // 3. Metadata provenance must be attached
  const meta = (savedSurveyData as any).authoritativeMetadata;
  assert.ok(meta, "Authoritative metadata must be attached");
  assert.equal(meta.engineVersion, "v1.0.0-baseline");
  assert.equal(meta.inputHash.length, 64, "SHA-256 hash must be recorded");
});

test("Stage 3 Integration: submitEngineeringReviewService recalculates authoritatively on the server", async () => {
  // Engineer reviews the submitted survey with overrides
  const reviewPayload = {
    survey_id: testSurveyId,
    decision: "APPROVE" as const,
    comments: "Supervisory review approved with adjusted DoD and cost benchmark.",
    assumptions_override: {
      dodPercent: 85,
      roundTripEfficiency: 90,
      installedCostPerKwh: 24000,
      installedCostPerKw: 9500,
    },
    // Injected malicious client-side recalculated results
    recalculated_results: {
      attackerHacked: true,
      totalNetSavings: 88888888,
      fakeCapex: 10,
    },
  };

  const reviewRes = await submitEngineeringReviewService(testReviewer, reviewPayload);
  assert.equal(reviewRes.success, true, `Review should succeed: ${reviewRes.error}`);
  assert.equal(reviewRes.newStatus, "APPROVED");

  // Query database directly to verify what was written to engineering_reviews table
  const reviewRows = await query<any[]>(
    "SELECT decision, assumptions_override, recalculated_results FROM engineering_reviews WHERE survey_id = ?",
    [testSurveyId]
  );
  assert.equal(reviewRows.length, 1, "Review row must exist in database");

  const savedReview = reviewRows[0];
  assert.equal(savedReview.decision, "APPROVE");

  const savedRecalc = typeof savedReview.recalculated_results === "string" 
    ? JSON.parse(savedReview.recalculated_results) 
    : savedReview.recalculated_results;

  // Assertions:
  // 1. Attacker-controlled data must be completely absent
  assert.equal(savedRecalc.attackerHacked, undefined, "Injected client data must be discarded");
  assert.notEqual(savedRecalc.totalNetSavings, 88888888, "Injected savings must be discarded");

  // 2. Authoritative recalculation must be stored
  assert.equal(savedRecalc.engineVersion, "v1.0.0-baseline");
  assert.equal(savedRecalc.assumptions.dodPercent, 85, "Override DoD must be applied");
  assert.equal(savedRecalc.assumptions.installedCostPerKwh, 24000, "Override Capex rate must be applied");
  assert.ok(savedRecalc.sizing && savedRecalc.sizing.length === 3, "Sizing options must be recalculated");
  assert.ok(savedRecalc.boms && savedRecalc.boms.recommended, "BOM schedules must be recalculated");

  // 3. Verify that calculation_runs ledger recorded the review run
  const runRows = await query<any[]>(
    "SELECT id, provenance, triggered_by_action FROM calculation_runs WHERE survey_id = ? ORDER BY created_at DESC LIMIT 1",
    [testSurveyId]
  );
  assert.equal(runRows.length, 1, "Calculation run must exist in ledger");
  assert.equal(runRows[0].provenance, "VERIFIED_SERVER_RUN");
  assert.equal(runRows[0].triggered_by_action, "ENGINEER_REVIEW");

  // 4. Verify ON DELETE RESTRICT prevents hard deletion of survey
  let deleteError: any = null;
  try {
    await query("DELETE FROM surveys WHERE id = ?", [testSurveyId]);
  } catch (err: any) {
    deleteError = err;
  }
  assert.ok(deleteError, "Historical survey with calculation runs cannot be hard deleted");
  assert.match(deleteError.message, /foreign key constraint fails.*fk_calc_survey/i);

  // 5. Verify Soft Archival policy
  await query("UPDATE surveys SET archived_at = NOW(), archived_by = ? WHERE id = ?", [testReviewer.id, testSurveyId]);
  const [archivedSurvey] = await query<any[]>("SELECT archived_at, archived_by FROM surveys WHERE id = ?", [testSurveyId]);
  assert.ok(archivedSurvey.archived_at, "Survey must have archived_at timestamp");
  assert.equal(archivedSurvey.archived_by, testReviewer.id, "Survey must have archived_by user id");
});

after(async () => {
  await pool.end();
});

