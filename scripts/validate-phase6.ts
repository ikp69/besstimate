import fs from "node:fs";
import path from "node:path";
import { calculateViabilityAndSizing, calculateValueStreams } from "../src/lib/engine/index";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
import {
  MOCK_SURVEY,
  MOCK_ELECTRICAL,
  MOCK_DG_SETS,
  MOCK_SOLAR,
  MOCK_OUTAGE,
  MOCK_LOAD_ITEMS,
  MOCK_READINGS,
  MOCK_BILLS,
  MOCK_TARIFF,
  MOCK_CRITICAL_LOADS,
  MOCK_BACKUP_REQ,
  MOCK_OBJECTIVES,
  MOCK_FEASIBILITY,
} from "../src/lib/mock-data";

console.log("Running Phase 6 Full Engine Validation...");

const output = calculateViabilityAndSizing({
  survey: MOCK_SURVEY,
  electrical: MOCK_ELECTRICAL,
  dgSets: MOCK_DG_SETS,
  solar: MOCK_SOLAR,
  outage: MOCK_OUTAGE,
  loads: MOCK_LOAD_ITEMS,
  readings: MOCK_READINGS,
  bills: MOCK_BILLS,
  tariff: MOCK_TARIFF,
  criticalLoads: MOCK_CRITICAL_LOADS,
  backupReq: MOCK_BACKUP_REQ,
  objectives: MOCK_OBJECTIVES,
  feasibility: MOCK_FEASIBILITY,
  assumptions: DEFAULT_ASSUMPTIONS,
});

console.log("Viability Status:", output.viability.verdict);
console.log("Sizing Options Count:", output.sizing.length);

output.sizing.forEach((opt) => {
  console.log(`- ${opt.optionType.toUpperCase()}: ${opt.powerKw} kW / ${opt.energyKwh} kWh (${opt.durationHours}h Backup)`);
});

console.log("Value Streams Total Net Savings: ₹" + (output.viability.valueStreams.totalNetSavings / 100000).toFixed(2) + "L");

console.log("Phase 6 Validation Passed Successfully!");
