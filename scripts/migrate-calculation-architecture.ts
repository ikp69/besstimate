// ==============================================================================
// Stage 4: Database Schema Migration & Legacy Backfill Pipeline
// Target: MariaDB 10.11.19
// Implements: Document 14 R3 Architecture Specifications (P0.1, P0.2, P0.3, P0.4)
// ==============================================================================

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import pool, { query } from "../src/lib/mysql";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
import {
  calculateAuthoritativeResults,
  computeInputHash,
  extractCanonicalInput,
} from "../src/services/calculation-service";

async function columnExists(table: string, column: string): Promise<boolean> {
  const rows = await query<any[]>(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
    [table, column]
  );
  return rows.length > 0;
}

async function constraintExists(table: string, constraint: string): Promise<boolean> {
  const rows = await query<any[]>(
    "SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?",
    [table, constraint]
  );
  return rows.length > 0;
}

async function indexExists(table: string, indexName: string): Promise<boolean> {
  const rows = await query<any[]>(
    "SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?",
    [table, indexName]
  );
  return rows.length > 0;
}

export async function runMigration() {
  console.log("============================================================");
  console.log("Starting Stage 4 Schema Migration & Legacy Data Backfill");
  console.log("============================================================");

  // --------------------------------------------------------------------------
  // Step 1: Create assumption_versions Table
  // --------------------------------------------------------------------------
  console.log("\n[Step 1/7] Creating assumption_versions table...");
  await query(`
    CREATE TABLE IF NOT EXISTS assumption_versions (
      id INT(11) AUTO_INCREMENT PRIMARY KEY,
      version_code VARCHAR(64) NOT NULL UNIQUE,
      is_active TINYINT(1) NOT NULL DEFAULT 0,
      active_slot TINYINT(1) AS (IF(is_active = 1, 1, NULL)) VIRTUAL,
      assumptions_json LONGTEXT NOT NULL CHECK (JSON_VALID(assumptions_json)),
      created_by INT(11) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT uq_single_active_assumption UNIQUE (active_slot),
      CONSTRAINT fk_assump_created_by FOREIGN KEY (created_by) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
  `);
  console.log("✓ assumption_versions table ready.");

  // --------------------------------------------------------------------------
  // Step 2: Seed Baseline Active Assumption Version
  // --------------------------------------------------------------------------
  console.log("\n[Step 2/7] Seeding baseline active assumption version...");
  const existingActive = await query<any[]>(
    "SELECT id, version_code FROM assumption_versions WHERE is_active = 1 LIMIT 1"
  );
  if (existingActive.length === 0) {
    // Admin user id 1 is the author
    await query(
      `INSERT INTO assumption_versions (version_code, is_active, assumptions_json, created_by)
       VALUES (?, 1, ?, 1)`,
      ["COMMERCIAL-2026-Q4-V1", JSON.stringify(DEFAULT_ASSUMPTIONS)]
    );
    console.log("✓ Baseline assumption version COMMERCIAL-2026-Q4-V1 inserted as ACTIVE.");
  } else {
    console.log(`✓ Active assumption version already present: ${existingActive[0].version_code} (id: ${existingActive[0].id})`);
  }

  // --------------------------------------------------------------------------
  // Step 3: Create calculation_runs Table
  // --------------------------------------------------------------------------
  console.log("\n[Step 3/7] Creating calculation_runs table...");
  await query(`
    CREATE TABLE IF NOT EXISTS calculation_runs (
      id VARCHAR(64) PRIMARY KEY,
      survey_id VARCHAR(64) NOT NULL,
      survey_input_hash CHAR(64) NOT NULL,
      engine_version VARCHAR(32) NOT NULL,
      assumption_version_id INT(11) NOT NULL,
      assumptions_applied LONGTEXT NOT NULL CHECK (JSON_VALID(assumptions_applied)),
      viability_output LONGTEXT NOT NULL CHECK (JSON_VALID(viability_output)),
      sizing_output LONGTEXT NOT NULL CHECK (JSON_VALID(sizing_output)),
      bom_output LONGTEXT NOT NULL CHECK (JSON_VALID(bom_output)),
      provenance ENUM('VERIFIED_SERVER_RUN', 'LEGACY_RECONSTRUCTED') NOT NULL DEFAULT 'VERIFIED_SERVER_RUN',
      triggered_by_action VARCHAR(50) NOT NULL,
      created_by INT(11) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_calc_run_survey (id, survey_id),
      CONSTRAINT fk_calc_survey FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE RESTRICT,
      CONSTRAINT fk_calc_assump FOREIGN KEY (assumption_version_id) REFERENCES assumption_versions(id),
      CONSTRAINT fk_calc_user FOREIGN KEY (created_by) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
  `);
  console.log("✓ calculation_runs table ready with composite ownership key.");

  // --------------------------------------------------------------------------
  // Step 4: Alter surveys Table (Soft-archival & Composite Foreign Key)
  // --------------------------------------------------------------------------
  console.log("\n[Step 4/7] Updating surveys table columns and constraints...");
  if (!(await columnExists("surveys", "archived_at"))) {
    await query("ALTER TABLE surveys ADD COLUMN archived_at DATETIME NULL");
    console.log("  + Added surveys.archived_at");
  }
  if (!(await columnExists("surveys", "archived_by"))) {
    await query("ALTER TABLE surveys ADD COLUMN archived_by INT(11) NULL");
    console.log("  + Added surveys.archived_by");
  }
  if (!(await columnExists("surveys", "current_calculation_run_id"))) {
    await query("ALTER TABLE surveys ADD COLUMN current_calculation_run_id VARCHAR(64) NULL");
    console.log("  + Added surveys.current_calculation_run_id");
  }

  if (!(await indexExists("surveys", "idx_surveys_calc_run"))) {
    await query("ALTER TABLE surveys ADD INDEX idx_surveys_calc_run (current_calculation_run_id, id)");
    console.log("  + Added idx_surveys_calc_run index");
  } else {
    console.log("  ✓ idx_surveys_calc_run index already exists");
  }

  if (!(await constraintExists("surveys", "fk_surveys_current_calc_run_composite"))) {
    await query(`
      ALTER TABLE surveys
      ADD CONSTRAINT fk_surveys_current_calc_run_composite
      FOREIGN KEY (current_calculation_run_id, id)
      REFERENCES calculation_runs(id, survey_id)
      ON DELETE RESTRICT;
    `);
    console.log("  + Added fk_surveys_current_calc_run_composite constraint");
  } else {
    console.log("  ✓ fk_surveys_current_calc_run_composite already exists");
  }

  // --------------------------------------------------------------------------
  // Step 5: Create report_snapshots Table
  // --------------------------------------------------------------------------
  console.log("\n[Step 5/7] Creating report_snapshots table...");
  await query(`
    CREATE TABLE IF NOT EXISTS report_snapshots (
      id VARCHAR(64) PRIMARY KEY,
      survey_id VARCHAR(64) NOT NULL,
      calculation_run_id VARCHAR(64) NOT NULL,
      report_version INT(11) NOT NULL DEFAULT 1,
      template_version VARCHAR(32) NOT NULL,
      status ENUM('DRAFT', 'ISSUED', 'SUPERSEDED') NOT NULL DEFAULT 'DRAFT',
      report_payload LONGTEXT NOT NULL CHECK (JSON_VALID(report_payload)),
      document_artifact_hash CHAR(64) NOT NULL,
      document_html_blob LONGTEXT NULL,
      issued_at DATETIME NULL,
      issued_by INT(11) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_report_calc_composite 
        FOREIGN KEY (calculation_run_id, survey_id) 
        REFERENCES calculation_runs(id, survey_id) 
        ON DELETE RESTRICT,
      CONSTRAINT fk_rep_survey FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE RESTRICT,
      CONSTRAINT fk_rep_user FOREIGN KEY (issued_by) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
  `);
  console.log("✓ report_snapshots table ready.");

  // --------------------------------------------------------------------------
  // Step 6: Create Database Immutability Triggers
  // --------------------------------------------------------------------------
  console.log("\n[Step 6/7] Creating database immutability triggers...");

  // Calculation Runs Triggers
  await query("DROP TRIGGER IF EXISTS trg_calc_runs_no_update");
  await query(`
    CREATE TRIGGER trg_calc_runs_no_update
    BEFORE UPDATE ON calculation_runs
    FOR EACH ROW
    BEGIN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'calculation_runs is strictly immutable: UPDATE is forbidden.';
    END
  `);

  await query("DROP TRIGGER IF EXISTS trg_calc_runs_no_delete");
  await query(`
    CREATE TRIGGER trg_calc_runs_no_delete
    BEFORE DELETE ON calculation_runs
    FOR EACH ROW
    BEGIN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'calculation_runs is strictly immutable: DELETE is forbidden.';
    END
  `);

  // Assumption Versions Triggers
  await query("DROP TRIGGER IF EXISTS trg_assumption_versions_immutable");
  await query(`
    CREATE TRIGGER trg_assumption_versions_immutable
    BEFORE UPDATE ON assumption_versions
    FOR EACH ROW
    BEGIN
      IF (NEW.version_code != OLD.version_code) OR 
         (NEW.assumptions_json != OLD.assumptions_json) OR 
         (NEW.created_by != OLD.created_by) OR 
         (NEW.created_at != OLD.created_at) THEN
        SIGNAL SQLSTATE '45000' 
        SET MESSAGE_TEXT = 'Assumption version content is strictly immutable. To modify assumptions, insert a new version.';
      END IF;
    END
  `);

  await query("DROP TRIGGER IF EXISTS trg_assumption_versions_no_delete");
  await query(`
    CREATE TRIGGER trg_assumption_versions_no_delete
    BEFORE DELETE ON assumption_versions
    FOR EACH ROW
    BEGIN
      IF OLD.is_active = 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot delete active assumption version.';
      END IF;
    END
  `);

  // Report Snapshots Triggers
  await query("DROP TRIGGER IF EXISTS trg_report_snapshots_no_delete");
  await query(`
    CREATE TRIGGER trg_report_snapshots_no_delete
    BEFORE DELETE ON report_snapshots
    FOR EACH ROW
    BEGIN
      IF OLD.status IN ('ISSUED', 'SUPERSEDED') THEN
        SIGNAL SQLSTATE '45000' 
        SET MESSAGE_TEXT = 'Strict immutability violation: Issued or superseded commercial report snapshots cannot be deleted.';
      END IF;
    END
  `);

  await query("DROP TRIGGER IF EXISTS trg_report_snapshots_immutability");
  await query(`
    CREATE TRIGGER trg_report_snapshots_immutability
    BEFORE UPDATE ON report_snapshots
    FOR EACH ROW
    BEGIN
      -- 1. Superseded reports are terminal: ZERO updates allowed
      IF OLD.status = 'SUPERSEDED' THEN
        SIGNAL SQLSTATE '45000' 
        SET MESSAGE_TEXT = 'Terminal state violation: A SUPERSEDED report snapshot is completely immutable.';
      END IF;

      -- 2. If status was ISSUED:
      IF OLD.status = 'ISSUED' THEN
        IF NEW.status != 'SUPERSEDED' THEN
          SIGNAL SQLSTATE '45000' 
          SET MESSAGE_TEXT = 'Invalid transition: An ISSUED report can only transition to SUPERSEDED.';
        END IF;

        -- Forbid mutating any data, payload, or audit column during supersession:
        IF (NEW.id != OLD.id) OR
           (NEW.survey_id != OLD.survey_id) OR
           (NEW.calculation_run_id != OLD.calculation_run_id) OR
           (NEW.report_version != OLD.report_version) OR
           (NEW.template_version != OLD.template_version) OR
           (NEW.report_payload != OLD.report_payload) OR
           (NEW.document_artifact_hash != OLD.document_artifact_hash) OR
           (NEW.issued_at != OLD.issued_at) OR
           (NEW.issued_by != OLD.issued_by) OR
           (NEW.created_at != OLD.created_at) THEN
          SIGNAL SQLSTATE '45000' 
          SET MESSAGE_TEXT = 'Payload tamper violation: Transitioning an ISSUED report to SUPERSEDED prohibits mutating any data, payload, or audit column.';
        END IF;
      END IF;
    END
  `);
  console.log("✓ All 6 database immutability triggers installed.");

  // --------------------------------------------------------------------------
  // Step 7: Backfill Existing Surveys (Legacy Data Policy)
  // --------------------------------------------------------------------------
  console.log("\n[Step 7/7] Executing legacy survey backfill policy...");
  const activeAssumpRow = await query<any[]>(
    "SELECT id, assumptions_json FROM assumption_versions WHERE is_active = 1 LIMIT 1"
  );
  const activeAssumpId = activeAssumpRow[0].id;
  const activeAssumptions = typeof activeAssumpRow[0].assumptions_json === "string" 
    ? JSON.parse(activeAssumpRow[0].assumptions_json) 
    : activeAssumpRow[0].assumptions_json;

  const existingSurveys = await query<any[]>(
    "SELECT id, survey_data, created_by, current_calculation_run_id FROM surveys"
  );

  let backfilledCount = 0;
  for (const s of existingSurveys) {
    if (s.current_calculation_run_id) {
      console.log(`  - Survey ${s.id}: already linked to run ${s.current_calculation_run_id}`);
      continue;
    }

    if (!s.survey_data) {
      console.log(`  - Survey ${s.id}: no survey_data found, skipping run creation`);
      continue;
    }

    try {
      const parsedData = typeof s.survey_data === "string" ? JSON.parse(s.survey_data) : s.survey_data;
      const canonicalInput = extractCanonicalInput(parsedData);
      const canonicalHash = computeInputHash(canonicalInput, activeAssumptions);
      const runId = `RUN-LEGACY-${s.id}`;

      // Execute authoritative calculation with active assumptions
      const calcOutput = await calculateAuthoritativeResults(parsedData, undefined, activeAssumptions);

      // Check if this legacy run already exists
      const existingRun = await query<any[]>(
        "SELECT id FROM calculation_runs WHERE id = ?",
        [runId]
      );

      if (existingRun.length === 0) {
        const params = [
          runId,
          s.id,
          canonicalHash,
          calcOutput.engineVersion,
          activeAssumpId,
          JSON.stringify(calcOutput.assumptions),
          JSON.stringify(calcOutput.viability),
          JSON.stringify(calcOutput.sizing),
          JSON.stringify(calcOutput.boms),
          "LEGACY_RECONSTRUCTED",
          "LEGACY_MIGRATION",
          s.created_by ?? 1,
        ];
        const undefIdx = params.findIndex((p) => p === undefined);
        if (undefIdx !== -1) {
          throw new Error(`Parameter index ${undefIdx} is undefined!`);
        }
        await query(
          `INSERT INTO calculation_runs (
            id, survey_id, survey_input_hash, engine_version,
            assumption_version_id, assumptions_applied,
            viability_output, sizing_output, bom_output,
            provenance, triggered_by_action, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          params
        );
      }

      // Link survey to authoritative calculation run
      await query(
        "UPDATE surveys SET current_calculation_run_id = ? WHERE id = ?",
        [runId, s.id]
      );

      console.log(`  ✓ Survey ${s.id}: linked to backfilled run ${runId} (LEGACY_RECONSTRUCTED)`);
      backfilledCount++;
    } catch (err: any) {
      console.warn(`  ⚠ Survey ${s.id}: failed to backfill: ${err.message}`);
    }
  }

  console.log(`✓ Legacy backfill complete. Processed ${backfilledCount} surveys.`);
  console.log("\n============================================================");
  console.log("Stage 4 Schema Migration & Legacy Backfill Successfully Complete!");
  console.log("============================================================");
}

// Allow direct CLI execution
if (require.main === module) {
  runMigration()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Migration failed:", err);
      await pool.end();
      process.exit(1);
    });
}
