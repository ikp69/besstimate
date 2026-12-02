"use client";

import React, { createContext, useContext, useEffect, useState, useRef } from "react";
import type {
  Survey,
  ElectricalInfra,
  DgSet,
  SolarInstallation,
  OutageInfo,
  LoadItem,
  MeterPoint,
  MeterReading,
  BillEntry,
  TariffConfig,
  CriticalLoadItem,
  BackupRequirement,
  BessObjective,
  FeasibilitySafety,
  Photo,
  ViabilityResult,
  SizingOption,
  SurveyVersionsMetadata,
  CollegeProfile,
  BillAnalysisResult,
} from "./types";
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
  MOCK_VIABILITY,
  MOCK_SIZING,
} from "./mock-data";
import { calculateViabilityAndSizing } from "./engine";
import { DEFAULT_ASSUMPTIONS, type Assumptions } from "./assumptions";
import { validateSurveyCompleteness } from "./survey-validation";

export interface SurveyRecord {
  survey: Survey;
  collegeProfile?: CollegeProfile;          // NEW: Step 0 data
  billAnalysis?: BillAnalysisResult;        // NEW: Step 1 data
  electrical: ElectricalInfra;              // Step 3 (was Step 2)
  dgSets: DgSet[];
  solar: SolarInstallation;
  outage: OutageInfo;
  loads: LoadItem[];                        // Step 4 (was Step 3)
  meterPoint: MeterPoint;
  readings: MeterReading[];                 // Step 5 (was Step 4)
  bills: BillEntry[];                       // Step 6 (was Step 5) - now just stores raw data
  tariff: TariffConfig;                     // Step 6 (was Step 5)
  criticalLoads: CriticalLoadItem[];        // Step 7 (was Step 6)
  backupReq: BackupRequirement;             // Step 7 (was Step 6)
  objectives: BessObjective[];              // Step 8 (was Step 7)
  feasibility: FeasibilitySafety;           // Step 9 (was Step 8)
  photos: Photo[];                          // Step 10 (was Step 9)
  assumptions?: Partial<Assumptions>;
  viability?: ViabilityResult;
  sizing?: SizingOption[];
  review?: {
    decision?: string;
    comments?: string;
    engineer_name?: string;
    updated_at?: string;
    assumptions_override?: any;
    recalculated_results?: any;
  };
  versions?: SurveyVersionsMetadata;
}

interface SurveyContextType {
  surveys: Record<string, SurveyRecord>;
  isMounted: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  syncPendingSurveys: () => Promise<{ success: number; failed: number }>;
  getSurvey: (id: string) => SurveyRecord;
  hasSurvey: (id: string) => boolean;
  loadSurvey: (id: string) => Promise<SurveyRecord | null>;
  updateSurveyData: (id: string, section: keyof SurveyRecord, data: any) => void;
  updateSurveySections: (id: string, updates: Partial<SurveyRecord>) => void;
  createNewSurvey: (surveyorName?: string, surveyorPhone?: string) => string;
  submitSurvey: (id: string) => Promise<{ success: boolean; error?: string; incompleteSteps?: any[] }>;
  deleteSurvey: (id: string) => void;
  setSurveyRecord: (id: string, record: SurveyRecord) => void;
}

const SurveyContext = createContext<SurveyContextType | null>(null);

const STORAGE_KEY = "besstimate_surveys_v2";

export function generateCustomSurveyId(surveysMap: Record<string, SurveyRecord> = {}): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  const todayStr = now.toISOString().split("T")[0];

  const todaySurveys = Object.values(surveysMap).filter((item) => {
    const sDate = item.survey?.surveyDate || item.survey?.createdAt?.split("T")[0];
    return sDate === todayStr;
  });

  let countToday = todaySurveys.length + 1;
  let seqStr = String(countToday).padStart(2, "0");
  let candidateId = `srv-${hh}${mm}${dd}${month}${yyyy}${seqStr}`;

  while (surveysMap[candidateId]) {
    countToday++;
    seqStr = String(countToday).padStart(2, "0");
    candidateId = `srv-${hh}${mm}${dd}${month}${yyyy}${seqStr}`;
  }

  return candidateId;
}

