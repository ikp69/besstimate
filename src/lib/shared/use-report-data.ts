"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useSurveys } from "@/lib/survey-context";
import { calculateViabilityAndSizing } from "@/lib/engine";
import { evaluateAllScenarios } from "@/lib/engine/scenarios";
import {
  resolveActiveAssumptions,
  resolveContractDemandKva,
  resolveSanctionedLoadKw,
  resolvePowerFactor,
  hasContractDemandConflict,
  getContractDemandConflictWarning,
} from "@/lib/shared/resolve-ssot";
import type { Assumptions } from "@/lib/assumptions";
import type { ScenarioEvaluationResult, SizingOption, ViabilityResult } from "@/lib/types";

export interface UseReportDataOptions {
  durationHours?: number;
  scenarioDurationOverrides?: Record<string, number>;
  assumptionsOverride?: Partial<Assumptions>;
  initialVersion?: "v1" | "v2";
}

export interface UseReportDataReturn {
  surveyId: string;
  loading: boolean;
  error: string | null;
  rawRecord: any;
  targetRecord: any;
  reportViewVersion: "v1" | "v2";
  setReportViewVersion: (v: "v1" | "v2") => void;
  activeAssumptions: Assumptions;
  finalActiveAssumptions: Assumptions;
  viability: ViabilityResult | null;
  sizingOptions: SizingOption[];
  recOption: SizingOption | null;
  scenarios: ScenarioEvaluationResult[];
  contractDemandKva: number;
  sanctionedLoadKw: number | null;
  powerFactor: number;
  hasConflict: boolean;
  conflictWarning: string | null;
  primaryScenarioId: string;
  setPrimaryScenarioId: (id: string) => void;
  refresh: () => Promise<void>;
}

/**
 * Unified authoritative hook for loading survey data and running
 * the financial and engineering viability calculations.
 * Ensures consistent numbers across the full report and standalone tab pages.
 */
