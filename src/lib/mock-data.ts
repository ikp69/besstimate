// ============================================================
// Data Types & Clean Defaults (Zero Demo Data)
// ============================================================
import type {
  Survey, ElectricalInfra, DgSet, SolarInstallation, OutageInfo,
  LoadItem, MeterPoint, MeterReading, BillEntry, TariffConfig,
  CriticalLoadItem, BackupRequirement, BessObjective, FeasibilitySafety,
  Photo, ViabilityResult, SizingOption, IntervalDataRow, Building
} from './types';

export const MOCK_USER = {
  id: 'usr-admin',
  email: 'admin@lithon.in',
  name: 'Lith-On Administrator',
  role: 'surveyor' as const,
};

export const MOCK_ENGINEER = {
  id: 'usr-engineer',
  email: 'ishwar@lithon.in',
  name: 'Ishwar Kumar Pal',
  role: 'engineer' as const,
};

export const MOCK_SURVEY: Survey = {
  id: '',
  createdBy: '',
  institutionName: '',
  institutionType: '' as any,
  campusName: '',
  address: '',
  surveyorName: '',
  surveyDate: '',
  status: 'draft',
  completionPct: 0,
  dataQualityFlags: [],
  createdAt: '',
  updatedAt: '',
  localVersion: 1,
  syncStatus: 'local',
};

export const MOCK_SURVEY_DRAFT: Survey = MOCK_SURVEY;

export const MOCK_BUILDINGS: Building[] = [];

export const MOCK_ELECTRICAL: ElectricalInfra = {
  id: '',
  surveyId: '',
  connectionType: 'HT',
  sanctionedLoadKw: 0,
  contractDemandKva: 0,
  transformerKva: 0,
  transformerCount: 0,
  meterType: '',
  meterMake: '',
  utilityProvider: '',
  supplyVoltage: 0,
  powerFactor: 0.9,
};

export const MOCK_DG_SETS: DgSet[] = [];

export const MOCK_SOLAR: SolarInstallation = {
  id: '',
  surveyId: '',
  kwpInstalled: 0,
  netMetering: false,
  existingBattery: false,
};

export const MOCK_OUTAGE: OutageInfo = {
  id: '',
  surveyId: '',
  avgOutagesPerMonth: 0,
  avgDurationMinutes: 0,
  impact: 'none',
};

export const MOCK_LOAD_ITEMS: LoadItem[] = [];

export const MOCK_METER_POINT: MeterPoint = {
  id: '',
  surveyId: '',
  pointName: 'Main Incomer',
};

export const MOCK_READINGS: MeterReading[] = [];

export function generateMockIntervalData(): IntervalDataRow[] {
  return [];
}

export const MOCK_BILLS: BillEntry[] = [];

export const MOCK_TARIFF: TariffConfig = {
  id: '',
  surveyId: '',
  energyChargePerKwh: 0,
  demandChargePerKvaMonth: 0,
  todSlabs: [],
  pfThreshold: 0.9,
};

export const MOCK_CRITICAL_LOADS: CriticalLoadItem[] = [];

export const MOCK_BACKUP_REQ: BackupRequirement = {
  id: '',
  surveyId: '',
  requiredBackupHours: 0,
  totalCriticalKw: 0,
  totalCriticalKwh: 0,
};

export const MOCK_OBJECTIVES: BessObjective[] = [];

export const MOCK_FEASIBILITY: FeasibilitySafety = {
  id: '',
  surveyId: '',
  areaLengthM: 0,
  areaWidthM: 0,
  locationType: 'outdoor',
  floorLevel: 0,
  distanceToPanelM: 0,
  distanceToTransformerM: 0,
  truckAccess: false,
  craneAccess: false,
  ambientTempMaxC: 40,
  ambientTempMinC: 10,
  floodRisk: 'none',
  waterIngressRisk: false,
  fireDetection: false,
  fireSuppression: false,
  fireHydrant: false,
  combustiblesNearby: false,
};

export const MOCK_PHOTOS: Photo[] = [];

export const MOCK_VIABILITY: ViabilityResult = {
  id: '',
  surveyId: '',
  verdict: 'amber',
  gateResults: [],
  valueStreams: {
    backupSavings: 0,
    peakShavingSavings: 0,
    todSavings: 0,
    solarShiftSavings: 0,
    totalNetSavings: 0,
    dispatchPriority: [],
    overlapNotes: 'No data entered yet.',
  },
  annualNetSavings: 0,
  dataConfidence: 'low',
  confidenceReasons: ['Survey has not been completed.'],
  reasonsPlainLanguage: ['Fill out site survey fields to calculate feasibility and financial streams.'],
  computedAt: '',
};

export const MOCK_SIZING: SizingOption[] = [];

// Re-export load calculations from authoritative shared module
export {
  computeLoadStats,
  computeReadingStats,
  type LoadStatsResult,
  type ReadingStatsResult,
} from "./shared/load-calculations";