export function createEmptySurveyRecord(id: string = generateCustomSurveyId(), surveyorName: string = "Field Surveyor", surveyorPhone: string = "", createdById: string = ""): SurveyRecord {
  return {
    survey: {
      id,
      createdBy: createdById || surveyorPhone || "",
      institutionName: "",
      campusName: "",
      address: "",
      surveyorName,
      surveyorPhone,
      surveyDate: new Date().toISOString().split("T")[0],
      status: "draft",
      completionPct: 0,
      dataQualityFlags: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      localVersion: 1,
      syncStatus: "local",
    },
    collegeProfile: {
      id: `cp-${id}`,
      surveyId: id,
      institutionName: "",
      institutionType: "college",
    },
    billAnalysis: {
      id: `ba-${id}`,
      surveyId: id,
      billCount: 0,
      analysisMode: "detailed",
      totalKwh: 0,
      totalBillSpend: 0,
      avgMonthlyKwh: 0,
      avgMonthlySpend: 0,
      avgBlendedTariffPerKwh: 0,
      avgDailyKwh: 0,
      avgLoadKw: 0,
      estDaytimeLoadKw: 0,
      estNightBaseLoadKw: 0,
      recordedPeakDemandKva: 0,
      contractDemandKva: 0,
      avgBilledDemandKva: 0,
      avgUnusedDemandKva: 0,
      monthlyUnusedDemandSpend: 0,
      annualUnusedDemandWaste: 0,
      solarMinKwp: 0,
      solarRecommendedKwp: 0,
      solarMaxKwp: 0,
      solarEstDailyGenKwh: 0,
      solarEstAnnualGenKwh: 0,
      solarRoofAreaReqSqFt: 0,
      bessMinKwh: 0,
      bessRecommendedKwh: 0,
      bessMaxKwh: 0,
      bessPcsKw: 0,
      bessDeliveredBackupHours: 0,
      estAnnualSolarSavings: 0,
      estAnnualDemandSavings: 0,
      estAnnualTotalSavings: 0,
      autoPopulatedFields: {},
    },
    electrical: { id: `ei-${id}`, surveyId: id, connectionType: "HT", sanctionedLoadKw: 0, contractDemandKva: 0, transformerKva: 0, powerFactor: 0.8 },
    dgSets: [],
    solar: { id: `sol-${id}`, surveyId: id, kwpInstalled: 0, netMetering: false, existingBattery: false },
    outage: { id: `out-${id}`, surveyId: id, avgOutagesPerMonth: 0, avgDurationMinutes: 0, impact: "none" },
    loads: [],
    meterPoint: { id: `mp-${id}`, surveyId: id, pointName: "Main Incomer" },
    readings: [],
    bills: [],
    tariff: { id: `tar-${id}`, surveyId: id, energyChargePerKwh: 0, demandChargePerKvaMonth: 0, todEnabled: false, todSlabs: [], pfThreshold: 0.9 },
    criticalLoads: [],
    backupReq: { id: `br-${id}`, surveyId: id, requiredBackupHours: 0, totalCriticalKw: 0, totalCriticalKwh: 0 },
    objectives: [],
    feasibility: {
      id: `fs-${id}`,
      surveyId: id,
      areaLengthM: 0,
      areaWidthM: 0,
      locationType: "outdoor",
      floorLevel: 0,
      truckAccess: true,
      craneAccess: true,
      ambientTempMaxC: 40,
      ambientTempMinC: 10,
      floodRisk: "none",
      waterIngressRisk: false,
      fireDetection: false,
      fireSuppression: false,
      fireHydrant: false,
      combustiblesNearby: false,
    },
    photos: [],
    viability: undefined,
    sizing: [],
  };
}

export const INITIAL_MOCK_RECORD: SurveyRecord = createEmptySurveyRecord("srv-001");

export type StepStatus = 'complete' | 'partial' | 'empty';

/**
 * Determines completion status of each wizard step based on actual survey data.
 * Returns a map from step slug → StepStatus.
 *
 * - 'complete': All required fields for that step have meaningful data
 * - 'partial': Some data exists but critical fields are missing
 * - 'empty': No meaningful data entered at all
 */