export function useReportData(
  surveyId: string,
  options: UseReportDataOptions = {}
): UseReportDataReturn {
  const { getSurvey, setSurveyRecord } = useSurveys();
  const [dbRecord, setDbRecord] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportViewVersion, setReportViewVersion] = useState<"v1" | "v2">(
    options.initialVersion || "v1"
  );
  const [primaryScenarioId, setPrimaryScenarioId] = useState<string>("baseline");

  const localRecord = getSurvey(surveyId);

  const fetchData = useCallback(async () => {
    if (!surveyId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/surveys/${surveyId}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.survey_record) {
          setDbRecord(data.survey_record);
          setSurveyRecord(surveyId, data.survey_record);
          if (data.survey_record.versions?.activeVersion) {
            setReportViewVersion(data.survey_record.versions.activeVersion);
          }
          const savedPrimary =
            data.survey_record.reportConfig?.primaryScenarioId ||
            data.survey_record.review?.primaryScenarioId ||
            "baseline";
          setPrimaryScenarioId(savedPrimary);
        }
      } else if (res.status === 404) {
        if (!localRecord || !localRecord.survey?.institutionName) {
          setError("Survey not found");
        }
      }
    } catch (err: any) {
      console.error("Error fetching survey record in useReportData:", err);
      setError(err?.message || "Failed to load survey");
    } finally {
      setLoading(false);
    }
  }, [surveyId, localRecord, setSurveyRecord]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Base raw record
  const baseTargetRecord = dbRecord || localRecord;

  // Resolve active version (v1 vs v2)
  const targetRecord = useMemo(() => {
    if (!baseTargetRecord) return null;
    if (reportViewVersion === "v2" && baseTargetRecord?.versions?.v2?.surveyRecord) {
      return {
        ...baseTargetRecord.versions.v2.surveyRecord,
        versions: baseTargetRecord.versions,
      };
    }
    if (baseTargetRecord?.versions?.v1?.surveyRecord) {
      return {
        ...baseTargetRecord.versions.v1.surveyRecord,
        versions: baseTargetRecord.versions,
      };
    }
    return baseTargetRecord;
  }, [baseTargetRecord, reportViewVersion]);

  // SSOT assumptions resolution (precedence: defaults < saved record < review overrides)
  const activeAssumptions = useMemo(() => {
    return resolveActiveAssumptions(targetRecord);
  }, [targetRecord]);

  // Merge live/engineer assumptions (e.g. BESS has zero routine O&M)
  const finalActiveAssumptions = useMemo(() => {
    return {
      ...activeAssumptions,
      omPercent: 0, // BESS standard: ZERO routine O&M
      ...(options.assumptionsOverride || {}),
    };
  }, [activeAssumptions, options.assumptionsOverride]);

  // SSOT Electrical Resolvers
  const contractDemandKva = useMemo(() => resolveContractDemandKva(targetRecord), [targetRecord]);
  const sanctionedLoadKw = useMemo(() => resolveSanctionedLoadKw(targetRecord), [targetRecord]);
  const powerFactor = useMemo(() => resolvePowerFactor(targetRecord), [targetRecord]);
  const hasConflict = useMemo(() => hasContractDemandConflict(targetRecord), [targetRecord]);
  const conflictWarning = useMemo(() => getContractDemandConflictWarning(targetRecord), [targetRecord]);

  // Determine sizing duration
  const sizingDuration = useMemo(() => {
    if (typeof options.durationHours === "number" && options.durationHours > 0) {
      return options.durationHours;
    }
    if (
      typeof targetRecord?.backupReq?.requiredBackupHours === "number" &&
      targetRecord.backupReq.requiredBackupHours !== 3
    ) {
      return targetRecord.backupReq.requiredBackupHours;
    }
    return 4.0;
  }, [options.durationHours, targetRecord?.backupReq?.requiredBackupHours]);

  // Always compute live engine viability & sizing (authoritative calculation)
  const { viability, sizingOptions, recOption } = useMemo(() => {
    if (!targetRecord || !targetRecord.survey?.institutionName) {
      return { viability: null, sizingOptions: [], recOption: null };
    }
    try {
      const computed = calculateViabilityAndSizing({
        survey: targetRecord.survey || {},
        electrical: targetRecord.electrical || {},
        dgSets: targetRecord.dgSets || [],
        solar: targetRecord.solar || ({} as any),
        outage: targetRecord.outage || ({} as any),
        loads: targetRecord.loads || [],
        readings: targetRecord.readings || [],
        bills: targetRecord.bills || [],
        tariff: targetRecord.tariff || ({} as any),
        criticalLoads: targetRecord.criticalLoads || [],
        backupReq: {
          ...(targetRecord.backupReq || {}),
          requiredBackupHours: sizingDuration,
          sliderBackupHours: sizingDuration,
        },
        objectives: targetRecord.objectives || [],
        feasibility: targetRecord.feasibility || ({} as any),
        assumptions: finalActiveAssumptions,
      });

      const optionsList =
        computed.sizing && computed.sizing.length > 0
          ? computed.sizing
          : targetRecord?.sizing || [];
      const rec =
        optionsList.find((s: any) => s.optionType === "recommended") ||
        optionsList[0] ||
        null;

      return {
        viability: computed.viability,
        sizingOptions: optionsList,
        recOption: rec,
      };
    } catch (err) {
      console.error("Error computing viability and sizing in useReportData:", err);
      return {
        viability: targetRecord?.viability || null,
        sizingOptions: targetRecord?.sizing || [],
        recOption: targetRecord?.sizing?.[0] || null,
      };
    }
  }, [targetRecord, finalActiveAssumptions, sizingDuration]);

  // Always evaluate canonical 10 scenarios
  const scenarios = useMemo(() => {
    if (!targetRecord || !targetRecord.survey?.institutionName) return [];
    try {
      return evaluateAllScenarios({
        survey: targetRecord.survey || {},
        electrical: targetRecord.electrical || {},
        dgSets: targetRecord.dgSets || [],
        solar: targetRecord.solar || ({} as any),
        loads: targetRecord.loads || [],
        criticalLoads: targetRecord.criticalLoads || [],
        readings: targetRecord.readings || [],
        bills: targetRecord.bills || [],
        tariff: targetRecord.tariff || ({} as any),
        assumptions: finalActiveAssumptions,
        durationOverrides: options.scenarioDurationOverrides || {},
      });
    } catch (err) {
      console.error("Error evaluating scenarios in useReportData:", err);
      return [];
    }
  }, [targetRecord, finalActiveAssumptions, options.scenarioDurationOverrides]);

  return {
    surveyId,
    loading,
    error,
    rawRecord: baseTargetRecord,
    targetRecord,
    reportViewVersion,
    setReportViewVersion,
    activeAssumptions,
    finalActiveAssumptions,
    viability,
    sizingOptions,
    recOption,
    scenarios,
    contractDemandKva,
    sanctionedLoadKw,
    powerFactor,
    hasConflict,
    conflictWarning,
    primaryScenarioId,
    setPrimaryScenarioId,
    refresh: fetchData,
  };
}
