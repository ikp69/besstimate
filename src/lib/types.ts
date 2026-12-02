// ============================================================
// Lith-On BESS Survey App — Core Types
// ============================================================

// Re-export SurveyRecord and Assumptions for backwards compatibility
export type { SurveyRecord } from './survey-context';
export type { Assumptions } from './assumptions';

export type UserRole = 'surveyor' | 'engineer' | 'admin' | 'superadmin';
export type SurveyStatus = 'draft' | 'submitted' | 'reviewed' | 'clarification_required' | 'approved' | 'rejected' | 'assigned';
export type ConnectionType = 'LT' | 'HT';
export type FuelType = 'diesel' | 'gas' | 'dual';
export type OutageImpact =
  | 'classes_stop'
  | 'labs_affected'
  | 'hostel_water_affected'
  | 'hvac_it_down'
  | 'exam_work_disrupted'
  | 'none';
export type LoadCategory = 'hvac' | 'lighting' | 'it' | 'labs' | 'pumps' | 'kitchen' | 'hostel' | 'ev' | 'other';
export type PhotoTag = 'transformer' | 'main_panel' | 'meter' | 'dg' | 'solar_inverter' | 'bess_location' | 'cable_route' | 'electrical_room' | 'access_road' | 'other';
export type SyncStatus = 'local' | 'uploading' | 'uploaded' | 'failed';
export type Verdict = 'green' | 'amber' | 'red';
export type ConfidenceLevel = 'high' | 'medium' | 'low';
export type LocationType = 'indoor' | 'outdoor' | 'rooftop';
export type SizingOptionType = 'minimum' | 'recommended' | 'extended' | 'essential' | 'optimised' | 'independence';
export type PackageTier = 'essential' | 'optimised' | 'independence';

export interface CustomerPreferences {
  primaryObjective?: 'backup' | 'cost_reduction' | 'solar_utilization' | 'grid_independence' | 'multi_benefit';
  backupDurationHours?: number; // 1, 2, 4, 8, 12
  targetGridReductionPct?: number; // 0 to 100%
  solarStatus?: 'none' | 'existing' | 'planned';
  dgStrategy?: 'emergency_only' | 'reduce_fuel' | 'replace_routine' | 'none';
  investmentPreference?: 'minimize_capex' | 'balance_roi' | 'max_independence';
}

/**
 * College/Institution Profile (Step 0)
 * Institutional context collected before technical survey
 */
export interface CollegeProfile {
  id: string;
  surveyId: string;
  
  // Basic Identification
  institutionName: string;
  institutionType: InstitutionType;
  establishedYear?: number;
  affiliatedUniversity?: string;
  
  // Scale & Occupancy
  studentStrength?: number;
  facultyStaff?: number;
  hostelCapacity?: number;
  campusAreaAcres?: number;
  numberOfBuildings?: number;
  
  // Operating Schedule
  weekdayStartTime?: string;  // "08:00"
  weekdayEndTime?: string;    // "18:00"
  weekendOperation?: boolean;
  vacationMonths?: number[];  // [5, 6] for May-June
  
  // Climate Zone (location details moved to Step 2: Site Info)
  climateZone?: ClimateZone;
  
  // Strategic Context
  sustainabilityGoals?: string;
  budgetAuthorityName?: string;
  budgetAuthorityDesignation?: string;
  budgetAuthorityPhone?: string;
}
export type FloodRisk = 'none' | 'low' | 'medium' | 'high';
export type BessObjectiveType = 'backup' | 'peak_shaving' | 'reduce_dg' | 'solar_storage' | 'tod_arbitrage' | 'power_quality';
export type InstitutionType = 'school' | 'university' | 'college' | 'coaching';
export type ClimateZone = 'hot-dry' | 'warm-humid' | 'moderate' | 'cold' | 'composite';

/**
 * Bill Analysis Result (Step 1)
 * Pre-sizing intelligence derived from historical electricity bills
 */
export interface BillAnalysisResult {
  id: string;
  surveyId: string;
  
  // Bill Analysis Metadata
  billCount: number;
  analysisMode: 'detailed' | 'quick';  // Mode A: detailed bills, Mode B: quick bracket
  
  // Aggregate Historical Statistics
  totalKwh: number;
  totalBillSpend: number;
  avgMonthlyKwh: number;
  avgMonthlySpend: number;
  avgBlendedTariffPerKwh: number;
  
  // Daily & Load Profile Metrics
  avgDailyKwh: number;
  avgLoadKw: number;
  estDaytimeLoadKw: number;
  estNightBaseLoadKw: number;
  