export function computeStepCompletion(record: SurveyRecord): Record<string, StepStatus> {
  const result: Record<string, StepStatus> = {};
  if (!record) return result;

  const s = record.survey || ({} as any);
  const cp = record.collegeProfile || ({} as any);
  const ba = record.billAnalysis || ({} as any);
  const e = record.electrical || ({} as any);
  const loads = record.loads || [];
  const readings = record.readings || [];
  const bills = record.bills || [];
  const tariff = record.tariff || ({} as any);
  const criticalLoads = record.criticalLoads || [];
  const backupReq = record.backupReq || ({} as any);
  const objectives = record.objectives || [];
  const feasibility = record.feasibility || ({} as any);
  const photos = record.photos || [];


  // 1. Bill Analysis — requires bills OR quick bracket selection
  const hasBills = bills.length > 0 || (ba && ba.billCount > 0);
  const hasQuickBracket = ba && ba.avgDailyKwh > 0;
  if (hasBills || hasQuickBracket) {
    result['bill-analysis'] = 'complete';
  } else {
    result['bill-analysis'] = 'empty';
  }

  // 2. Site Info — requires institution name at minimum; partial if only name, complete if name + address/type
  const hasName = !!(s.institutionName && s.institutionName.trim().length > 0);
  const hasAddress = !!(s.address && s.address.trim().length > 0);
  const hasType = !!s.institutionType;
  const hasContact = !!(s.contactName || s.contactPhone);
  if (hasName && (hasAddress || hasType) && hasContact) {
    result['site-info'] = 'complete';
  } else if (hasName) {
    result['site-info'] = 'partial';
  } else {
    result['site-info'] = 'empty';
  }

  // 3. Electrical — requires at least sanctioned load or contract demand and connection type
  const hasElecLoad = !!(e.sanctionedLoadKw && e.sanctionedLoadKw > 0);
  const hasElecDemand = !!(e.contractDemandKva && e.contractDemandKva > 0);
  const connType = e.connectionType?.trim() || ((e.sanctionedLoadKw || 0) >= 50 ? 'HT' : (e.sanctionedLoadKw ? 'LT' : ''));
  const hasElecType = !!(connType && connType.length > 0);
  if ((hasElecLoad || hasElecDemand) && hasElecType) {
    result['electrical'] = 'complete';
  } else if (hasElecLoad || hasElecDemand) {
    result['electrical'] = 'partial';
  } else {
    result['electrical'] = 'empty';
  }

  // 3. Load Inventory — requires at least one load item with kW > 0
  const validLoads = loads.filter(l => l && l.ratedKw > 0 && l.quantity > 0);
  if (validLoads.length >= 3) {
    result['load-inventory'] = 'complete';
  } else if (validLoads.length > 0) {
    result['load-inventory'] = 'partial';
  } else {
    result['load-inventory'] = 'empty';
  }

  // 4. Meter Readings — requires at least one reading with kW data
  const validReadings = readings.filter(r => r && r.kw !== undefined && r.kw > 0);
  if (validReadings.length >= 3) {
    result['meter-readings'] = 'complete';
  } else if (validReadings.length > 0) {
    result['meter-readings'] = 'partial';
  } else {
    result['meter-readings'] = 'empty';
  }

  // 5. Bills & Tariff — requires at least one bill with consumption data
  const validBills = bills.filter(b => b && ((b.kwhConsumed && b.kwhConsumed > 0) || (b.billAmount && b.billAmount > 0)));
  const hasTariffRate = !!(tariff.energyChargePerKwh && tariff.energyChargePerKwh > 0);
  if (validBills.length >= 3 && hasTariffRate) {
    result['bills-tariff'] = 'complete';
  } else if (validBills.length > 0) {
    result['bills-tariff'] = 'partial';
  } else {
    result['bills-tariff'] = 'empty';
  }

  // 6. Critical Loads — requires at least one selected critical load
  const selectedCritical = criticalLoads.filter(c => c && c.selected);
  const hasBackupHours = backupReq.requiredBackupHours > 0;
  if (selectedCritical.length > 0 && hasBackupHours) {
    result['critical-loads'] = 'complete';
  } else if (selectedCritical.length > 0) {
    result['critical-loads'] = 'partial';
  } else {
    result['critical-loads'] = 'empty';
  }

  // 8. BESS Objective — requires at least one objective selected
  if (objectives.length > 0) {
    result['bess-objective'] = objectives.length >= 2 ? 'complete' : 'partial';
  } else {
    result['bess-objective'] = 'empty';
  }

  // 9. Feasibility & Safety — requires area dimensions
  const hasArea = !!(feasibility.areaLengthM && feasibility.areaLengthM > 0 &&
    feasibility.areaWidthM && feasibility.areaWidthM > 0);
  const hasSafetyData = feasibility.fireDetection || feasibility.fireSuppression;
  if (hasArea && hasSafetyData) {
    result['feasibility'] = 'complete';
  } else if (hasArea || hasSafetyData) {
    result['feasibility'] = 'partial';
  } else {
    result['feasibility'] = 'empty';
  }

  // 9. Photos — requires key component camera photos (BESS Location, Main Panel, Transformer, Meter)
  const reqPhotoTags: ("bess_location" | "main_panel" | "transformer" | "meter")[] = [
    "bess_location",
    "main_panel",
    "transformer",
    "meter",
  ];
  const capturedPhotoTags = new Set(photos.map((p) => p?.tag));
  const hasAllReqPhotos = reqPhotoTags.every((t) => capturedPhotoTags.has(t));

  if (hasAllReqPhotos) {
    result['photos'] = 'complete';
  } else if (photos.length > 0) {
    result['photos'] = 'partial';
  } else {
    result['photos'] = 'empty';
  }

  // 11. Summary — always accessible, not a data-entry step
  result['summary'] = 'empty';

  return result;
}

