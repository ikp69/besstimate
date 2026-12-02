// ==============================================================================
// Rollback Script: Reverts Stage 4 Calculation Architecture Migration
// ==============================================================================

import pool, { query } from "../src/lib/mysql";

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

export async function rollbackMigration() {
  console.log("============================================================");
  console.log("Starting Rollback of Stage 4 Schema Migration");
  console.log("============================================================");

  // 1. Drop all triggers
  console.log("\n[1/4] Dropping triggers...");
  await query("DROP TRIGGER IF EXISTS trg_calc_runs_no_update");
  await query("DROP TRIGGER IF EXISTS trg_calc_runs_no_delete");
  await query("DROP TRIGGER IF EXISTS trg_assumption_versions_immutable");
  await query("DROP TRIGGER IF EXISTS trg_assumption_versions_no_delete");
  await query("DROP TRIGGER IF EXISTS trg_report_snapshots_no_delete");
  await query("DROP TRIGGER IF EXISTS trg_report_snapshots_immutability");
  console.log("✓ Triggers dropped.");

  // 2. Drop constraints and index from surveys
  console.log("\n[2/4] Removing foreign keys and indexes from surveys...");
  if (await constraintExists("surveys", "fk_surveys_current_calc_run_composite")) {
    await query("ALTER TABLE surveys DROP FOREIGN KEY fk_surveys_current_calc_run_composite");
    console.log("✓ Dropped fk_surveys_current_calc_run_composite");
  }

  if (await indexExists("surveys", "idx_surveys_calc_run")) {
    await query("ALTER TABLE surveys DROP INDEX idx_surveys_calc_run");
    console.log("✓ Dropped idx_surveys_calc_run");
  }

  // 3. Drop tables in dependency order
  console.log("\n[3/4] Dropping architecture tables...");
  await query("DROP TABLE IF EXISTS report_snapshots");
  console.log("✓ Dropped report_snapshots");
  await query("DROP TABLE IF EXISTS calculation_runs");
  console.log("✓ Dropped calculation_runs");
  await query("DROP TABLE IF EXISTS assumption_versions");
  console.log("✓ Dropped assumption_versions");

  console.log("\n[4/4] Rollback completed.");
  console.log("============================================================");
}

if (require.main === module) {
  rollbackMigration()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Rollback failed:", err);
      await pool.end();
      process.exit(1);
    });
}