  // Peak & Demand Analysis
  recordedPeakDemandKva: number;
  contractDemandKva: number;
  avgBilledDemandKva: number;
  avgUnusedDemandKva: number;
  monthlyUnusedDemandSpend: number;
  annualUnusedDemandWaste: number;
  demandChargeRatePerKva?: number;  // Store the rate used for analysis
  
  // Pre-Sizing Recommendations (Indicative Sizing Envelope)
  solarMinKwp: number;
  solarRecommendedKwp: number;
  solarMaxKwp: number;
  solarEstDailyGenKwh: number;
  solarEstAnnualGenKwh: number;
  solarRoofAreaReqSqFt: number;
  
  bessMinKwh: number;
  bessRecommendedKwh: number;
  bessMaxKwh: number;
  bessPcsKw: number;
  bessDeliveredBackupHours: number;
  
  estAnnualSolarSavings: number;
  estAnnualDemandSavings: number;
  estAnnualTotalSavings: number;
  
  // Auto-population flags for downstream steps
  autoPopulatedFields: {
    contractDemandKva?: boolean;
    sanctionedLoadKw?: boolean;
    connectionType?: boolean;
    energyChargePerKwh?: boolean;
    demandChargePerKva?: boolean;
    recommendedBackupHours?: boolean;
  };
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface Survey {
  id: string;
  createdBy: string;
  // Institution identity now comes from collegeProfile (Step 0)
  /** @deprecated Use collegeProfile.institutionName instead */
  institutionName?: string;
  /** @deprecated Use collegeProfile.institutionType instead */
  institutionType?: InstitutionType;
  campusName?: string;
  city?: string;
  state?: string;
  pincode?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  surveyorName?: string;
  surveyorPhone?: string;
  surveyDate: string;
  status: SurveyStatus;
  completionPct: number;
  dataQualityFlags: string[];
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  localVersion: number;
  syncStatus: SyncStatus;
  clarificationNotes?: string;
  clarificationRequestedBy?: string;
  clarificationRequestedAt?: string;
}

export interface Building {
  id: string;
  surveyId: string;
  name: string;
  floors?: number;
  areaSqm?: number;
  buildingType?: string;
}

export interface ElectricalInfra {
  id: string;
  surveyId: string;
  connectionType?: ConnectionType;
  sanctionedLoadKw?: number;
  contractDemandKva?: number;
  powerFactor?: number;
  transformerKva?: number;
  transformerCount?: number;
  meterType?: string;
  meterMake?: string;
  utilityProvider?: string;
  supplyVoltage?: number;
}

export interface DgSet {
  id: string;
  surveyId: string;
  label?: string;
  kvaRating?: number;
  powerFactor?: number;
  kwRatingDerived?: number;
  fuelType: FuelType;
  autoChangeover: boolean;
  avgRunHoursDay: number;
  dieselCostPerLitre?: number;
  litresPerHour?: number;
  costPerKwhDerived?: number;
}

export type SolarInstallationStatus = 'none' | 'existing' | 'proposed';

export interface SolarInstallation {
  id: string;
  surveyId: string;
  status?: SolarInstallationStatus;
  kwpInstalled: number;
  proposedKwp?: number;
  benchmarkCostPerWp?: number; // e.g. 40 for ₹40/Wp turnkey solar EPC
  peakPowerKw?: number;
  annualGenerationKwh?: number;
  inverterCapacityKw?: number;
  solarType?: 'rooftop_on_grid' | 'rooftop_off_grid' | 'ground_mounted' | 'carport';
  netMetering: boolean;
  exportRatePerKwh?: number;
  existingBattery: boolean;
  batteryKwh?: number;
  inverterMake?: string;
}

export interface OutageInfo {
  id: string;
  surveyId: string;
  avgOutagesPerMonth: number;
  avgDurationMinutes: number;
  impact: OutageImpact | string;
  notes?: string;
}

export interface LoadItem {
  id: string;
  surveyId: string;
  buildingId?: string;
  category: LoadCategory;
  equipmentName?: string;
  quantity: number;
  ratedKw: number;
  peakKw?: number;
  usageHours: number;
  daysPerWeek: number;
  isCritical: boolean;
  utilizationFactor?: number;
  diversityFactor?: number;
  loadType?: 'room' | 'shared' | 'non-continuous';
}

export interface CalculationInput {
  survey: Survey;
  electrical: ElectricalInfra;
  dgSets: DgSet[];
  solar: SolarInstallation;
  outage: OutageInfo;
  loads: LoadItem[];
  readings: MeterReading[];
  bills: BillEntry[];
  tariff: TariffConfig;
  criticalLoads: CriticalLoadItem[];
  backupReq: BackupRequirement;
  objectives: BessObjective[];
  feasibility: FeasibilitySafety;
  assumptions?: Partial<import('./assumptions').Assumptions>;
}

export interface MeterPoint {
  id: string;
  surveyId: string;
  pointName: string;
  locationDesc?: string;
}

export interface MeterReading {
  id: string;
  meterPointId: string;
  readingTimestamp: string;
  kw?: number;
  kva?: number;
  kvar?: number;
  powerFactor?: number;
  voltageR?: number;
  voltageY?: number;
  voltageB?: number;
  currentR?: number;
  currentY?: number;
  currentB?: number;
  photoId?: string;
}

export interface IntervalDataFile {
  id: string;
  meterPointId: string;
  filename: string;
  rowCount?: number;
  dataStart?: string;
  dataEnd?: string;
  intervalMinutes?: number;
  uploadedAt: string;
}

export interface IntervalDataRow {
  timestamp: string;
  kw: number;
  kva?: number;
}

export interface BillEntry {
  id: string;
  surveyId: string;
  billMonth: string;
  kwhConsumed?: number;
  kvahConsumed?: number;
  maxDemandKva?: number;
  billedDemandKva?: number;
  billAmount?: number;
  periodDays?: number;
  avgPowerFactor?: number;
  excessDemandSurchargePerKva?: number;
  attachmentId?: string;
}

export interface TodSlab {
  name: string;
  startHour: number;
  endHour: number;
  ratePerKwh: number;
}

export interface TariffConfig {
  id: string;
  surveyId: string;
  energyChargePerKwh?: number;
  demandChargePerKvaMonth?: number;
  todEnabled?: boolean;
  todSlabs: TodSlab[];
  pfPenaltyRate?: number;
  pfRebateRate?: number;
  pfThreshold: number;
  exportRatePerKwh?: number;
  netMeteringRate?: number;
  tariffCategory?: string;
  state?: string;
  discom?: string;
  presetId?: string;
  billingBasis?: "kWh" | "kVAh";
  excessDemandSurchargePerKva?: number;
}

export interface CriticalLoadItem {
  id: string;
  surveyId: string;
  loadItemId?: string;
  customName?: string;
  kw: number;
  selected: boolean;
}

export interface BackupRequirement {
  id: string;
  surveyId: string;
  requiredBackupHours: number;
  totalCriticalKw: number;
  totalCriticalKwh: number;
  stableLoadKw?: number;
  peakLoadKw?: number;
}

export interface BessObjective {
  id: string;
  surveyId: string;
  objective: BessObjectiveType;
  priorityRank: number;
}

export interface FeasibilitySafety {
  id: string;
  surveyId: string;
  areaLengthM?: number;
  areaWidthM?: number;
  locationType: LocationType;
  floorLevel: number;
  distanceToPanelM?: number;
  distanceToTransformerM?: number;
  truckAccess: boolean;
  craneAccess: boolean;
  ambientTempMaxC: number;
  ambientTempMinC: number;
  floodRisk: FloodRisk;
  waterIngressRisk: boolean;
  fireDetection: boolean;
  fireSuppression: boolean;
  fireHydrant: boolean;
  combustiblesNearby: boolean;
  notes?: string;
}

export interface Photo {
  id: string;
  surveyId: string;
  tag: PhotoTag;
  caption?: string;
  dataUrl?: string; // For local storage / preview
  fileSizeBytes?: number;
  latitude?: number;
  longitude?: number;
  capturedAt: string;
  syncStatus: SyncStatus;
}

// Results
export interface GateResult {
  gate: string;
  pass: boolean;
  severity: 'hard' | 'soft';
  reason: string;
}

export interface ValueStreams {
  backupSavings: number;
  annualDieselSavedLitres?: number;
  annualGrossDieselSpendSaved?: number;
  annualRechargeCost?: number;
  dieselCostPerLitre?: number;
  peakShavingSavings: number;
  todSavings: number;
  solarShiftSavings: number;
  gridConversionLossCost?: number;
  totalNetSavings: number;
  dispatchPriority: string[];
  overlapNotes: string;
}

export interface SolarComparisonProposal {
  proposedSolarKwp: number;
  solarCapexLakhs: number;
  bessCapexLakhs: number;
  totalCombinedCapexLakhs: number;
  // Without Solar (BESS Only)
  withoutSolarAnnualSavingsLakhs: number;
  withoutSolarPaybackYears: number;
  // With Proposed Solar (Hybrid)
  directSolarSavingsLakhs: number;
  solarShiftSavingsLakhs: number;
  bessSavingsLakhs: number;
  withSolarAnnualSavingsLakhs: number;
  withSolarPaybackYears: number;
  // Net Delta
  deltaAnnualSavingsLakhs: number;
  tenYearCashFlowDeltaLakhs: number;
}

export interface ViabilityResult {
  id: string;
  surveyId: string;
  verdict: Verdict;
  gateResults: GateResult[];
  valueStreams: ValueStreams;
  installedCostEstimate?: number; // Ex-GST basis (provisional engineering estimate)
  installedCostIncGstEstimate?: number; // Inc-18% GST basis
  annualNetSavings: number;
  simplePaybackYears?: number; // Ex-GST CAPEX basis
  simplePaybackIncGstYears?: number; // Inc-GST CAPEX basis
  dataConfidence: ConfidenceLevel;
  confidenceReasons: string[];
  reasonsPlainLanguage: string[];
  energyAccounting?: EnergyAccounting;
  solarComparison?: SolarComparisonProposal;
  computedAt: string;
  computedBy?: string;
}

export interface ChronologicalIntervalTrace {
  interval: string;
  mode: string;
  durationHours: number;
  gridPowerKw: number;
  pvSurplusKw: number;
  dischargePowerKw: number;
  auxPowerKw: number;
  startStoredDcKwh: number;
  endStoredDcKwh: number;
  startSoCPct: number;
  endSoCPct: number;
  deliverableAcKwh: number;
  backupAutonomyHours: number;
  clippedChargingKwh?: number;
  curtailedPvKwh?: number;
  unmetChargingKwh?: number;
  unservedLoadKwh?: number;
}

export interface DailyEnergyBalance {
  solarSurplusAcKwh: number;            // Diverted AC solar surplus at 415V site bus (84.95 kWh AC)
  solarStoredDcKwh: number;             // Solar stored into battery DC (84.95 * sqrt(RTE) = 81.48 kWh DC)
  gridRechargeOffPeakAcKwh: number;     // Off-peak AC grid power to sustain evening peak shaving (116.08 kWh AC)
  gridRechargeOffPeakDcKwh: number;     // Stored DC energy from off-peak grid charging (111.34 kWh DC)
  totalChargingEnergyAcKwh: number;     // Total AC charging energy drawn (201.03 kWh AC)
  totalChargingEnergyDcKwh: number;     // Total DC charging energy stored (192.82 kWh DC)

