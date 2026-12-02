import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import {
  createOrUpdateSurveyV2Service,
  switchSurveyActiveVersionService,
  resetSurveyV2Service,
} from "../src/services/survey-version-service";
import {
  getActiveAssumptions,
  createAndActivateAssumptionVersion,
  activateAssumptionVersion,
  getAssumptionVersionsHistory,
} from "../src/services/assumption-service";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
import { query } from "../src/lib/mysql";
import type { AuthenticatedUser } from "../src/domain/auth/roles";
import type { SurveyRecord } from "../src/lib/survey-context";

const adminUser: AuthenticatedUser = {
  id: 1,
  username: "admin",
  email: "admin@lithon.in",
  full_name: "Lead System Admin",
  role: "ADMIN",
  is_active: 1,
  must_change_password: 0,
};

async function runSurveyVersioningTests() {
  console.log("============================================================");
  console.log("⚡ BESStimate Step 2: Survey Form Inputs Versioning Test Suite");
  console.log("============================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, details?: any) {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName}`);
      if (details) console.error("   Details:", details);
      failed++;
    }
  }

  // Ensure COMMERCIAL-2026-OCT-18K is created and active in database
  const history = await getAssumptionVersionsHistory();
  const existing18k = history.find((h) => h.versionCode === "COMMERCIAL-2026-OCT-18K");
  if (!existing18k) {
    console.log("Creating active assumption version COMMERCIAL-2026-OCT-18K (@ ₹18,000/kWh)...");
    await createAndActivateAssumptionVersion({
      versionCode: "COMMERCIAL-2026-OCT-18K",
      assumptions: {
        ...DEFAULT_ASSUMPTIONS,
        installedCostPerKwh: 18000,
      },
      userId: 1,
    });
  } else if (!existing18k.isActive) {
    console.log("Activating assumption version COMMERCIAL-2026-OCT-18K...");
    await activateAssumptionVersion(existing18k.id, 1);
  }

  // Check 1: Verify Active System Assumption pricing benchmark
  const activeAssump = await getActiveAssumptions();
  const currentCost = activeAssump.assumptions.installedCostPerKwh ?? 18000;
  console.log(`Active Assumption Version: ${activeAssump.versionCode}`);
  console.log(`Battery Installed Cost per kWh: ₹${currentCost.toLocaleString("en-IN")}/kWh`);
  assert(
    currentCost >= 17000 &&
    currentCost <= 19000,
    "Active Assumption benchmark reflects current market price ~₹18,000/kWh",
    { costPerKwh: currentCost }
  );

  // Check 2: Fetch an active unarchived test survey from DB
  const surveys = await query<any[]>("SELECT * FROM surveys WHERE archived_at IS NULL ORDER BY id DESC LIMIT 1");
  if (!surveys || surveys.length === 0) {
    console.warn("⚠️ No active unarchived surveys found in database to test versioning on.");
    return;
  }

  const testSurvey = surveys[0];
  const surveyId = testSurvey.id;
  console.log(`\nTesting Versioning on Survey ID: ${surveyId} (${testSurvey.institution_name})`);

  // Check 3: Create v2 Scenario with overrides
  const originalRecord: SurveyRecord =
    typeof testSurvey.survey_data === "string"
      ? JSON.parse(testSurvey.survey_data)
      : testSurvey.survey_data;

  const originalCD = originalRecord.versions?.v1?.surveyRecord?.electrical?.contractDemandKva ?? originalRecord.electrical?.contractDemandKva ?? 0;
  console.log(`Original v1 Contract Demand: ${originalCD} kVA`);

  const v2Overrides = {
    contractDemandKva: 800,
    sanctionedLoadKw: 700,
    requiredBackupHours: 3.5,
    energyChargePerKwh: 9.5,
    demandChargePerKvaMonth: 420,
    scenarioLabel: "Admin Optimized Commercial Sizing v2",
    notes: "Tuned Contract Demand to 800 kVA and evaluated against ₹18,000/kWh benchmark.",
  };

  const v2Result = await createOrUpdateSurveyV2Service(adminUser, surveyId, v2Overrides);
  assert(v2Result.success === true, "createOrUpdateSurveyV2Service returns success");
  assert(v2Result.activeVersion === "v2", "Active version is switched to v2");

  const v2Rec = v2Result.surveyRecord;
  assert(Boolean(v2Rec.versions?.v1), "v1 baseline snapshot is preserved inside versions.v1");
  assert(Boolean(v2Rec.versions?.v2), "v2 scenario snapshot is stored inside versions.v2");
  assert(v2Rec.versions?.activeVersion === "v2", "versions.activeVersion is set to v2");

  // Verify v2 input overrides applied
  assert(
    v2Rec.electrical.contractDemandKva === 800,
    "v2 Electrical Contract Demand updated to 800 kVA",
    { cd: v2Rec.electrical.contractDemandKva }
  );
  assert(
    v2Rec.backupReq.requiredBackupHours === 3.5,
    "v2 Backup Autonomy Hours updated to 3.5 hours",
    { hrs: v2Rec.backupReq.requiredBackupHours }
  );

  // Check 4: Verify Sizing formulas for v2:
  const v2Options = Array.isArray(v2Rec.sizing) ? v2Rec.sizing : (v2Rec.sizing as any)?.options || [];
  const minOpt = v2Options.find((o: any) => o.optionType === "minimum") || v2Options[0];
  const recOpt = v2Options.find((o: any) => o.optionType === "recommended") || v2Options[1] || v2Options[0];
  const extOpt = v2Options.find((o: any) => o.optionType === "extended") || v2Options[2] || v2Options[0];

  console.log("\nv2 Sizing Options Output:");
  console.log(`  Minimum Option:     ${minOpt?.powerKw} kW / ${minOpt?.energyKwh} kWh`);
  console.log(`  Recommended Option: ${recOpt?.powerKw} kW / ${recOpt?.energyKwh} kWh`);
  console.log(`  Extended Option:    ${extOpt?.powerKw} kW / ${extOpt?.energyKwh} kWh`);

  assert(
    minOpt.powerKw > 0,
    `Minimum sizing power (${minOpt.powerKw} kW) is positive and calculated authoritatively`,
    { minKw: minOpt.powerKw }
  );

  assert(
    recOpt.powerKw >= minOpt.powerKw,
    "Recommended power is at least minimum power",
    { recKw: recOpt.powerKw, minKw: minOpt.powerKw }
  );
  assert(
    extOpt.powerKw >= recOpt.powerKw,
    "Extended power is at least recommended power",
    { extKw: extOpt.powerKw, recKw: recOpt.powerKw }
  );
  assert(
    recOpt.energyKwh > recOpt.powerKw * 1.5,
    "Recommended energy capacity reflects multi-hour autonomy with reserve margin",
    { recKwh: recOpt.energyKwh, recKw: recOpt.powerKw }
  );

  // Check 5: Verify Version Switching (v2 -> v1)
  console.log("\nTesting Version Switch (v2 -> v1):");
  const switchV1Result = await switchSurveyActiveVersionService(adminUser, surveyId, "v1");
  assert(switchV1Result.success === true, "switchSurveyActiveVersionService(v1) succeeds");
  assert(switchV1Result.activeVersion === "v1", "Active version switched to v1");
  assert(
    switchV1Result.surveyRecord.electrical.contractDemandKva === originalCD,
    `Root record restores v1 original Contract Demand (${originalCD} kVA)`,
    { restoredCD: switchV1Result.surveyRecord.electrical.contractDemandKva }
  );

  // Check 6: Verify Version Switching (v1 -> v2)
  console.log("\nTesting Version Switch back (v1 -> v2):");
  const switchV2Result = await switchSurveyActiveVersionService(adminUser, surveyId, "v2");
  assert(switchV2Result.success === true, "switchSurveyActiveVersionService(v2) succeeds");
  assert(switchV2Result.activeVersion === "v2", "Active version switched back to v2");
  assert(
    switchV2Result.surveyRecord.electrical.contractDemandKva === 800,
    "Root record restores v2 Contract Demand (800 kVA)",
    { restoredCD: switchV2Result.surveyRecord.electrical.contractDemandKva }
  );

  // Check 7: Verify Audit Trail
  const auditLogs = await query<any[]>(
    "SELECT * FROM audit_logs WHERE resource_id = ? ORDER BY id DESC LIMIT 5",
    [surveyId]
  );
  const actions = auditLogs.map((a: any) => a.action);
  console.log("\nRecent Audit Logs for survey:", actions);
  assert(
    actions.includes("CREATE_SURVEY_V2") || actions.includes("SWITCH_SURVEY_VERSION"),
    "Audit trail logs version creation and switching actions"
  );

  // Check 8: Test Reverting back to clean v1 (optional cleanup)
  console.log("\nTesting Reset to pure v1 baseline:");
  const resetResult = await resetSurveyV2Service(adminUser, surveyId);
  assert(resetResult.success === true, "resetSurveyV2Service returns success");
  assert(
    resetResult.surveyRecord.electrical.contractDemandKva === originalCD,
    `Survey record completely reverted to original v1 baseline (${originalCD} kVA)`
  );
  assert(
    resetResult.surveyRecord.versions?.v2 === undefined,
    "v2 scenario snapshot is safely removed upon reset"
  );

  console.log("\n============================================================");
  console.log(`📊 Test Results: ${passed} PASSED, ${failed} FAILED`);
  console.log("============================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runSurveyVersioningTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Test Suite Fatal Error:", err);
    process.exit(1);
  });
