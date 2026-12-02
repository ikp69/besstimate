// ==============================================================================
// Stage 4 Verification Test Suite: Database Invariants & Immutability Triggers
// Tests MariaDB 10.11 enforcement of P0.1, P0.2, P0.3, and P0.4
// ==============================================================================

import test, { after } from "node:test";
import assert from "node:assert/strict";
import pool, { query } from "../src/lib/mysql";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";

after(async () => {
  await pool.end();
});

test("Invariant P0.1: Unique constraint uq_single_active_assumption prevents multiple active assumption versions", async () => {
  // Verify there is an active assumption
  const activeRows = await query<any[]>("SELECT id, version_code FROM assumption_versions WHERE is_active = 1");
  assert.ok(activeRows.length === 1, "There must be exactly one active assumption version");

  // Attempt to insert a second active version
  let insertError: any = null;
  try {
    await query(
      `INSERT INTO assumption_versions (version_code, is_active, assumptions_json, created_by)
       VALUES (?, 1, ?, 1)`,
      ["INVARIANT-TEST-CONFLICTING-ACTIVE", JSON.stringify(DEFAULT_ASSUMPTIONS)]
    );
  } catch (err: any) {
    insertError = err;
  }

  assert.ok(insertError, "Database must reject inserting a second active assumption version");
  assert.match(
    insertError.message,
    /Duplicate entry.*uq_single_active_assumption/i,
    "Must fail with duplicate entry on virtual unique index uq_single_active_assumption"
  );
});

test("Invariant P0.2: Composite foreign key prevents cross-survey calculation run link", async () => {
  const surveyIdA = `test-survey-a-${Date.now()}`;
  const surveyIdB = `test-survey-b-${Date.now()}`;
  const runIdB = `test-run-b-${Date.now()}`;

  // 1. Create two surveys
  await query(
    "INSERT INTO surveys (id, institution_name, status) VALUES (?, 'Survey A', 'DRAFT')",
    [surveyIdA]
  );
  await query(
    "INSERT INTO surveys (id, institution_name, status) VALUES (?, 'Survey B', 'DRAFT')",
    [surveyIdB]
  );

  const activeAssump = await query<any[]>("SELECT id FROM assumption_versions WHERE is_active = 1 LIMIT 1");

  // 2. Insert calculation run belonging to Survey B
  await query(
    `INSERT INTO calculation_runs (
      id, survey_id, survey_input_hash, engine_version,
      assumption_version_id, assumptions_applied,
      viability_output, sizing_output, bom_output,
      provenance, triggered_by_action, created_by
    ) VALUES (?, ?, 'dummyhash', 'v1.0.0-baseline', ?, '{}', '{}', '[]', '{}', 'VERIFIED_SERVER_RUN', 'TEST', 1)`,
    [runIdB, surveyIdB, activeAssump[0].id]
  );

  // 3. Attempt to link Survey A's current_calculation_run_id to Survey B's calculation run
  // This must fail because Survey A has id != Survey B
  let crossLinkError: any = null;
  try {
    await query(
      "UPDATE surveys SET current_calculation_run_id = ? WHERE id = ?",
      [runIdB, surveyIdA]
    );
  } catch (err: any) {
    crossLinkError = err;
  }

  // Cleanup test records
  await query("UPDATE surveys SET current_calculation_run_id = NULL WHERE id = ?", [surveyIdB]);
  // Due to immutable trigger on calculation_runs, we test that trigger too in next test,
  // but for cleanup here we can clean after the trigger test or let it be.

  assert.ok(crossLinkError, "Database must reject linking Survey A to a calculation run of Survey B");
  assert.match(
    crossLinkError.message,
    /foreign key constraint fails.*fk_surveys_current_calc_run_composite/i,
    "Must fail composite foreign key check fk_surveys_current_calc_run_composite"
  );
});