  peakShavingDischargeDcKwh: number;    // DC energy discharged for evening peak shaving (184.95 kWh DC)
  peakShavingDeliveredAcKwh: number;    // Delivered AC energy to site loads (184.95 * sqrt(RTE) = 177.40 kWh AC)
  peakShavingSustainHours: number;      // Sustainable duration at full rated PCS power (177.40 / 87 = 2.04 hours)
  auxiliaryStandbyLossDcKwh: number;    // 24-hr standing BMS/HVAC/inverter idle loss (7.87 kWh DC)
  totalDischargingEnergyDcKwh: number;  // Total DC energy leaving battery (184.95 + 7.87 = 192.82 kWh DC)

  netDailySoCChangeKwh: number;         // 192.82 - 192.82 = 0.00 kWh (Strictly conserved: ΔSoC = 0)
  isEnergyBalanced: boolean;            // true

  dgDisplacementContingencyKwh: number; // Dispatched only during grid outages (100.0 kWh AC max)
  outageDischargeDcKwh: number;         // Converted consistently to DC: 100.0 / sqrt(0.92) = 104.26 kWh DC
  dgRechargePostOutageAcKwh: number;    // Recharged from grid upon utility restoration (108.70 kWh AC)

  // Economics of Routine Off-Peak Grid Recharge (365 Days)
  gridChargingAnnualCost: number;       // 116.08 kWh/day * 365 * importRate = ₹3,47,427/year (at ₹8.20/kWh)
  gridDischargeAvoidedImportValue: number; // 99.24 kWh/day * 365 * importRate = ₹2,97,025/year (at ₹8.20/kWh)
  netRoutineGridConversionLossCost: number; // Round-trip conversion loss: ₹50,402/year on flat tariff