export function computeSurveyCompletionPct(record: SurveyRecord): number {
  if (!record) return 0;
  const status = record.survey?.status?.toLowerCase();
  if (status === "submitted" || status === "approved") {
    return 100;
  }
  let score = 0;
  let totalSteps = 9;

  // 1. Site Info
  if (record.survey?.institutionName && record.survey.institutionName.trim().length > 0) score += 1;
  // 3. Electrical
  if (record.electrical?.sanctionedLoadKw || record.electrical?.contractDemandKva) score += 1;
  // 3. Load Inventory
  if ((record.loads || []).length > 0) score += 1;
  // 4. Meter Readings
  if ((record.readings || []).length > 0) score += 1;
  // 5. Bills & Tariff
  if ((record.bills || []).length > 0) score += 1;
  // 6. Critical Loads
  if ((record.criticalLoads || []).some((c) => c?.selected)) score += 1;
  // 7. Objectives
  if ((record.objectives || []).length > 0) score += 1;
  // 9. Feasibility
  if (record.feasibility?.areaLengthM && record.feasibility?.areaWidthM) score += 1;
  // 9. Photos
  if ((record.photos || []).length > 0) score += 1;

  return Math.min(100, Math.max(0, Math.round((score / totalSteps) * 100)));
}

export function SurveyProvider({ children }: { children: React.ReactNode }) {
  const [surveys, setSurveys] = useState<Record<string, SurveyRecord>>({});
  const surveysRef = useRef<Record<string, SurveyRecord>>({});
  const [isMounted, setIsMounted] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    surveysRef.current = surveys;
  }, [surveys]);

  useEffect(() => {
    setIsMounted(true);
    if (typeof window !== "undefined") {
      setIsOnline(navigator.onLine);
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          setSurveys((prev) => ({ ...prev, ...parsed }));
        } catch (e) {
          console.error("Failed to parse stored surveys", e);
        }
      }

      // Fetch active surveys from cloud API on mount — sync with database as single source of truth
      if (navigator.onLine) {
        fetch("/api/surveys")
          .then((r) => r.json())
          .then((data) => {
            if (data.surveys && Array.isArray(data.surveys)) {
              const activeDbIds = new Set(data.surveys.map((s: any) => s.id));
              setSurveys((prev) => {
                const next: Record<string, SurveyRecord> = {};
                for (const row of data.surveys) {
                  if (row.survey_data) {
                    try {
                      const parsed = JSON.parse(row.survey_data);
                      if (parsed.survey && parsed.electrical) {
                        next[row.id] = parsed;
                      }
                    } catch (e) {}
                  }
                }
                // Retain only local offline drafts created on this device (do not resurrect deleted server surveys)
                for (const [id, rec] of Object.entries(prev)) {
                  if (!next[id] && rec.survey?.syncStatus !== "uploaded") {
                    next[id] = rec;
                  }
                }
                try {
                  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
                } catch (e) {}
                return next;
              });
            }
          })
          .catch(() => {});
      }

      const handleOnline = () => {
        setIsOnline(true);
        // Trigger auto-sync when network returns
        syncPendingSurveys();
      };
      const handleOffline = () => {
        setIsOnline(false);
      };

      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);

      return () => {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      };
    }
  }, []);

  useEffect(() => {
    if (isMounted && typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(surveys));
      } catch (err: any) {
        if (err?.name === "QuotaExceededError" || err?.code === 22) {
          console.warn("localStorage quota exceeded. Retrying with compressed lightweight payload...");
          try {
            // Strip heavy photo dataUrls if quota is exceeded to prevent crashing
            const lightweight = Object.fromEntries(
              Object.entries(surveys).map(([id, rec]) => [
                id,
                {
                  ...rec,
                  photos: rec.photos.map((p) => ({ ...p, dataUrl: "" })),
                },
              ])
            );
            localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweight));
          } catch {
            console.error("Critical: Storage quota completely exhausted.");
          }
        } else {
          console.error("Failed to persist surveys to localStorage:", err);
        }
      }
    }
  }, [surveys, isMounted]);

  const pendingSyncCount = Object.values(surveys).filter(
    (s) => s.survey.syncStatus === "local" || s.survey.syncStatus === "failed"
  ).length;

  const syncPendingSurveys = async (): Promise<{ success: number; failed: number }> => {
    if (typeof window === "undefined" || !navigator.onLine) {
      return { success: 0, failed: 0 };
    }

    const pending = Object.values(surveys).filter(
      (s) => s.survey.syncStatus === "local" || s.survey.syncStatus === "failed"
    );

    if (pending.length === 0) return { success: 0, failed: 0 };

    let successCount = 0;
    let failedCount = 0;

    for (const record of pending) {
      const isSubmitted =
        record.survey.status?.toLowerCase() === "submitted" ||
        record.survey.status?.toUpperCase() === "SUBMITTED";

      // Authoritative routing: offline submitted surveys must sync through /api/surveys/submit
      const endpoint = isSubmitted ? "/api/surveys/submit" : "/api/surveys/save-draft";

      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ survey_record: record }),
        });
        if (res.ok) {
          successCount++;
          setSurveys((prev) => {
            const current = prev[record.survey.id];
            if (!current) return prev;
            return {
              ...prev,
              [record.survey.id]: {
                ...current,
                survey: { ...current.survey, syncStatus: "uploaded" },
              },
            };
          });
        } else {
          failedCount++;
        }
      } catch (e) {
        console.error(`Auto-sync error for survey ${record.survey.id}:`, e);
        failedCount++;
      }
    }

    return { success: successCount, failed: failedCount };
  };

  const hasSurvey = (id: string): boolean => {
    const rec = surveys[id];
    return !!(rec && rec.survey && rec.survey.id);
  };

  const getSurvey = (id: string): SurveyRecord => {
    if (surveys[id]) return surveys[id];
    return createEmptySurveyRecord(id);
  };

  const loadSurvey = async (id: string): Promise<SurveyRecord | null> => {
    if (surveys[id]) return surveys[id];
    if (typeof window !== "undefined" && navigator.onLine) {
      try {
        const res = await fetch(`/api/surveys/${id}`);
        if (res.ok) {
          const data = await res.json();
          if (data.survey_record) {
            setSurveys((prev) => ({ ...prev, [id]: data.survey_record }));
            return data.survey_record;
          }
        }
      } catch (e) {
        console.error(`Failed to load survey ${id} from API:`, e);
      }
    }
    return null;
  };

  const setSurveyRecord = (id: string, record: SurveyRecord) => {
    setSurveys((prev) => ({ ...prev, [id]: record }));
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const parsed = stored ? JSON.parse(stored) : {};
      parsed[id] = record;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    } catch (e) {}
  };

  const updateSurveySections = (id: string, updates: Partial<SurveyRecord>) => {
    const existing = surveysRef.current[id] || surveys[id] || getSurvey(id);
    const tempRecord: SurveyRecord = {
      ...existing,
      ...updates,
    };

    const completionPct = computeSurveyCompletionPct(tempRecord);
    const isCurrentlyOnline = typeof window !== "undefined" ? navigator.onLine : false;

    const updatedRecord: SurveyRecord = {
      ...tempRecord,
      survey: {
        ...tempRecord.survey,
        updatedAt: new Date().toISOString(),
        completionPct,
        syncStatus: isCurrentlyOnline ? "uploaded" : "local",
      },
    };

    // Report calculations generate upon formal survey submission and throughout engineering review states
    const stLower = updatedRecord.survey.status?.toLowerCase();
    const isSubmittedRecord =
      stLower === "submitted" ||
      stLower === "assigned" ||
      stLower === "under_engineering_review" ||
      stLower === "reviewed" ||
      stLower === "approved" ||
      stLower === "clarification_required";
    if (isSubmittedRecord) {
      try {
        const { viability, sizing } = calculateViabilityAndSizing({
          survey: updatedRecord.survey,
          electrical: updatedRecord.electrical,
          dgSets: updatedRecord.dgSets,
          solar: updatedRecord.solar,
          outage: updatedRecord.outage,
          loads: updatedRecord.loads,
          readings: updatedRecord.readings,
          bills: updatedRecord.bills,
          tariff: updatedRecord.tariff,
          criticalLoads: updatedRecord.criticalLoads,
          backupReq: updatedRecord.backupReq,
          objectives: updatedRecord.objectives,
          feasibility: updatedRecord.feasibility,
          assumptions: updatedRecord.assumptions || DEFAULT_ASSUMPTIONS,
        });
        updatedRecord.viability = viability;
        updatedRecord.sizing = sizing;
      } catch (e) {
        console.error("Calculation error during update:", e);
      }
    }

    // Synchronously update the ref so any subsequent calls in the same tick read this latest record
    surveysRef.current = { ...surveysRef.current, [id]: updatedRecord };
    setSurveys((prev) => ({ ...prev, [id]: updatedRecord }));

    // Background auto-sync draft to MySQL outside of setSurveys if online (only for editable draft states)
    if (typeof window !== "undefined" && isCurrentlyOnline) {
      const statusUpper = (updatedRecord.survey?.status || "").toUpperCase();
      const isDraftOrClarification = !statusUpper || statusUpper === "DRAFT" || statusUpper === "CLARIFICATION_REQUIRED";
      if (isDraftOrClarification) {
        fetch("/api/surveys/save-draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ survey_record: updatedRecord }),
        })
          .then((res) => {
            if (!res.ok) {
              setSurveys((innerPrev) => {
                const target = innerPrev[id];
                if (!target) return innerPrev;
                return { ...innerPrev, [id]: { ...target, survey: { ...target.survey, syncStatus: "local" } } };
              });
            }
          })
          .catch((e) => {
            console.error("Draft sync error:", e);
            setSurveys((innerPrev) => {
              const target = innerPrev[id];
              if (!target) return innerPrev;
              return { ...innerPrev, [id]: { ...target, survey: { ...target.survey, syncStatus: "local" } } };
            });
          });
      }
    }
  };

  const updateSurveyData = (id: string, section: keyof SurveyRecord, data: any) => {
    updateSurveySections(id, { [section]: data });
  };

  const createNewSurvey = (surveyorName?: string, surveyorPhone?: string, createdById?: string): string => {
    const newId = generateCustomSurveyId(surveys);
    const newRecord: SurveyRecord = {
      survey: {
        id: newId,
        createdBy: createdById || surveyorPhone || "",
        institutionName: "",
        surveyorName: surveyorName || "Surveyor",
        surveyorPhone: surveyorPhone || "",
        surveyDate: new Date().toISOString().split("T")[0],
        status: "draft",
        completionPct: 0,
        dataQualityFlags: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        localVersion: 1,
        syncStatus: "local",
      },
      electrical: { id: `ei-${newId}`, surveyId: newId, connectionType: "HT", sanctionedLoadKw: 0, powerFactor: 0.9 },
      dgSets: [],
      solar: { id: `sol-${newId}`, surveyId: newId, kwpInstalled: 0, netMetering: false, existingBattery: false },
      outage: { id: `out-${newId}`, surveyId: newId, avgOutagesPerMonth: 0, avgDurationMinutes: 0, impact: "none" },
      loads: [],
      meterPoint: { id: `mp-${newId}`, surveyId: newId, pointName: "Main Incomer" },
      readings: [],
      bills: [],
      tariff: { id: `tar-${newId}`, surveyId: newId, energyChargePerKwh: 0, demandChargePerKvaMonth: 0, todEnabled: false, todSlabs: [], pfThreshold: 0.9 },
      criticalLoads: [],
      backupReq: { id: `br-${newId}`, surveyId: newId, requiredBackupHours: 0, totalCriticalKw: 0, totalCriticalKwh: 0 },
      objectives: [],
      feasibility: {
        id: `fs-${newId}`,
        surveyId: newId,
        areaLengthM: 0,
        areaWidthM: 0,
        locationType: "outdoor",
        floorLevel: 0,
        truckAccess: true,
        craneAccess: true,
        ambientTempMaxC: 40,
        ambientTempMinC: 10,
        floodRisk: "none",
        waterIngressRisk: false,
        fireDetection: false,
        fireSuppression: false,
        fireHydrant: false,
        combustiblesNearby: false,
      },
      photos: [],
    };

    // Report metrics are NOT generated for draft surveys until submitted

    setSurveys((prev) => ({ ...prev, [newId]: newRecord }));

    if (typeof window !== "undefined" && navigator.onLine) {
      fetch("/api/surveys/save-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ survey_record: newRecord }),
      }).catch((e) => console.error("Initial draft sync error:", e));
    }

    return newId;
  };

  const submitSurvey = async (
    id: string
  ): Promise<{ success: boolean; error?: string; incompleteSteps?: any[] }> => {
    const record = surveysRef.current[id] || surveys[id] || getSurvey(id);
    if (!record) {
      return { success: false, error: "Survey record not found." };
    }

    // Comprehensive global completeness validation
    const validation = validateSurveyCompleteness(record);
    if (!validation.isComplete) {
      return {
        success: false,
        error: "Cannot submit survey: mandatory data sections are incomplete.",
        incompleteSteps: validation.incompleteSteps,
      };
    }

    const isOnlineNow = typeof window !== "undefined" && navigator.onLine;

    const updated: SurveyRecord = {
      ...record,
      survey: {
        ...record.survey,
        status: "submitted",
        submittedAt: new Date().toISOString(),
        completionPct: 100,
        syncStatus: isOnlineNow ? "uploaded" : "local",
      },
    };

    const { viability, sizing } = calculateViabilityAndSizing({
      survey: updated.survey,
      electrical: updated.electrical,
      dgSets: updated.dgSets,
      solar: updated.solar,
      outage: updated.outage,
      loads: updated.loads,
      readings: updated.readings,
      bills: updated.bills,
      tariff: updated.tariff,
      criticalLoads: updated.criticalLoads,
      backupReq: updated.backupReq,
      objectives: updated.objectives,
      feasibility: updated.feasibility,
      assumptions: updated.assumptions || DEFAULT_ASSUMPTIONS,
    });
    updated.viability = viability;
    updated.sizing = sizing;

    setSurveys((prev) => ({ ...prev, [id]: updated }));

    // Send formal submission to backend
    if (isOnlineNow) {
      try {
        const res = await fetch("/api/surveys/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ survey_record: updated }),
        });
        if (!res.ok) {
          const errData = await res.json();
          return {
            success: false,
            error: errData.error || "Failed to submit survey to engineering queue.",
            incompleteSteps: errData.incompleteSteps,
          };
        }
      } catch (err: any) {
        console.error("API submit network error:", err);
        // Mark as local queue for automatic sync upon reconnect
        setSurveys((prev) => {
          const current = prev[id];
          if (!current) return prev;
          return {
            ...prev,
            [id]: { ...current, survey: { ...current.survey, syncStatus: "local" } },
          };
        });
        return {
          success: false,
          error: "Network error: Could not reach the server. The survey has been saved locally and will automatically submit when connection is restored.",
        };
      }
    }

    return { success: true };
  };

  const deleteSurvey = (id: string) => {
    // 1. Synchronously update ref
    const updated = { ...surveysRef.current };
    delete updated[id];
    surveysRef.current = updated;

    // 2. Update React state
    setSurveys((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });

    // 3. Immediately persist updated map to localStorage
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          delete parsed[id];
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        }
      } catch (e) {
        console.error("Failed to delete survey from localStorage:", e);
      }
    }
  };

  return (
    <SurveyContext.Provider
      value={{
        surveys,
        isMounted,
        isOnline,
        pendingSyncCount,
        syncPendingSurveys,
        getSurvey,
        hasSurvey,
        loadSurvey,
        updateSurveyData,
        updateSurveySections,
        createNewSurvey,
        submitSurvey,
        deleteSurvey,
        setSurveyRecord,
      }}
    >
      {children}
    </SurveyContext.Provider>
  );
}

export function useSurveys() {
  const context = useContext(SurveyContext);
  if (!context) {
    throw new Error("useSurveys must be used within a SurveyProvider");
  }
  return context;
}