test("Invariant P0.3: Triggers prevent UPDATE and DELETE on calculation_runs", async () => {
  const testSurveyId = `test-immut-${Date.now()}`;
  const testRunId = `test-run-immut-${Date.now()}`;
  const activeAssump = await query<any[]>("SELECT id FROM assumption_versions WHERE is_active = 1 LIMIT 1");

  await query(
    "INSERT INTO surveys (id, institution_name, status) VALUES (?, 'Test Immutability Survey', 'DRAFT')",
    [testSurveyId]
  );

  await query(
    `INSERT INTO calculation_runs (
      id, survey_id, survey_input_hash, engine_version,
      assumption_version_id, assumptions_applied,
      viability_output, sizing_output, bom_output,
      provenance, triggered_by_action, created_by
    ) VALUES (?, ?, 'dummyhash', 'v1.0.0-baseline', ?, '{}', '{}', '[]', '{}', 'VERIFIED_SERVER_RUN', 'TEST', 1)`,
    [testRunId, testSurveyId, activeAssump[0].id]
  );

  // Attempt UPDATE on calculation_runs
  let updateError: any = null;
  try {
    await query("UPDATE calculation_runs SET engine_version = 'tampered' WHERE id = ?", [testRunId]);
  } catch (err: any) {
    updateError = err;
  }

  assert.ok(updateError, "Database must reject UPDATE on calculation_runs");
  assert.match(
    updateError.message,
    /calculation_runs is strictly immutable: UPDATE is forbidden/i,
    "Must be blocked by trg_calc_runs_no_update"
  );

  // Attempt DELETE on calculation_runs
  let deleteError: any = null;
  try {
    await query("DELETE FROM calculation_runs WHERE id = ?", [testRunId]);
  } catch (err: any) {
    deleteError = err;
  }

  assert.ok(deleteError, "Database must reject DELETE on calculation_runs");
  assert.match(
    deleteError.message,
    /calculation_runs is strictly immutable: DELETE is forbidden/i,
    "Must be blocked by trg_calc_runs_no_delete"
  );
});

test("Invariant P0.4: Triggers protect report_snapshots immutability and state transitions", async () => {
  const testSurveyId = `test-rep-immut-${Date.now()}`;
  const testRunId = `test-rep-run-${Date.now()}`;
  const testRepId = `test-snap-${Date.now()}`;
  const activeAssump = await query<any[]>("SELECT id FROM assumption_versions WHERE is_active = 1 LIMIT 1");

  await query(
    "INSERT INTO surveys (id, institution_name, status) VALUES (?, 'Report Invariant Survey', 'DRAFT')",
    [testSurveyId]
  );

  await query(
    `INSERT INTO calculation_runs (
      id, survey_id, survey_input_hash, engine_version,
      assumption_version_id, assumptions_applied,
      viability_output, sizing_output, bom_output,
      provenance, triggered_by_action, created_by
    ) VALUES (?, ?, 'dummyhash', 'v1.0.0-baseline', ?, '{}', '{}', '[]', '{}', 'VERIFIED_SERVER_RUN', 'TEST', 1)`,
    [testRunId, testSurveyId, activeAssump[0].id]
  );

  // Create an ISSUED report snapshot
  await query(
    `INSERT INTO report_snapshots (
      id, survey_id, calculation_run_id, report_version,
      template_version, status, report_payload,
      document_artifact_hash, issued_at, issued_by
    ) VALUES (?, ?, ?, 1, 'v1', 'ISSUED', '{"title":"Official"}', 'hash123', NOW(), 1)`,
    [testRepId, testSurveyId, testRunId]
  );

  // 1. Attempt DELETE on ISSUED snapshot — must fail
  let deleteIssuedErr: any = null;
  try {
    await query("DELETE FROM report_snapshots WHERE id = ?", [testRepId]);
  } catch (err: any) {
    deleteIssuedErr = err;
  }
  assert.ok(deleteIssuedErr, "Cannot delete ISSUED snapshot");
  assert.match(deleteIssuedErr.message, /Strict immutability violation/i);

  // 2. Attempt modifying report_payload while status is ISSUED — must fail
  let tamperPayloadErr: any = null;
  try {
    await query("UPDATE report_snapshots SET report_payload = '{\"tampered\":true}' WHERE id = ?", [testRepId]);
  } catch (err: any) {
    tamperPayloadErr = err;
  }
  assert.ok(tamperPayloadErr, "Cannot tamper payload on ISSUED snapshot");

  // 3. Transition ISSUED -> SUPERSEDED without payload modification — must succeed
  await query("UPDATE report_snapshots SET status = 'SUPERSEDED' WHERE id = ?", [testRepId]);

  const updatedRow = await query<any[]>("SELECT status FROM report_snapshots WHERE id = ?", [testRepId]);
  assert.equal(updatedRow[0].status, "SUPERSEDED", "Transition to SUPERSEDED must succeed");

  // 4. Attempt ANY modification once in SUPERSEDED — must fail (terminal state)
  let terminalUpdateErr: any = null;
  try {
    await query("UPDATE report_snapshots SET template_version = 'tampered' WHERE id = ?", [testRepId]);
  } catch (err: any) {
    terminalUpdateErr = err;
  }
  assert.ok(terminalUpdateErr, "SUPERSEDED snapshot is strictly terminal and immutable");
  assert.match(terminalUpdateErr.message, /Terminal state violation/i);

  // 5. Attempt DELETE once SUPERSEDED — must fail
  let deleteSuperErr: any = null;
  try {
    await query("DELETE FROM report_snapshots WHERE id = ?", [testRepId]);
  } catch (err: any) {
    deleteSuperErr = err;
  }
  assert.ok(deleteSuperErr, "Cannot delete SUPERSEDED snapshot");
  assert.match(deleteSuperErr.message, /Strict immutability violation/i);
});