  // Standard Manufacturer EFC Definitions (IEC 62620 / UL 1973): EFC = Total DC Discharge / Nameplate
  routineDailyEfc: number;              // (184.95 + 7.87) / 411 = 0.469 EFC/day (including DC auxiliary load)
  outageDayEfc: number;                 // (184.95 + 7.87 + 104.26) / 411 = 0.723 EFC/day
  annualWeightedEfc: number;            // Annual simulated DC throughput / 411 = 0.572 EFC/day (208.8 EFC/year)
  warrantyAnnualEfcLimit: number;       // 365.0 EFC/year (1.0 EFC/day baseline)
  warrantyBudgetUsedPct: number;        // 57.2%

  // Chronological 24-Hour Interval Feasibility Traces
  bolIntervalTrace?: ChronologicalIntervalTrace[];
  eolIntervalTrace?: ChronologicalIntervalTrace[];
  dedicatedEolIntervalTrace?: ChronologicalIntervalTrace[];
  bolIntervalTraceProfileA?: ChronologicalIntervalTrace[];
  eolIntervalTraceProfileA?: ChronologicalIntervalTrace[];
  dedicatedEolIntervalTraceProfileA?: ChronologicalIntervalTrace[];
  profileAGridRechargeOffPeakAcKwh?: number;
  profileBGridRechargeOffPeakAcKwh?: number;
  profileAGridConversionLossCost?: number;
  profileBGridConversionLossCost?: number;
  robustReserveHeadroomDcKwh?: number;
}

export type BackupReservePolicy = 'dynamic_scheduled' | 'dedicated_concurrent' | 'strictly_constrained';

export interface EnergyAccounting {
  unroundedTheoreticalKwh: number;   // Exact floating-point formula result (e.g. 410.947 kWh)
  nominalCapacityKwh: number;         // Package nominal energy rating (conservative design baseline: 411 kWh)
  installedHardwareKwh: number;       // Selected discrete catalogue capacity (e.g. 8 * 52.25 = 418 kWh)
  hardwareBufferKwh: number;          // Installed hardware reserve buffer above package rating (+7.00 kWh / +1.7%)
  usableDcBolKwh: number;             // Accessible DC energy at BOL (DoD limit) (e.g. 369.90 kWh)
  usableDcEolKwh: number;             // Accessible DC energy at EOL (DoD * EOL SoH) (e.g. 295.92 kWh)
  usableAcEolBaselineKwh: number;     // Deliverable AC energy at load bus at EOL on 411 kWh baseline (283.84 kWh)
  usableAcEolHardwareKwh: number;     // Deliverable AC energy at load bus at EOL on 418 kWh hardware (288.67 kWh)
  usableAcEolKwh: number;             // Deliverable AC energy at load bus at EOL (283.84 kWh)
  acBackupRequiredKwh: number;        // Critical load requirement (e.g. 86 kW * 3h = 258.00 kWh)
  dailyThroughputAllowanceKwh: number;// Max daily cycling throughput (e.g. 369.90 kWh/day)
  backupReserveMarginPercent: number; // Engineering safety margin (e.g. 10%)
  simulationBasis: 'conservative_package_rating' | 'installed_discrete_hardware';

