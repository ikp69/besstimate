import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { calculateValueStreams } from "../src/lib/engine";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";
import { buildArihantRecord } from "./populate-arihant-survey";

const record = buildArihantRecord();
const fullAssumptions = { ...DEFAULT_ASSUMPTIONS, ...record.assumptions };

// Test calculateValueStreams with only ToD, only Solar, only Peak Shaving, and all
console.log("=== Testing with All Objectives ===");
const sAll = calculateValueStreams(
  record.dgSets,
  record.readings,
  record.bills,
  record.tariff,
  record.solar,
  record.loads,
  record.objectives,
  450,
  fullAssumptions,
  record.electrical,
  120,
  record.criticalLoads,
  record.outage
);
console.log("All Objectives Output:", sAll);

console.log("\n=== Testing with ToD Priority 1 ===");
const objTod = [
  { id: "obj-1", surveyId: "srv-1", objective: "tod_arbitrage" as const, priorityRank: 1 },
  { id: "obj-2", surveyId: "srv-1", objective: "solar_storage" as const, priorityRank: 2 },
  { id: "obj-3", surveyId: "srv-1", objective: "peak_shaving" as const, priorityRank: 3 },
  { id: "obj-4", surveyId: "srv-1", objective: "reduce_dg" as const, priorityRank: 4 },
];
const sTod = calculateValueStreams(
  record.dgSets,
  record.readings,
  record.bills,
  record.tariff,
  record.solar,
  record.loads,
  objTod,
  450,
  fullAssumptions,
  record.electrical,
  120,
  record.criticalLoads,
  record.outage
);
console.log("ToD Priority 1 Output:", sTod);

console.log("=== Testing with Peak Shaving Priority 1 ===");
const objPeak = [
  { id: "obj-1", surveyId: "srv-1", objective: "peak_shaving" as const, priorityRank: 1 },
];
const sPeak = calculateValueStreams(
  record.dgSets,
  record.readings,
  record.bills,
  record.tariff,
  record.solar,
  record.loads,
  objPeak,
  450,
  fullAssumptions,
  record.electrical,
  120,
  record.criticalLoads,
  record.outage
);
console.log("Peak Shaving Priority 1 Output:", sPeak);

console.log("\n=== Testing with Solar Storage Priority 1 ===");
const objSolar = [
  { id: "obj-1", surveyId: "srv-1", objective: "solar_storage" as const, priorityRank: 1 },
];
const sSolar = calculateValueStreams(
  record.dgSets,
  record.readings,
  record.bills,
  record.tariff,
  record.solar,
  record.loads,
  objSolar,
  450,
  fullAssumptions,
  record.electrical,
  120,
  record.criticalLoads,
  record.outage
);
console.log("Solar Storage Priority 1 Output:", sSolar);
process.exit(0);

