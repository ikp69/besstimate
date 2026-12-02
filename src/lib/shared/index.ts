// ============================================================
// BESStimate Shared Domain & Engineering Utilities Barrel Export
// ============================================================

export * from "./survey-resolvers";
export * from "./bess-physics";
export * from "./bess-financials";
export * from "./bess-financing";
export * from "./bill-analyzer";
export * from "./resolve-ssot";
export * from "./use-report-data";
export * from "./lease-calc";
export * from "./load-calculations";

// Single Source of Truth (SSOT) Resolvers
export {
  resolveContractDemandKva,
  resolveSanctionedLoadKw,
  resolveActiveAssumptions,
  resolvePowerFactor,
  resolveTransformerKva,
  displayContractDemand,
  displaySanctionedLoad,
  hasContractDemandConflict,
  getContractDemandConflictWarning,
  resolveBillPeakDemand,
  checkCriticalLoadVsBillPeak,
} from './resolve-ssot';