  // Reserve Headroom & Concurrent Sizing Metrics
  backupReservePolicy: BackupReservePolicy;
  spareHeadroomAboveBackupKwh: number;       // 283.84 - 258.00 = 25.84 kWh AC spare headroom at EOL
  spareHeadroomSustainMinutes: number;       // 25.84 / 87 kW = 17.8 minutes sustainable discharge
  backupAutonomyDuringPeakHours: number;     // Remaining backup autonomy during 18:00-20:15 peak shaving window (1.24 hours)
  bolAutonomy50PctDischargeHours?: number;       // BOL autonomy after 50% energy discharge (2.10h installed / 2.06h target)
  eolAutonomy50PctDischargeHours?: number;       // EOL autonomy after 50% degraded discharge (1.68h installed / 1.65h target)
  eolAutonomyFixedWorkInstalledHours?: number;   // EOL autonomy after 177.40 kWh AC discharge on 418 kWh installed basis (1.29h)
  eolAutonomyFixedWorkTargetHours?: number;      // EOL autonomy after 177.40 kWh AC discharge on 411 kWh target basis (1.24h)
  concurrentDedicatedSizingKwh: number;      // Sizing required for consecutive 3h backup + 2h peak shaving (696 kWh Profile B / 690 kWh Profile A)
  concurrentDedicatedSizingProfileAKwh?: number; // 690 kWh (Profile A: 174.00 kWh AC = 181.41 kWh DC + 269.97 kWh DC reserve)
  concurrentDedicatedSizingProfileBKwh?: number; // 696 kWh (Profile B: 177.40 kWh AC = 184.95 kWh DC + 269.97 kWh DC reserve)
  dedicatedReserveFloorDcKwh?: number;       // 269.97 kWh DC (3h backup at 86 kW including 0.328 kW DC aux load)
  dedicatedReserveRobustHeadroomDcKwh?: number; // Operational buffer above reserve floor
  concurrentInstalledHardwareKwh: number;    // Installed hardware for concurrent mode: 14 packs * 52.25 = 731.50 kWh
  concurrentPacksCount: number;              // 14 packs
  concurrentReserveType?: 'consecutive_event_energy' | 'simultaneous_power_and_energy';
  concurrentSimultaneousPowerKw?: number;    // 86 + 87 = 173 kW if simultaneous active output required

  profileANetSavings?: number;               // ₹6,08,371/yr (Profile A reconciled net savings)
  profileBNetSavings?: number;               // ₹5,72,231/yr (Profile B reconciled net savings)
  profileAPaybackYearsExGst?: number;        // 26.8 years
  profileBPaybackYearsExGst?: number;        // 29.8 years

  dailyDispatch?: DailyEnergyBalance;
}

export interface SizingBreakdown {
  backupKwh: number;
  peakShavingKwh: number;
  solarKwh: number;
  growthMargin: number;
  contractDemandKwh?: number;
}

export interface BackupAutonomyMetrics {
  // Critical Load & Blackout Withdrawal Parameters
  criticalLoadKw: number;
  dcDischargeRateKw: number;
  auxiliaryStandbyKw: number;
  targetDurationHours: number;

  // Protected Reserve Metrics (Dedicated Blackout Reserve Partition)
  protectedReserveNominalKwh: number;
  protectedReserveUsableDcBolKwh: number;
  protectedReserveUsableDcEolKwh: number;
  protectedReserveAutonomyBolHours: number;
  protectedReserveAutonomyEolHours: number;
  isEolCompliant: boolean;
  eolShortfallHours: number;
  requiredReserveNominalForTargetEol: number;
  requiredReserveNominalWithMargin: number;

  // Theoretical Full-Package Metrics (Assuming 100% initial SoC, commercial dispatch suspended)
  totalPackNominalKwh: number;
  totalPackUsableDcBolKwh: number;
  totalPackUsableDcEolKwh: number;
  theoreticalFullPackAutonomyBolHours: number;
  theoreticalFullPackAutonomyEolHours: number;

  // Inverter Full-Rate Discharge Metric
  inverterPowerKw: number;
  inverterFullRateDischargeHours: number;
}

export interface RecommendationPackage {
  id: string;
  tier: PackageTier;
  optionType: SizingOptionType;
  title: string;
  subtitle: string;
  badge: string;
  targetAudience: string;
  // Sizing specs
  powerKw: number;
  energyKwh: number;
  durationHours: number;
  cRate: number;
  // Operational specifications
  criticalLoadKw: number;
  criticalAutonomyHours: number;
  gridReductionPct: number;
  solarShiftKwhPerDay: number;
  dgDisplacedLitresPerDay: number;
  peakDemandShavedKw: number;
  // Financial metrics
  capexLakhs: number;
  capexIncGstLakhs: number;
  annualSavingsLakhs: number;
  simplePaybackYears: number;
  dcfPaybackYears?: number; // with 40% WDV tax shield
  irrPercent?: number;
  tenYearNpvLakhs?: number;
  fifteenYearCashFlowLakhs?: number;
  // Qualitative benefits & limitations
  keyBenefits: string[];
  limitations: string[];
  recommendedWhen: string;
  // Modular BOM hardware configuration
  hardwareMatch?: {
    cabinetModel: string;
    cabinetCount: number;
    unitEnergyKwh: number;
    totalBatteryKwh: number;
    inverterModel: string;
    inverterKw: number;
  };
}

export interface SizingOption {
  id: string;
  surveyId: string;
  optionType: SizingOptionType;
  tier?: PackageTier;
  powerKw: number;
  energyKwh: number;
  durationHours: number;
  targetBackupHours?: number;
  bindingUseCase: string;
  breakdown: SizingBreakdown;
  energyAccounting?: EnergyAccounting;
  autonomyMetrics?: BackupAutonomyMetrics;
  financials?: {
    totalCapexLakhs: number;
    totalCapexIncGstLakhs: number;
    simplePaybackYears: number;
    dcfPaybackYears?: number;
    irrPercent?: number;
  };
  packageDetails?: RecommendationPackage;
  deliveredEnergyKwh?: number;
  installedNameplateKwh?: number;
  stableLoadAutonomyHours?: number;
  peakLoadAutonomyHours?: number;
  stableLoadKw?: number;
  peakLoadKw?: number;
  computedAt: string;
}

export interface AssumptionOverride {
  id: string;
  surveyId: string;
  assumptionKey: string;
  originalValue: string;
  newValue: string;
  changedBy: string;
  reason?: string;
  changedAt: string;
}

export interface SurveyComment {
  id: string;
  surveyId: string;
  userId: string;
  section?: string;
  comment: string;
  createdAt: string;
}

// Wizard step definition
export interface WizardStep {
  id: number;
  slug: string;
  title: string;
  shortTitle: string;
  icon: string;
}

export const WIZARD_STEPS: WizardStep[] = [
  { id: 0, slug: 'site-info', title: 'Site Information', shortTitle: 'Site', icon: '🏢' },
  { id: 1, slug: 'bill-analysis', title: 'Electricity Bill Analysis', shortTitle: 'Bills', icon: '⚡' },
  { id: 2, slug: 'electrical', title: 'Electrical Infrastructure', shortTitle: 'Electrical', icon: '🔌' },
  { id: 3, slug: 'load-inventory', title: 'Load Inventory', shortTitle: 'Loads', icon: '🏭' },
  { id: 4, slug: 'meter-readings', title: 'Meter Readings', shortTitle: 'Meters', icon: '📊' },
  { id: 5, slug: 'bills-tariff', title: 'Bills & Tariff', shortTitle: 'Tariff', icon: '💵' },
  { id: 6, slug: 'critical-loads', title: 'Critical Loads & Backup', shortTitle: 'Critical', icon: '🛡️' },
  { id: 7, slug: 'bess-objective', title: 'BESS Objectives', shortTitle: 'Objective', icon: '🎯' },
  { id: 8, slug: 'feasibility', title: 'Feasibility & Safety', shortTitle: 'Safety', icon: '🏗️' },
  { id: 9, slug: 'photos', title: 'Site Photos', shortTitle: 'Photos', icon: '📸' },
  { id: 10, slug: 'summary', title: 'Summary & Submit', shortTitle: 'Summary', icon: '✅' },
];

// Load category labels
export const LOAD_CATEGORY_LABELS: Record<LoadCategory, string> = {
  hvac: 'HVAC',
  lighting: 'Lighting',
  it: 'IT & Computers',
  labs: 'Laboratories',
  pumps: 'Pumps & Motors',
  kitchen: 'Kitchen',
  hostel: 'Hostel',
  ev: 'EV Charging',
  other: 'Other',
};

export const PHOTO_TAG_LABELS: Record<PhotoTag, string> = {
  transformer: 'Transformer',
  main_panel: 'Main Panel',
  meter: 'Meter',
  dg: 'DG Set',
  solar_inverter: 'Solar Inverter',
  bess_location: 'Proposed BESS Location',
  cable_route: 'Cable Route',
  electrical_room: 'Electrical Room',
  access_road: 'Access Road',
  other: 'Other',
};

export const BESS_OBJECTIVE_LABELS: Record<BessObjectiveType, string> = {
  backup: 'Backup Power',
  peak_shaving: 'Peak Shaving / Demand Reduction',
  reduce_dg: 'Reduce DG Usage',
  solar_storage: 'Solar Storage / Self-Consumption',
  tod_arbitrage: 'ToD Arbitrage',
  power_quality: 'Power Quality / PF Correction',
};

export const INSTITUTION_TYPE_LABELS: Record<InstitutionType, string> = {
  school: 'School (K-12)',
  university: 'University',
  college: 'College',
  coaching: 'Coaching Institute',
};

// ============================================================
// Bill of Materials (BOM) Types
// ============================================================

export type BOMCategory =
  | 'Core Battery Subsystem'
  | 'Power Conversion System (PCS)'
  | 'BMS & EMS Control'
  | 'Thermal & Fire Safety'
  | 'Balance of Plant (BOP)'
  | 'Turnkey EPC & Services';

export interface BOMItem {
  id: string;
  category: BOMCategory;
  itemCode: string;
  name: string;
  description: string;
  specs: string;
  quantity: number;
  unit: string;
  unitRate: number; // in INR
  totalPrice: number; // in INR
  warranty: string;
  sourceReference?: string;
  validationStatus?: 'catalogue_confirmed' | 'engineering_estimate';
}

export interface BOMSchedule {
  surveyId: string;
  optionType: SizingOptionType;
  ratedPowerKw: number;
  ratedEnergyKwh: number;
  systemArchitecture: string;
  enclosureType: string;
  footprintSqm: number;
  subtotalExGst: number;
  gstRate: number; // e.g. 0.18
  gstAmount: number;
  totalTurnkeyPrice: number;
  items: BOMItem[];
  paymentMilestones: { milestone: string; percentage: number; amount: number }[];
  deliveryWeeks: string;
  complianceStandards: string[];
  costBridge?: {
    batteryExGst: number;
    pcsExGst: number;
    bmsEmsExGst: number;
    safetyExGst: number;
    bopExGst: number;
    epcExGst: number;
    totalExGst: number;
    gstAmount: number;
    totalTurnkeyIncGst: number;
  };
}

export interface SurveyVersionSnapshot {
  version: 'v1' | 'v2';
  label: string;
  surveyRecord: any;
  authorId?: number;
  authorName?: string;
  authorRole?: string;
  createdAt: string;
  notes?: string;
  calculationRunId?: string;
}

export interface SurveyVersionsMetadata {
  activeVersion: 'v1' | 'v2';
  v1: SurveyVersionSnapshot;
  v2?: SurveyVersionSnapshot;
}

// ============================================================
// ADMIN SCENARIO LIBRARY & REPORT CUSTOMIZER INTERFACES
// ============================================================

export type ApplicationCode = 'B' | 'P' | 'S' | 'D' | 'I';

export type ScenarioFamily =
  | 'Single Application'
  | 'Backup + Economic Optimisation'
  | 'Solar & Economic Optimisation'
  | 'Backup + Multiple Applications'
  | 'Multi-Application Energy Management'
  | 'Four-Application Systems'
  | 'All Five Applications';

export type ScenarioFeasibilityStatus =
  | 'FEASIBLE'
  | 'CONDITIONALLY_FEASIBLE'
  | 'INFEASIBLE'
  | 'INSUFFICIENT_DATA'
  | 'FINANCIALLY_UNATTRACTIVE';

export interface ScenarioEvaluationResult {
  id: string; // e.g. "SC-01"
  scenarioCode: string; // e.g. "B", "BP", "BPSDI"
  title: string;
  family: ScenarioFamily;
  applications: ApplicationCode[];
  targetAudience: string;
  realLifeExample: string;
  powerKw: number;
  energyKwh: number;
  durationHours: number;
  cRate: number;
  feasibilityStatus: ScenarioFeasibilityStatus;
  feasibilityReason: string;
  technicalWarnings: string[];
  unresolvedQuestions: string[];
  metrics: {
    criticalLoadKw: number;
    criticalAutonomyHours: number;
    inverterFullRateHours: number;
    stableLoadAutonomyHours: number;
    peakDemandShavedKw: number;
    solarShiftKwhPerDay: number;
    dgDisplacedLitresPerDay: number;
    gridImportReductionPct: number;
    dailyCycleEquivalent: number;
    reserveViolationRisk: boolean;
  };
  financials: {
    totalCapexExGstLakhs: number;
    totalCapexIncGstLakhs: number;
    netAnnualSavingsLakhs: number;
    simplePaybackYears: number;
    dcfPaybackYears: number;
    irrPercent: number;
    tenYearNpvLakhs: number;
    fifteenYearCashflowLakhs: number;
  };
  keyAssumptions: Record<string, string | number>;
  adminDecision: 'included' | 'excluded' | 'revised';
  isCustomerReady: boolean;
  isPrimaryRecommendation?: boolean;
  recommendationTag?: string;
  recommendationReason?: string;
  availableDurations?: number[];
}

export type ReportSectionKey =
  | '1.1_overview'
  | '1.1b_electricity_bill_analysis'
  | '1.2_feasibility'
  | '1.3_value_streams'
  | '2.0_viability_verdict'
  | '2.1_financing_affordability'
  | '3.0_sizing_options'
  | '3.1_scenarios_matrix'
  | '4.0_bom_schedule'
  | '5.0_formulas_methodology'
  | '6.0_excel_attachment'
  | '7.0_assumptions_table'
  | '8.0_engineering_decision';

export interface ReportSectionConfig {
  key: ReportSectionKey;
  title: string;
  subtitle: string;
  enabled: boolean;
  order: number;
}

export interface ExcelAttachmentConfig {
  enabled: boolean;
  title: string;
  fileName?: string;
  sourceType: 'interval_readings' | 'monthly_bills' | 'custom_upload';
  orientation: 'landscape' | 'portrait';
  maxRowsToPrint: number;
  includeCalculatedColumns: boolean;
  customNotes?: string;
}

export interface ReportLayoutConfig {
  surveyId: string;
  selectedScenarioIds: string[]; // 1 to 3 scenarios chosen for Section 3
  primaryScenarioId: string;
  sections: ReportSectionConfig[];
  excelAttachment: ExcelAttachmentConfig;
  updatedAt: string;
}


