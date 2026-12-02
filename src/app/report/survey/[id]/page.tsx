"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useSurveys } from "@/lib/survey-context";
import { FormattedDate } from "@/components/besstimate/FormattedDate";
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Sliders,
  DollarSign,
  Zap,
  Building2,
  FileText,
  Clock,
  User,
  Send,
  Save,
  Info,
  Layers,
  Activity,
  Calculator,
  ChevronRight,
  ShieldCheck,
  FileSpreadsheet,
  ExternalLink,
  Sparkles,
  HelpCircle,
  TrendingUp,
  Eye,
  Printer,
  Sun,
  Fuel,
  Star,
} from "lucide-react";
import { calculateViabilityAndSizing, calculateBackupAutonomyMetrics } from "@/lib/engine";
import { DEFAULT_ASSUMPTIONS, DEFAULT_DIESEL_COST_PER_LITRE } from "@/lib/assumptions";
import { computeLoadStats } from "@/lib/mock-data";
import {
  calculateBessCapex,
  calculateBessFinancialReturns,
  calculateFullBessEconomics,
  calculateDeratingFactor,
  resolveCriticalLoadKw,
  resolveContractDemandKva,
  resolveSanctionedLoadKw,
  resolveActiveAssumptions,
  resolvePowerFactor,
  displayContractDemand,
  displaySanctionedLoad,
  hasContractDemandConflict,
  getContractDemandConflictWarning,
  DEFAULT_BATTERY_COST_PER_KWH,
  DEFAULT_PCS_COST_PER_KW,
  analyzeElectricityBills,
  type MonthlyBillRecord,
  resolveDgFleetMetrics,
} from "@/lib/shared";
import { generateBOM } from "@/lib/bom-generator";
import {
  formatKw,
  formatKwVal,
  formatKwh,
  formatKwhVal,
  formatHours,
  formatHoursLong,
  formatInrLakhs,
  formatLakhs,
  formatPaybackYears,
  scalePower,
  scaleEnergy,
} from "@/lib/formatters";
import { FormulasMethodologyTab } from "./formulas-tab";
import { SurveyVersionControl } from "@/components/admin/SurveyVersionControl";
import { ViabilityVerdictSection } from "@/components/report/ViabilityVerdictSection";
import { AdminScenarioLibrary } from "@/components/admin/AdminScenarioLibrary";
import {
  ApplicationBadgeGroup,
  ScenarioRecommendationBadge,
  ScenarioViabilityMarkBadge,
  getScenarioViabilityGrade,
  getScenarioOfferingSummary,
  ScenarioCompositionPills,
} from "@/components/shared/ScenarioBadges";
import { ReportCustomizerModal, DEFAULT_REPORT_SECTIONS, DEFAULT_EXCEL_ATTACHMENT } from "@/components/report/ReportCustomizerModal";
import { ReportExcelAttachment } from "@/components/report/ReportExcelAttachment";
import { LiveReportPreviewModal } from "@/components/report/LiveReportPreviewModal";
import {
  LiveReportMultiPageDocument,
  type LiveReportMultiPageDocumentProps,
} from "@/components/report/LiveReportMultiPageDocument";
import { evaluateAllScenarios } from "@/lib/engine/scenarios";
import type { ReportLayoutConfig, ScenarioEvaluationResult } from "@/lib/types";

export default function EngineeringReviewPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const surveyId = (params?.id as string) || "srv-001";
  const { getSurvey, setSurveyRecord } = useSurveys();
  const record = getSurvey(surveyId);

  const [fullRecord, setFullRecord] = useState<any>(record);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [surveyData, setSurveyData] = useState<any>(record.survey);
  const tabParam = searchParams?.get("tab");
  const [activeTab, setActiveTab] = useState(tabParam || "overview");
  const [reportViewVersion, setReportViewVersion] = useState<"v1" | "v2">("v1");

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  // Engineer Assumptions state — Unified from DEFAULT_ASSUMPTIONS
  const [dodPct, setDodPct] = useState(DEFAULT_ASSUMPTIONS.dodPercent);
  const [rtePct, setRtePct] = useState(DEFAULT_ASSUMPTIONS.roundTripEfficiency);
  const [eolSoHPct, setEolSoHPct] = useState(DEFAULT_ASSUMPTIONS.eolSoHPercent);
  const [reserveMarginPct, setReserveMarginPct] = useState(DEFAULT_ASSUMPTIONS.reserveMarginPercent);
  const [capexPerKwh, setCapexPerKwh] = useState(DEFAULT_ASSUMPTIONS.installedCostPerKwh ?? DEFAULT_BATTERY_COST_PER_KWH);
  const [capexPerKw, setCapexPerKw] = useState(DEFAULT_ASSUMPTIONS.installedCostPerKw ?? DEFAULT_PCS_COST_PER_KW);

  // Decision state
  const [decision, setDecision] = useState<"APPROVE" | "RETURN_FOR_CLARIFICATION" | "REJECT">("APPROVE");
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isAmendingReview, setIsAmendingReview] = useState(false);

  const syncAssumptionsFromRecord = (rec: any) => {
    if (!rec) return;
    const overrides = rec.review?.assumptions_override;
    if (overrides) {
      if (typeof overrides.dodPct === "number") setDodPct(overrides.dodPct);
      if (typeof overrides.rtePct === "number") setRtePct(overrides.rtePct);
      if (typeof overrides.eolSoHPct === "number") setEolSoHPct(overrides.eolSoHPct);
      if (typeof overrides.reserveMarginPct === "number") setReserveMarginPct(overrides.reserveMarginPct);
      if (typeof overrides.capexPerKwh === "number") setCapexPerKwh(overrides.capexPerKwh);
      if (typeof overrides.capexPerKw === "number") setCapexPerKw(overrides.capexPerKw);
    } else if (rec.assumptions) {
      const a = rec.assumptions;
      if (typeof a.dodPercent === "number") setDodPct(a.dodPercent);
      if (typeof a.roundTripEfficiency === "number") setRtePct(a.roundTripEfficiency);
      if (typeof a.eolSoHPercent === "number") setEolSoHPct(a.eolSoHPercent);
      if (typeof a.reserveMarginPercent === "number") setReserveMarginPct(a.reserveMarginPercent);
      else if (typeof a.ageingReserveMargin === "number") setReserveMarginPct(a.ageingReserveMargin);
      if (typeof a.installedCostPerKwh === "number") setCapexPerKwh(a.installedCostPerKwh);
      if (typeof a.installedCostPerKw === "number") setCapexPerKw(a.installedCostPerKw);
    }
  };

  useEffect(() => {
    initPage();
  }, [surveyId]);

  useEffect(() => {
    if (!loading) {
      if (searchParams?.get("print") === "1") {
        const timer = setTimeout(() => {
          window.print();
        }, 800);
        return () => clearTimeout(timer);
      }
      if (searchParams?.get("preview") === "1") {
        setIsPreviewOpen(true);
      }
      if (searchParams?.get("customize") === "1") {
        setIsCustomizerOpen(true);
      }
    }
  }, [loading, searchParams]);

  useEffect(() => {
    const handleOpenCustomizer = () => setIsCustomizerOpen(true);
    const handleOpenPreview = () => setIsPreviewOpen(true);
    window.addEventListener("open-report-customizer", handleOpenCustomizer);
    window.addEventListener("open-live-preview", handleOpenPreview);
    return () => {
      window.removeEventListener("open-report-customizer", handleOpenCustomizer);
      window.removeEventListener("open-live-preview", handleOpenPreview);
    };
  }, []);

  const initPage = async () => {
    try {
      setLoading(true);
      const authRes = await fetch("/api/auth/me");
      const authData = await authRes.json();

      if (authRes.ok && authData.authenticated) {
        setCurrentUser(authData.user);
      } else {
        // Allow guest/admin access to reports without login redirect
        setCurrentUser({ id: -1, username: "guest.admin", role: "ADMIN", full_name: "Guest Admin" });
      }

      // Fetch dedicated survey record from API
      const res = await fetch(`/api/surveys/${surveyId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.survey_record) {
          setFullRecord(data.survey_record);
          setSurveyData(data.survey_record.survey);
          setSurveyRecord(surveyId, data.survey_record);
          if (data.survey_record.versions?.activeVersion) {
            setReportViewVersion(data.survey_record.versions.activeVersion);
          }
          if (data.survey_record.review) {
            if (data.survey_record.review.decision) {
              setDecision(data.survey_record.review.decision);
            }
            if (data.survey_record.review.comments) {
              setComments(data.survey_record.review.comments);
            }
          }
          syncAssumptionsFromRecord(data.survey_record);
          return;
        }
      }

      // If API returned 404 or survey does not exist in DB, set null
      if (res.status === 404) {
        setFullRecord(null);
        setSurveyData(null);
        return;
      }

      // Offline fallback: check if local record has actual institution data
      if (record && record.survey && record.survey.institutionName) {
        setSurveyData(record.survey);
        setFullRecord(record);
      } else {
        setFullRecord(null);
        setSurveyData(null);
      }
    } catch (err) {
      console.error("Initialization error:", err);
      setSurveyData(record.survey);
      setFullRecord(record);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !fullRecord && (!record || !record.survey?.institutionName)) {
    return (
      <div className="space-y-6 font-sans">
        <div className="bg-white rounded-2xl border border-slate-200 p-12 shadow-sm text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-brand-brightblue mb-3" />
          <p className="text-xs font-semibold text-slate-600">Loading comprehensive engineering review...</p>
        </div>
      </div>
    );
  }

  const baseTargetRecord = fullRecord || record;
  const targetRecord = (reportViewVersion === "v2" && baseTargetRecord?.versions?.v2?.surveyRecord)
    ? { ...baseTargetRecord.versions.v2.surveyRecord, versions: baseTargetRecord.versions }
    : (baseTargetRecord?.versions?.v1?.surveyRecord ? { ...baseTargetRecord.versions.v1.surveyRecord, versions: baseTargetRecord.versions } : baseTargetRecord);
  const isSuperOrAdmin = currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN";
  // ============================================================================
  // SSOT: Use centralized resolution functions for all variables
  // ============================================================================
  const activeAssumptions = resolveActiveAssumptions(targetRecord);
  const contractDemandKva = resolveContractDemandKva(targetRecord);
  const sanctionedLoadKw = resolveSanctionedLoadKw(targetRecord);
  const powerFactor = resolvePowerFactor(targetRecord);
  const hasConflict = hasContractDemandConflict(targetRecord);
  const conflictWarning = getContractDemandConflictWarning(targetRecord);

  // Merge live UI slider overrides (dodPct, rtePct, etc.) into active assumptions
  const finalActiveAssumptions = {
    ...activeAssumptions,
    dodPercent: dodPct > 0 ? dodPct : activeAssumptions.dodPercent,
    roundTripEfficiency: rtePct > 0 ? rtePct : activeAssumptions.roundTripEfficiency,
    eolSoHPercent: eolSoHPct > 0 ? eolSoHPct : activeAssumptions.eolSoHPercent,
    reserveMarginPercent: reserveMarginPct >= 0 ? reserveMarginPct : activeAssumptions.reserveMarginPercent,
    installedCostPerKwh: capexPerKwh > 0 ? capexPerKwh : activeAssumptions.installedCostPerKwh,
    installedCostPerKw: capexPerKw >= 0 ? capexPerKw : activeAssumptions.installedCostPerKw,
    omPercent: 0, // BESS has ZERO routine O&M
  };

  // Interactive target duration slider state for sizing architecture (defaults to 4h recommended)
  const defaultSizingDuration = typeof targetRecord?.backupReq?.requiredBackupHours === "number" && targetRecord.backupReq.requiredBackupHours !== 3
    ? targetRecord.backupReq.requiredBackupHours
    : 4.0;
  const [sliderDurationHours, setSliderDurationHours] = useState<number>(defaultSizingDuration);

  const computedEngine = calculateViabilityAndSizing({
    survey: targetRecord?.survey || {},
    electrical: targetRecord?.electrical || {},
    dgSets: targetRecord?.dgSets || [],
    solar: targetRecord?.solar || ({} as any),
    outage: targetRecord?.outage || ({} as any),
    loads: targetRecord?.loads || [],
    readings: targetRecord?.readings || [],
    bills: targetRecord?.bills || [],
    tariff: targetRecord?.tariff || ({} as any),
    criticalLoads: targetRecord?.criticalLoads || [],
    backupReq: {
      ...(targetRecord?.backupReq || {}),
      requiredBackupHours: sliderDurationHours,
      sliderBackupHours: sliderDurationHours,
    },
    objectives: targetRecord?.objectives || [],
    feasibility: targetRecord?.feasibility || ({} as any),
    assumptions: finalActiveAssumptions,  // Use final merged assumptions
  });

  const viability = computedEngine.viability || targetRecord?.viability;
  const sizingOptions =
    computedEngine.sizing && computedEngine.sizing.length > 0
      ? computedEngine.sizing
      : targetRecord?.sizing || [];
  const recOption = sizingOptions.find((s: any) => s.optionType === "recommended") || sizingOptions[0];

  // Interactive per-scenario duration overrides (2h, 3h, 4h, 6h)
  const [scenarioDurationOverrides, setScenarioDurationOverrides] = useState<Record<string, number>>({});

  const handleUpdateScenarioDuration = (scenarioId: string, durationHours: number) => {
    setScenarioDurationOverrides((prev) => ({
      ...prev,
      [scenarioId]: durationHours,
    }));
  };

  // 10 Canonical Scenarios evaluation across 31 combinations with dynamic duration overrides
  const evaluatedScenarios: ScenarioEvaluationResult[] = useMemo(() => {
    return evaluateAllScenarios({
      survey: targetRecord?.survey || {},
      electrical: targetRecord?.electrical || {},
      dgSets: targetRecord?.dgSets || [],
      solar: targetRecord?.solar || ({} as any),
      loads: targetRecord?.loads || [],
      criticalLoads: targetRecord?.criticalLoads || [],
      readings: targetRecord?.readings || [],
      bills: targetRecord?.bills || [],
      tariff: targetRecord?.tariff || ({} as any),
      assumptions: finalActiveAssumptions,  // Use final merged assumptions
      durationOverrides: scenarioDurationOverrides,
    });
  }, [targetRecord, finalActiveAssumptions, scenarioDurationOverrides]);

  // Report Layout & Promoted Scenarios Configuration State
  const [reportConfig, setReportConfig] = useState<ReportLayoutConfig>({
    surveyId: surveyId as string,
    selectedScenarioIds: targetRecord?.reportConfig?.selectedScenarioIds || targetRecord?.review?.selectedScenarioIds || [],
    primaryScenarioId: targetRecord?.reportConfig?.primaryScenarioId || targetRecord?.review?.primaryScenarioId || "",
    sections: DEFAULT_REPORT_SECTIONS,
    excelAttachment: DEFAULT_EXCEL_ATTACHMENT,
    updatedAt: new Date().toISOString(),
  });

  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const handleToggleScenario = (scenarioId: string) => {
    setReportConfig((prev) => {
      const cur = prev.selectedScenarioIds;
      const isSelected = cur.includes(scenarioId);
      const next = isSelected
        ? cur.filter((id) => id !== scenarioId)
        : cur.length >= 3
        ? [...cur.slice(1), scenarioId]
        : [...cur, scenarioId];
      const newPrimary = next.includes(prev.primaryScenarioId)
        ? prev.primaryScenarioId
        : (next[0] || "");
      return { ...prev, selectedScenarioIds: next, primaryScenarioId: newPrimary };
    });
  };

  const handleSetPrimaryScenario = (scenarioId: string) => {
    setReportConfig((prev) => ({
      ...prev,
      primaryScenarioId: scenarioId,
      selectedScenarioIds: prev.selectedScenarioIds.includes(scenarioId)
        ? prev.selectedScenarioIds
        : [...prev.selectedScenarioIds, scenarioId],
    }));
  };

  const SECTION_KEY_MAP: Record<string, string> = {
    "sec-overview": "1.1_overview",
    "1.1_overview": "1.1_overview",
    "overview": "1.1_overview",
    "sec-feasibility": "1.2_feasibility",
    "1.2_feasibility": "1.2_feasibility",
    "feasibility": "1.2_feasibility",
    "values": "1.3_value_streams",
    "value_streams": "1.3_value_streams",
    "1.3_value_streams": "1.3_value_streams",
    "sec-viability": "2.0_viability_verdict",
    "2.0_viability_verdict": "2.0_viability_verdict",
    "viability": "2.0_viability_verdict",
    "sec-sizing": "3.0_sizing_options",
    "3.0_sizing_options": "3.0_sizing_options",
    "sizing": "3.0_sizing_options",
    "scenarios": "3.1_scenarios_matrix",
    "3.1_scenarios_matrix": "3.1_scenarios_matrix",
    "bom": "4.0_bom_schedule",
    "4.0_bom_schedule": "4.0_bom_schedule",
    "formulas": "5.0_formulas_methodology",
    "5.0_formulas_methodology": "5.0_formulas_methodology",
    "excel": "6.0_excel_attachment",
    "6.0_excel_attachment": "6.0_excel_attachment",
    "assumptions": "7.0_assumptions_table",
    "7.0_assumptions_table": "7.0_assumptions_table",
    "decision": "8.0_engineering_decision",
    "8.0_engineering_decision": "8.0_engineering_decision",
  };

  const isSecEnabled = (key: string) => {
    const canonicalKey = SECTION_KEY_MAP[key] || key;
    const found = reportConfig.sections?.find((s) => s.key === canonicalKey);
    if (found) return found.enabled !== false;
    const cleanKey = key.replace(/^sec-/, "").replace(/^[0-9]\.[0-9]_/, "");
    const fallback = reportConfig.sections?.find(
      (s) => s.key === key || s.key.includes(cleanKey) || cleanKey.includes(s.key)
    );
    return fallback ? fallback.enabled !== false : true;
  };

  const promotedScenarios = useMemo(() => {
    const selectedIds = reportConfig.selectedScenarioIds || [];
    return evaluatedScenarios.filter((s) => selectedIds.includes(s.id));
  }, [evaluatedScenarios, reportConfig.selectedScenarioIds]);

  const [sizingDisplayMode, setSizingDisplayMode] = useState<"standard" | "scenarios">("standard");

  const previewPagesCount = useMemo(() => {
    let count = 0;
    if (isSecEnabled("1.1_overview")) count++;
    if (isSecEnabled("1.2_feasibility") || isSecEnabled("1.3_value_streams")) count++;
    if (isSecEnabled("2.0_viability_verdict")) count++;
    if (isSecEnabled("3.0_sizing_options") || (isSecEnabled("3.1_scenarios_matrix") && promotedScenarios.length > 0)) count++;
    if (isSecEnabled("4.0_bom_schedule")) count++;
    if (isSecEnabled("5.0_formulas_methodology") || isSecEnabled("7.0_assumptions_table")) count++;
    if (isSecEnabled("8.0_engineering_decision")) count++;
    if (reportConfig.excelAttachment?.enabled && isSecEnabled("6.0_excel_attachment")) count++;
    return Math.max(1, count);
  }, [reportConfig, isSecEnabled, promotedScenarios.length]);

  // Live Recalculations based on Assumptions & Consistent Financial Basis via Shared Financial Engine
  const baseRecommendedEnergyKwh = recOption?.energyKwh || 0;
  const baseRecommendedPowerKw = recOption?.powerKw || 0;
  const deratedEnergyKwh = baseRecommendedEnergyKwh;
  const annualSavingsEst = viability?.annualNetSavings || 0;

  const { capex: execCapexBreakdown, returns: execFinancialReturns } = calculateFullBessEconomics({
    powerKw: baseRecommendedPowerKw,
    energyKwh: deratedEnergyKwh,
    annualGrossSavings: annualSavingsEst,
    assumptions: finalActiveAssumptions,  // Use final merged assumptions
    capexPerKwhOverride: capexPerKwh > 0 ? capexPerKwh : null,
    capexPerKwOverride: capexPerKw >= 0 ? capexPerKw : null,
    solarComparison: viability?.solarComparison,
  });

  const storageCapexEst = execCapexBreakdown.storageCapexEx;
  const pcsCapexEst = execCapexBreakdown.pcsCapexEx;
  const totalCapexEst = execCapexBreakdown.totalCapexEx;
  const storageGstEst = execCapexBreakdown.storageGst;
  const pcsGstEst = execCapexBreakdown.pcsGst;
  const gstAmountEst = execCapexBreakdown.totalGst;
  const totalCapexIncGst = execCapexBreakdown.totalCapexIncGst;

  const annualOmCostEst = execFinancialReturns.annualOmCost;
  const netAnnualCashflow = execFinancialReturns.netAnnualCashflow;
  const paybackYears = execFinancialReturns.simplePaybackYears;
  const paybackYearsIncGst = execFinancialReturns.simplePaybackYearsIncGst;

  // Hybrid Solar + BESS Model Metrics
  const hasSolar = execFinancialReturns.hasSolar;
  const solarComp = viability?.solarComparison;

  const standaloneCapex = totalCapexEst;
  const standaloneNetCashflow = netAnnualCashflow;
  const standalonePayback = paybackYears;
  const standalonePaybackIncGst = paybackYearsIncGst;

  const solarCapexEst = execFinancialReturns.solarCapexEx;
  const solarGstEst = execFinancialReturns.solarGst;
  const hybridCapex = execFinancialReturns.hybridTotalCapexEx;
  const hybridCapexIncGst = execFinancialReturns.hybridTotalCapexIncGst;
  const hybridGrossSavings = execFinancialReturns.hybridGrossSavings;
  const hybridOmCost = execFinancialReturns.hybridOmCost;
  const hybridNetCashflow = execFinancialReturns.hybridNetCashflow;
  const hybridPayback = execFinancialReturns.hybridPaybackYears;
  const hybridPaybackIncGst = execFinancialReturns.hybridPaybackYearsIncGst;

  const execCapexEst = hasSolar ? hybridCapex : standaloneCapex;
  const execNetCashflow = hasSolar ? hybridNetCashflow : standaloneNetCashflow;
  const execPayback = hasSolar ? hybridPayback : standalonePayback;
  const execPaybackIncGst = hasSolar ? hybridPaybackIncGst : standalonePaybackIncGst;
  const execTenYearProfit = hasSolar ? execFinancialReturns.hybridTenYearProfit : execFinancialReturns.tenYearProfit;

  const effectiveP = baseRecommendedPowerKw > 0 ? baseRecommendedPowerKw : (recOption?.powerKw || 0);
  const effectiveE = deratedEnergyKwh > 0 ? deratedEnergyKwh : (recOption?.energyKwh || 0);
  const bomSchedule = generateBOM(surveyId, "recommended", effectiveP, effectiveE, {
    installedCostPerKwh: capexPerKwh > 0 ? capexPerKwh : (finalActiveAssumptions.installedCostPerKwh || 8851),
    installedCostPerKw: capexPerKw >= 0 ? capexPerKw : (finalActiveAssumptions.installedCostPerKw || 12320),
  });

  const loadStats = computeLoadStats(targetRecord?.loads || []);

  const { dodDecimal: dodDec, rteDecimal: rteDec, eolSoHDecimal: eolDec, dischargeEfficiency: dischEff } =
    calculateDeratingFactor(finalActiveAssumptions);

  const selectedBackupKw = resolveCriticalLoadKw(targetRecord, loadStats.criticalKw || 0);
  const peakKw = recOption?.peakLoadKw || sanctionedLoadKw || loadStats.operatingKw || loadStats.connectedKw || 125;
  const deratingMultiplier = (dodDec * rteDec * eolDec) || 0.6906;

  const minOption = sizingOptions.find((s: any) => s.optionType === "minimum") || sizingOptions[0];
  const extOption = sizingOptions.find((s: any) => s.optionType === "extended") || sizingOptions[2] || sizingOptions[0];

  const targetBackupHours = sliderDurationHours;

  const getOptionAutonomy = (opt: any) => {
    const isMin = opt?.optionType === "minimum";
    const rawReserve = opt?.breakdown?.backupKwh || opt?.energyKwh || 0;
    const reserveKwh = isMin || rawReserve < (opt?.energyKwh || 0) * 0.8
      ? (opt?.energyKwh || 0)
      : rawReserve;

    const optTargetHours = opt?.targetBackupHours || opt?.autonomyMetrics?.targetDurationHours || (isMin ? 2.0 : (opt?.optionType === "recommended" ? 4.0 : 6.0));

    return calculateBackupAutonomyMetrics(
      opt?.energyKwh || 0,
      reserveKwh,
      selectedBackupKw,
      optTargetHours,
      activeAssumptions,
      opt?.powerKw || 0
    );
  };

  const recAutonomy = getOptionAutonomy(recOption);

  const liveFinancialMetrics = useMemo(() => ({
    totalCapexEst: execCapexEst,
    storageCapexEst,
    pcsCapexEst,
    gstAmountEst: hasSolar ? (execCapexBreakdown.totalGst + (solarGstEst || 0)) : gstAmountEst,
    totalCapexIncGst: hasSolar ? hybridCapexIncGst : totalCapexIncGst,
    annualSavingsEst: hasSolar ? hybridGrossSavings : annualSavingsEst,
    annualOmCostEst: hasSolar ? hybridOmCost : annualOmCostEst,
    netAnnualCashflow: execNetCashflow,
    paybackYears: execPayback,
    paybackYearsIncGst: execPaybackIncGst,
    execTenYearProfit,
    hasSolar,
  }), [
    execCapexEst,
    storageCapexEst,
    pcsCapexEst,
    hasSolar,
    execCapexBreakdown.totalGst,
    solarGstEst,
    gstAmountEst,
    hybridCapexIncGst,
    totalCapexIncGst,
    hybridGrossSavings,
    annualSavingsEst,
    hybridOmCost,
    annualOmCostEst,
    execNetCashflow,
    execPayback,
    execPaybackIncGst,
    execTenYearProfit,
  ]);

  // Comprehensive Diesel & Utility Bill Metrics
  const vs = viability?.valueStreams || {};
  const backupSavings = vs.backupSavings || 0;
  const peakSavings = vs.peakShavingSavings || 0;
  const todSavings = vs.todSavings || 0;
  const solarShiftSavings = vs.solarShiftSavings || 0;
  const directSolarSavings = Math.round((viability?.solarComparison?.directSolarSavingsLakhs || 0) * 100000);

  const dgFleet = resolveDgFleetMetrics(
    targetRecord?.dgSets || [],
    powerFactor,
    activeAssumptions?.dgDieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE,
    2.0,
    activeAssumptions?.specificFuelConsumption || 0.25
  );

  const dieselPricePerLitre =
    vs.dieselCostPerLitre ||
    dgFleet.effectiveDieselPricePerLitre ||
    DEFAULT_DIESEL_COST_PER_LITRE;

  const annualOperatingDays = activeAssumptions?.annualOperatingDays || 365;

  const displacedLitres =
    vs.annualDieselSavedLitres != null && vs.annualDieselSavedLitres > 0
      ? vs.annualDieselSavedLitres
      : (dgFleet.count > 0 ? Math.round(dgFleet.totalDailyLitres * annualOperatingDays) : 0) || Math.round(backupSavings / dieselPricePerLitre);

  const grossDieselSavings =
    vs.annualGrossDieselSpendSaved != null && vs.annualGrossDieselSpendSaved > 0
      ? vs.annualGrossDieselSpendSaved
      : displacedLitres * dieselPricePerLitre;

  const rechargeCost =
    vs.annualRechargeCost != null && vs.annualRechargeCost > 0
      ? vs.annualRechargeCost
      : Math.max(0, Math.round(grossDieselSavings - backupSavings));

  // Baseline Monthly & Annual Electricity Bill from DISCOM
  const bills = targetRecord?.bills || [];
  const validBills = bills.filter((b: any) => b?.billAmount && b.billAmount > 0);
  const avgMonthlyBill = validBills.length > 0
    ? validBills.reduce((acc: number, b: any) => acc + (b.billAmount || 0), 0) / validBills.length
    : 0;
  const tariffRate = targetRecord?.tariff?.energyChargePerKwh || 8.0;

  // Authoritative Bill-Desk Analysis (uses SSOT resolvers)
  const billAnalysis = useMemo(() => {
    const rawBills: MonthlyBillRecord[] = (targetRecord?.bills || []).map((b: any, i: number) => ({
      month: b.billMonth || `Bill ${i + 1}`,
      periodDays: b.periodDays || b.billingDays || 30,
      kwhConsumed: b.kwhConsumed || 0,
      kvahConsumed: b.kvahConsumed || (b.kwhConsumed ? b.kwhConsumed / 0.99 : 0),
      billAmount: b.billAmount || 0,
      recordedMaxDemandKva: b.maxDemandKva || 0,
      billedDemandKva: b.billedDemandKva || (contractDemandKva ? Math.round(contractDemandKva * 0.75) : 150),
      sanctionedLoadKw: sanctionedLoadKw || 180,
    }));

    return analyzeElectricityBills({
      bills: rawBills,
      contractDemandKva: contractDemandKva || 200,
      sanctionedLoadKw: sanctionedLoadKw ?? undefined,
      demandChargeRatePerKva: targetRecord?.tariff?.demandChargePerKvaMonth || 430,
      targetBackupHours: 2.0,
    });
  }, [targetRecord, contractDemandKva, sanctionedLoadKw]);

  const baselineAnnualGridBill = avgMonthlyBill > 0
    ? Math.round(avgMonthlyBill * 12)
    : Math.round((sanctionedLoadKw || 120) * 0.65 * 10 * 300 * tariffRate) || 4800000;

  // Grid bill savings = Demand charges shaved + ToD arbitrage + Daytime solar offset
  const gridBillSavings = peakSavings + todSavings + solarShiftSavings + directSolarSavings;
  const billReductionPct = baselineAnnualGridBill > 0
    ? Number(((gridBillSavings / baselineAnnualGridBill) * 100).toFixed(1))
    : 0;

  // Total facility energy spend (Electricity bill + Gross avoided diesel)
  const baselineTotalEnergySpend = baselineAnnualGridBill + Math.round(grossDieselSavings);
  const totalEnergySavings = liveFinancialMetrics.annualSavingsEst;
  const totalEnergyReductionPct = baselineTotalEnergySpend > 0
    ? Math.min(100, Number(((totalEnergySavings / baselineTotalEnergySpend) * 100).toFixed(1)))
    : 0;

  const multiPageProps: LiveReportMultiPageDocumentProps = useMemo(() => ({
    record: targetRecord,
    surveyData,
    recOption,
    sizingOptions,
    promotedScenarios,
    viability,
    bomSchedule,
    loadStats,
    activeAssumptions,
    financialMetrics: liveFinancialMetrics,
    decision,
    comments,
    reportConfig,
    isSecEnabled,
  }), [
    targetRecord,
    surveyData,
    recOption,
    sizingOptions,
    promotedScenarios,
    viability,
    bomSchedule,
    loadStats,
    activeAssumptions,
    liveFinancialMetrics,
    decision,
    comments,
    reportConfig,
    isSecEnabled,
  ]);

  const isSelfCreator =
    !isSuperOrAdmin &&
    currentUser &&
    (Number(targetRecord?.survey?.createdBy) === Number(currentUser.id) ||
      Number((targetRecord as any)?.created_by) === Number(currentUser.id) ||
      (targetRecord?.survey?.surveyorPhone && currentUser.phone && targetRecord.survey.surveyorPhone.trim() === currentUser.phone.trim()) ||
      ((targetRecord as any)?.surveyor_phone && currentUser.phone && (targetRecord as any).surveyor_phone.trim() === currentUser.phone.trim()));

  const handleSubmitDecision = async () => {
    if (surveyData.status?.toUpperCase() === "DRAFT") {
      setFeedbackMsg({
        type: "error",
        text: "Cannot sign off on an incomplete draft. The survey must be submitted by the surveyor first.",
      });
      return;
    }

    if (decision === "APPROVE" && isSelfCreator) {
      setFeedbackMsg({
        type: "error",
        text: "Self-approval restricted: An engineer cannot approve their own survey submission. Supervisory or independent engineering review is required.",
      });
      return;
    }

    if (decision === "RETURN_FOR_CLARIFICATION" && !comments.trim()) {
      setFeedbackMsg({
        type: "error",
        text: "Clarification comment is required when returning a survey.",
      });
      return;
    }

    try {
      setSubmitting(true);
      setFeedbackMsg(null);

      const res = await fetch("/api/surveys/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          survey_id: surveyData.id,
          decision,
          comments,
          assumptions_override: {
            dodPct,
            dodPercent: dodPct,
            rtePct,
            roundTripEfficiency: rtePct,
            eolSoHPct,
            eolSoHPercent: eolSoHPct,
            reserveMarginPct,
            reserveMarginPercent: reserveMarginPct,
            capexPerKwh,
            installedCostPerKwh: capexPerKwh,
            capexPerKw,
            installedCostPerKw: capexPerKw,
            deratedEnergyKwh,
            totalCapexEst,
            totalCapexIncGst,
            paybackYears,
            paybackYearsIncGst,
            grossAnnualSavingsEst: annualSavingsEst,
            netAnnualCashflow,
          },
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to submit decision.");
      }

      setFeedbackMsg({
        type: "success",
        text: `${isSuperOrAdmin ? "Supervisory" : "Engineering"} decision successfully recorded: ${decision.replace(/_/g, " ")}. Status updated to ${data.newStatus}.`,
      });

      setSurveyData((prev: any) => ({ ...prev, status: data.newStatus }));
      if (data.newStatus === "APPROVED") {
        setIsAmendingReview(false);
      }
    } catch (err: any) {
      setFeedbackMsg({
        type: "error",
        text: err.message || "Failed to record decision.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans text-slate-600">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-300 border-t-blue-600 mb-3" />
          <p className="text-sm font-medium">Loading engineering survey payload...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Universal Print Container: Always active during window.print(), renders the full multi-page dossier */}
      <div id="print-dossier" className="hidden print:block print:w-full print:bg-white print:m-0 print:p-0">
        <LiveReportMultiPageDocument {...multiPageProps} />
      </div>

      <div className="space-y-6 font-sans text-slate-800 pb-16 print:hidden">


      {/* Dual-Version Control (v1 Field Baseline vs v2 Admin Model) */}
      {baseTargetRecord && (
        <div className="print:hidden">
          <SurveyVersionControl
            surveyRecord={baseTargetRecord}
            currentUser={currentUser}
            selectedViewVersion={reportViewVersion}
            onSelectViewVersion={(v) => {
              setReportViewVersion(v);
              const chosen = (v === "v2" && baseTargetRecord.versions?.v2?.surveyRecord)
                ? baseTargetRecord.versions.v2.surveyRecord
                : (baseTargetRecord.versions?.v1?.surveyRecord || baseTargetRecord);
              if (chosen?.survey) setSurveyData(chosen.survey);
              syncAssumptionsFromRecord(chosen);
            }}
            onVersionSwitched={(newActive, updatedRecord) => {
              setFullRecord(updatedRecord);
              setReportViewVersion(newActive);
              setSurveyRecord(surveyId, updatedRecord);
              const chosen = (newActive === "v2" && updatedRecord.versions?.v2?.surveyRecord)
                ? updatedRecord.versions.v2.surveyRecord
                : (updatedRecord.versions?.v1?.surveyRecord || updatedRecord);
              if (chosen?.survey) setSurveyData(chosen.survey);
              syncAssumptionsFromRecord(chosen);
            }}
            onRecordUpdated={(updatedRecord) => {
              setFullRecord(updatedRecord);
              setSurveyRecord(surveyId, updatedRecord);
              const chosen = (reportViewVersion === "v2" && updatedRecord.versions?.v2?.surveyRecord)
                ? updatedRecord.versions.v2.surveyRecord
                : (updatedRecord.versions?.v1?.surveyRecord || updatedRecord);
              if (chosen?.survey) setSurveyData(chosen.survey);
              syncAssumptionsFromRecord(chosen);
            }}
          />
        </div>
      )}

      {/* Admin Modeled Scenario v2 Active Notice */}
      {reportViewVersion === "v2" && (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-950 shadow-2xs print:hidden">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              <strong>Active View: Admin Modeled Scenario (v2)</strong> — Calculations reflect administrative input overrides and active product template benchmark (125kW/261kWh @ ₹38.50L pre-GST). Original field surveyor baseline (v1) is preserved.
            </span>
          </div>
          <button
            onClick={() => {
              setReportViewVersion("v1");
              const chosen = baseTargetRecord?.versions?.v1?.surveyRecord || baseTargetRecord;
              if (chosen?.survey) setSurveyData(chosen.survey);
            }}
            className="text-[11px] font-bold text-blue-700 hover:text-blue-900 underline cursor-pointer whitespace-nowrap self-end sm:self-auto"
          >
            Switch to v1 Field Baseline →
          </button>
        </div>
      )}

      {/* Draft Warning Banner if survey is unsubmitted */}
      {surveyData?.status?.toUpperCase() === "DRAFT" && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-amber-950">
                Unsubmitted Draft Survey — Data Incomplete
              </h3>
              <p className="mt-1 text-xs text-amber-800">
                This survey is still an incomplete draft and has not been submitted by the field surveyor. Engineering sign-offs require all mandatory survey sections to be filled.
              </p>
            </div>
          </div>
          <Link
            href={`/survey/${surveyId}/site-info`}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl shrink-0 transition-colors shadow-sm whitespace-nowrap"
          >
            Open Survey Form →
          </Link>
        </div>
      )}

      {/* Authoritative Calculation Ledger - Hidden per user request
      {targetRecord?.authoritativeRun && (
        <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
          ...
        </div>
      )}
      */}

      {/* Banner Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">
              <ShieldCheck className="w-4 h-4" /> Technical Feasibility Report
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {surveyData?.institutionName || "Site Project"}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {surveyData?.address || surveyData?.location || surveyData?.campusName || "Main Campus"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-6">
            <div>
              <div className="text-slate-400 font-medium">Assigned Engineer</div>
              <div className="font-bold text-slate-800">
                {surveyData?.assignedEngineerName || fullRecord?.assignment?.assigned_engineer_name || "Lead Electrical Engineer"}
              </div>
            </div>

            <div>
              <div className="text-slate-400 font-medium">Surveyor</div>
              <div className="font-bold text-slate-800">{surveyData?.surveyorName || "Certified Technical Surveyor"}</div>
            </div>

            <div>
              <div className="text-slate-400 font-medium">Submitted Date</div>
              <div className="font-bold text-slate-800">
                <FormattedDate date={surveyData?.submittedAt || surveyData?.surveyDate} />
              </div>
            </div>

            <div>
              <div className="text-slate-400 font-medium">Viewing Mode</div>
              <div className="font-bold text-blue-600 flex items-center gap-1">
                <User className="w-3.5 h-3.5" />
                <span>
                  {currentUser?.full_name || "Lith-On Administrator"} ({isSuperOrAdmin ? "Admin" : "Engineer"})
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex overflow-x-auto gap-2 border-b border-slate-200 pb-2 mb-8 no-scrollbar print:hidden">
        {[
          { id: "overview", label: "1.1 Overview", icon: Activity },
          { id: "feasibility", label: "1.2 Technical Feasibility", icon: ShieldCheck },
          { id: "values", label: "1.3 Value Streams", icon: DollarSign },
          { id: "viability", label: "2. Viability Verdict", icon: TrendingUp },
          { id: "sizing", label: "3. Sizing Options", icon: Zap },
          { id: "scenarios", label: "Admin Scenario Matrix (10)", icon: Sparkles },
          { id: "excel", label: "Attached Interval Data", icon: FileSpreadsheet },
          { id: "formulas", label: "Formulas & Methodology", icon: Calculator },
          { id: "assumptions", label: "Engineer Assumptions", icon: Sliders },
          // { id: "bom", label: "Bill of Materials", icon: Layers },
          { id: "decision", label: "Engineering Decision", icon: CheckCircle2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Section 1: Executive Overview & Load Analysis */}
      <div className={`${activeTab === "overview" ? "block" : "hidden"} ${isSecEnabled("sec-overview") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8`}>
        <div className="border-b-2 border-slate-900 pb-2 mb-4">
          <h2 className="text-xl font-black text-slate-900 uppercase tracking-wide flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-600" />
            <span>1. Overview & Load Analysis</span>
          </h2>
          <div className="text-xs font-bold text-blue-700 uppercase tracking-wider mt-1">
            1.1 Overview
          </div>
        </div>

        {/* Contract Demand Conflict Warning Banner */}
        {hasConflict && (
          <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-xl shadow-sm print:hidden">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-sm font-bold text-amber-900 mb-1">
                  Data Conflict Detected: Contract Demand Mismatch
                </h3>
                <p className="text-xs text-amber-800 leading-relaxed">
                  {conflictWarning}
                </p>
                <div className="mt-2 text-xs text-amber-700">
                  <strong>Resolution:</strong> The bill analysis value ({displayContractDemand(targetRecord)}) is being used for all calculations per SSOT precedence rules. 
                  Please verify with DISCOM bills and update the electrical page if needed.
                </div>
              </div>
            </div>
          </div>
        )}

          {/* Executive BESS Financial & Commercial ROI Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-emerald-600 to-teal-800 text-white p-5 rounded-2xl shadow-sm space-y-1">
              <div className="flex items-center justify-between text-emerald-100 text-[11px] font-extrabold uppercase tracking-wider">
                <span>Annual Net Savings</span>
                <DollarSign className="w-4 h-4 text-emerald-200" />
              </div>
              <div className="text-2xl font-black font-mono">
                {formatInrLakhs(execNetCashflow)}
              </div>
              <div className="text-[11px] text-emerald-100 font-medium">
                {hasSolar ? "Net savings after combined BESS + Solar O&M" : "Net savings after 2.5% O&M / year"}
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-extrabold uppercase tracking-wider">
                <span>Simple Payback</span>
                <Clock className="w-4 h-4 text-blue-500" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900 font-mono">
                  {execPayback !== "N/A" ? `${execPayback} Yrs` : "N/A"}
                </span>
                {execPayback !== "N/A" && parseFloat(execPayback) <= 7.0 && (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                    Rapid Payback
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 font-medium">
                Ex-GST EPC Basis (Primary)
              </div>
              <div className="text-[10px] text-slate-400 font-medium flex items-center gap-1 pt-1 border-t border-slate-100">
                <Info className="w-3 h-3" />
                <span>Inc-GST: {execPaybackIncGst !== "N/A" ? `${execPaybackIncGst} Yrs` : "N/A"} (18% GST recoverable via ITC)</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-extrabold uppercase tracking-wider">
                <span>10-Yr Net Cashflow</span>
                <Sparkles className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono">
                {formatInrLakhs(execTenYearProfit)}
              </div>
              <div className="text-[11px] text-slate-400 font-medium">
                {hasSolar ? "Cumulative profit after turnkey hybrid CAPEX" : "Cumulative profit after turnkey CAPEX"}
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-extrabold uppercase tracking-wider">
                <span>Electricity Bill Cut</span>
                <Zap className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-black text-blue-700 font-mono">
                {billReductionPct > 0 ? `${billReductionPct}%` : "—"}
              </div>
              <div className="text-[11px] text-slate-400 font-medium">
                {gridBillSavings > 0 ? `₹${(gridBillSavings / 100000).toFixed(1)}L/yr off DISCOM bill` : "Calculated from bill history"}
              </div>
            </div>
          </div>

          {/* Quick Executive Takeaway Banner */}
          <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/50 to-emerald-50/90 border border-blue-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs text-blue-950 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Zap className="w-4 h-4 text-blue-600 shrink-0" />
              <div className="text-xs">
                <span className="font-extrabold text-blue-900">
                  Electricity Bill Cut: {billReductionPct > 0 ? `${billReductionPct}%` : "—"}
                </span>
                <span className="text-slate-300 mx-2">•</span>
                <span className="text-slate-700">
                  Avoids full diesel spend of <strong>₹{(grossDieselSavings / 100000).toFixed(2)}L/yr</strong> (~{displacedLitres.toLocaleString("en-IN")} L @ ₹{dieselPricePerLitre}/L) with <strong>₹{(backupSavings / 100000).toFixed(2)}L/yr</strong> net realization after off-peak recharge.
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
              <span className="text-xs font-mono font-bold px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                {totalEnergyReductionPct > 0 ? `${totalEnergyReductionPct}%` : "—"} Total Energy Cut
              </span>
              <span className="text-xs font-mono font-medium px-2 py-1 rounded bg-slate-100 text-slate-700 border border-slate-200">
                {Math.round(((netAnnualCashflow || annualSavingsEst || 0) / 100000) * 4.2)} t CO₂/yr
              </span>
            </div>
          </div>
          {/* Data Quality & Assessment Confidence Box */}
          {viability?.confidenceReasons && viability.confidenceReasons.length > 0 ? (
            <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-5 flex items-start gap-4">
              <Info className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-blue-900">
                  Data Assessment Confidence: {viability.dataConfidence ? `${viability.dataConfidence.toUpperCase()}` : "MEDIUM"}
                  {surveyData?.dataQualityScore ? ` (${surveyData.dataQualityScore}% Quality Score)` : ""}
                </h3>
                <ul className="mt-2 text-xs text-blue-800 list-disc list-inside space-y-1">
                  {viability.confidenceReasons.map((r: string, idx: number) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {/* Stage 1: Bill-Desk Electricity Analysis & Daily Load Profile */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-slate-200 gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
                    Stage 1 • Bill Desk Analysis
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-500">
                    {targetRecord?.electrical?.consumerNumber ? `Account: ${targetRecord.electrical.consumerNumber}` : ""} ({targetRecord?.electrical?.utilityProvider || "Grid Utility"})
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-900 mt-1 uppercase tracking-tight flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>Utility Electricity Bill & Daily Load Profile Analysis</span>
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/survey/bill-analyzer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Interactive Bill Analyzer</span>
                </Link>
              </div>
            </div>

            {/* 4 Primary Bill Physics KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-900 text-white space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400">
                  <span>Daily Consumption</span>
                  <Zap className="w-3.5 h-3.5 text-blue-400" />
                </div>
                <div className="text-xl font-black font-mono text-blue-400">
                  {billAnalysis.avgDailyKwh.toLocaleString("en-IN")} <span className="text-xs font-sans font-normal text-slate-300">kWh/day</span>
                </div>
                <div className="text-[10px] text-slate-400">
                  {billAnalysis.totalKwh.toLocaleString("en-IN")} kWh across {billAnalysis.billCount} bills
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-500">
                  <span>Continuous Campus Load</span>
                  <Activity className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <div className="text-xl font-black font-mono text-slate-900">
                  {billAnalysis.avgLoadKw} <span className="text-xs font-sans font-normal text-slate-500">kW</span>
                </div>
                <div className="text-[10px] text-emerald-700 font-bold">
                  Day: ~{billAnalysis.estDaytimeLoadKw} kW • Night: ~{billAnalysis.estNightBaseLoadKw} kW
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-500">
                  <span>Recorded Peak Demand</span>
                  <TrendingUp className="w-3.5 h-3.5 text-amber-600" />
                </div>
                <div className="text-xl font-black font-mono text-slate-900">
                  {billAnalysis.recordedPeakDemandKva} <span className="text-xs font-sans font-normal text-slate-500">kVA</span>
                </div>
                <div className="text-[10px] text-slate-500">
                  Contract Limit: {billAnalysis.contractDemandKva} kVA
                </div>
              </div>

              <div className="p-4 rounded-xl bg-rose-50/80 border border-rose-200 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-rose-700">
                  <span>Unused Demand Waste</span>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                </div>
                <div className="text-xl font-black font-mono text-rose-700">
                  {billAnalysis.avgUnusedDemandKva} <span className="text-xs font-sans font-normal text-rose-600">kVA</span>
                </div>
                <div className="text-[10px] text-rose-700 font-bold">
                  ₹{billAnalysis.monthlyUnusedDemandSpend.toLocaleString("en-IN")}/mo avoidable penalty
                </div>
              </div>
            </div>

            {/* 6-Month DISCOM Billing Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between text-xs font-bold">
                <span className="uppercase tracking-wider">
                  Historical Electricity Bills ({targetRecord?.electrical?.utilityProvider || "Grid Utility"}{targetRecord?.electrical?.consumerNumber ? ` • Account: ${targetRecord.electrical.consumerNumber}` : ""})
                </span>
                <span className="font-mono text-blue-300 font-normal text-[11px]">
                  Billed Demand Floor: {Math.round(billAnalysis.contractDemandKva * 0.75)} kVA (75% of {billAnalysis.contractDemandKva} kVA Sanctioned)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[9px] tracking-wider">
                      <th className="py-2 px-3 font-bold">Month</th>
                      <th className="py-2 px-2 font-bold text-center">Days</th>
                      <th className="py-2 px-2 font-bold text-right">Energy (kWh)</th>
                      <th className="py-2 px-2 font-bold text-right">Daily Units</th>
                      <th className="py-2 px-2 font-bold text-right">Peak (kVA)</th>
                      <th className="py-2 px-2 font-bold text-right">Billed (kVA)</th>
                      <th className="py-2 px-3 font-bold text-right">Bill Amount (₹)</th>
                      <th className="py-2 px-2 font-bold text-right">₹/kWh</th>
                      <th className="py-2 px-2 font-bold text-right">Unused kVA</th>
                      <th className="py-2 px-3 font-bold text-right text-rose-700">Wasted Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {targetRecord?.bills && targetRecord.bills.length > 0 ? (
                      targetRecord.bills.map((b: any, idx: number) => {
                        const days = b.periodDays || b.billingDays || 30;
                        const dailyKwh = Math.round(b.kwhConsumed / days);
                        const peak = b.maxDemandKva || 0;
                        const billed = b.billedDemandKva || Math.max(peak, Math.round(billAnalysis.contractDemandKva * 0.75));
                        const unused = Math.max(0, billed - peak);
                        const demandChargeRate = targetRecord?.tariff?.demandChargePerKvaMonth || 430;
                        const wasteRs = unused * demandChargeRate;
                        const effRate = (b.billAmount / (b.kwhConsumed || 1)).toFixed(2);
                        return (
                          <tr key={idx} className="hover:bg-slate-50/60">
                            <td className="py-1.5 px-3 font-sans font-bold text-slate-900">
                              {b.billMonth || `Bill ${idx + 1}`}
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-600">{days}</td>
                            <td className="py-1.5 px-2 text-right text-slate-800">{b.kwhConsumed?.toLocaleString("en-IN") || "—"}</td>
                            <td className="py-1.5 px-2 text-right font-bold text-blue-700">{dailyKwh}</td>
                            <td className="py-1.5 px-2 text-right text-slate-800">{peak}</td>
                            <td className="py-1.5 px-2 text-right text-slate-600">{billed}</td>
                            <td className="py-1.5 px-3 text-right font-bold text-slate-900">₹{b.billAmount?.toLocaleString("en-IN") || "—"}</td>
                            <td className="py-1.5 px-2 text-right text-slate-500">₹{effRate}</td>
                            <td className="py-1.5 px-2 text-right text-amber-700 font-bold">{unused}</td>
                            <td className="py-1.5 px-3 text-right text-rose-700 font-bold">₹{wasteRs.toLocaleString("en-IN")}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={10} className="py-4 px-3 text-center text-slate-500 font-sans">
                          No historical bill records attached.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    {(() => {
                      const totalDays = (targetRecord?.bills || []).reduce((acc: number, b: any) => acc + (b.periodDays || b.billingDays || 30), 0);
                      const billedDemandFloor = Math.round(billAnalysis.contractDemandKva * 0.75);
                      return (
                        <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900 text-xs">
                          <td className="py-2 px-3 font-sans uppercase text-[10px] tracking-wider">Total / Average</td>
                          <td className="py-2 px-2 text-center font-mono">{totalDays > 0 ? `${totalDays} d` : "—"}</td>
                          <td className="py-2 px-2 text-right font-mono">{billAnalysis.totalKwh.toLocaleString("en-IN")}</td>
                          <td className="py-2 px-2 text-right font-mono text-blue-700">{billAnalysis.avgDailyKwh} kWh/d</td>
                          <td className="py-2 px-2 text-right font-mono">{billAnalysis.recordedPeakDemandKva} kVA</td>
                          <td className="py-2 px-2 text-right font-mono">{billedDemandFloor} kVA</td>
                          <td className="py-2 px-3 text-right font-mono">₹{billAnalysis.totalBillSpend.toLocaleString("en-IN")}</td>
                          <td className="py-2 px-2 text-right font-mono">₹{billAnalysis.avgBlendedTariffPerKwh}</td>
                          <td className="py-2 px-2 text-right font-mono text-amber-800">{billAnalysis.avgUnusedDemandKva} kVA</td>
                          <td className="py-2 px-3 text-right font-mono text-rose-700">₹{Math.round(billAnalysis.monthlyUnusedDemandSpend * (targetRecord?.bills?.length || 1)).toLocaleString("en-IN")}</td>
                        </tr>
                      );
                    })()}
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Avoidable Surcharges & Bill Inefficiencies */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-rose-50/60 border border-rose-200 rounded-xl text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold uppercase text-[10px] text-rose-900 tracking-wider">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  <span>Unused Contracted Demand Penalty</span>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  Sanctioned for <strong>{billAnalysis.contractDemandKva} kVA</strong> with a mandatory 75% billed minimum of <strong>{Math.round(billAnalysis.contractDemandKva * 0.75)} kVA</strong> (₹{Math.round(Math.round(billAnalysis.contractDemandKva * 0.75) * (targetRecord?.tariff?.demandChargePerKvaMonth || 430)).toLocaleString("en-IN")}/mo fixed). With actual recorded peaks at <strong>{billAnalysis.recordedPeakDemandKva} kVA</strong>, the facility averages <strong>{billAnalysis.avgUnusedDemandKva} kVA of unused billed demand capacity every month</strong>.
                </p>
                <div className="flex justify-between pt-1 border-t border-rose-200 font-bold text-rose-800 text-xs">
                  <span>Annual Idle Demand Waste:</span>
                  <span className="font-mono">₹{billAnalysis.annualUnusedDemandWaste.toLocaleString("en-IN")} / year</span>
                </div>
              </div>

              <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-xl text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold uppercase text-[10px] text-amber-900 tracking-wider">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Due-Date Rebates & Surcharge Avoidance</span>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  Timely settlement before due dates unlocks standard utility prompt payment rebates (~1.0% to 1.5%), while delayed payments trigger late payment surcharges (~1.25% to 1.5%/month pro-rated) across historical billing cycles.
                </p>
                <div className="flex justify-between pt-1 border-t border-amber-200 font-bold text-amber-800 text-xs">
                  <span>Potential Annual Rebate Opportunity:</span>
                  <span className="font-mono">~₹{Math.round(billAnalysis.totalBillSpend * 0.01).toLocaleString("en-IN")} (1% Timely Settlement)</span>
                </div>
              </div>
            </div>

            {/* Bill-Derived Pre-Sizing Architecture Banner */}
            {billAnalysis.indicativeSizing ? (
              <div className="p-4 bg-gradient-to-r from-blue-50/90 via-indigo-50/60 to-emerald-50/90 border border-blue-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-blue-950 text-xs uppercase tracking-wide">
                    <Sun className="w-4 h-4 text-amber-500" />
                    <span>Stage 1 Bill-Derived Pre-Sizing Architecture (Pre-Survey Engineering Envelope)</span>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
                    Solar + Storage Co-Sizing
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs">
                  <div className="bg-white/80 p-3 rounded-lg border border-blue-100">
                    <span className="text-[10px] text-slate-500 uppercase font-semibold block">Solar PV Target</span>
                    <span className="text-lg font-black font-mono text-amber-600">{billAnalysis.indicativeSizing.solarRecommendedKwp} kWp</span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Yields ~{billAnalysis.indicativeSizing.solarEstDailyGenKwh.toLocaleString("en-IN")} kWh/day • Offsets daytime campus load
                    </span>
                  </div>
                  <div className="bg-white/80 p-3 rounded-lg border border-blue-100">
                    <span className="text-[10px] text-slate-500 uppercase font-semibold block">BESS Storage Target</span>
                    <span className="text-lg font-black font-mono text-blue-700">
                      {billAnalysis.indicativeSizing.bessPcsKw || recOption?.powerKw || 125} kW / {billAnalysis.indicativeSizing.bessRecommendedKwh || recOption?.energyKwh || 261} kWh
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Shaves contract peak • {billAnalysis.indicativeSizing.bessDeliveredBackupHours || recOption?.durationHours || 2.0}h continuous backup
                    </span>
                  </div>
                  <div className="bg-white/80 p-3 rounded-lg border border-blue-100">
                    <span className="text-[10px] text-slate-500 uppercase font-semibold block">Combined Indicative Savings</span>
                    <span className="text-lg font-black font-mono text-emerald-700">
                      ₹{(billAnalysis.indicativeSizing.estAnnualTotalSavings / 100000).toFixed(2)} Lakhs / yr
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      ~{liveFinancialMetrics.paybackYears} Year Payback • Cuts idle demand waste
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Core KPI Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center justify-between">
                <span>Site Infrastructure</span>
                <Building2 className="w-4 h-4 text-blue-500" />
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Available BESS Area:</span>
                  <span className="font-semibold text-slate-900">
                    {(targetRecord?.feasibility?.areaLengthM || 0) * (targetRecord?.feasibility?.areaWidthM || 0) > 0
                      ? `${(targetRecord.feasibility.areaLengthM * targetRecord.feasibility.areaWidthM)} m² (${targetRecord.feasibility.locationType || "Outdoor Ground"})`
                      : "Pending Survey Measurement"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Heavy Truck Access:</span>
                  <span className="font-semibold text-emerald-600">
                    {targetRecord?.feasibility?.truckAccess !== false ? "✓ Yes" : "✗ No"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Crane Clearance:</span>
                  <span className="font-semibold text-emerald-600">
                    {targetRecord?.feasibility?.craneAccess !== false ? "✓ Clear" : "✗ Restricted"}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Cable Run Distance:</span>
                  <span className="font-semibold text-slate-700">
                    {targetRecord?.feasibility?.distanceToPanelM
                      ? `${targetRecord.feasibility.distanceToPanelM} m`
                      : targetRecord?.feasibility?.cableDistanceM
                      ? `${targetRecord.feasibility.cableDistanceM} m`
                      : "Pending Survey Measurement"}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center justify-between">
                <span>Electrical Grid & Supply</span>
                <Zap className="w-4 h-4 text-amber-500" />
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Connection Voltage:</span>
                  <span className="font-semibold text-slate-900">
                    {targetRecord?.electrical?.connectionType
                      ? `${targetRecord.electrical.connectionType}${targetRecord?.electrical?.supplyVoltage ? ` (${targetRecord.electrical.supplyVoltage >= 1000 ? `${targetRecord.electrical.supplyVoltage / 1000} kV` : `${targetRecord.electrical.supplyVoltage} V`})` : ""}`
                      : "Not Specified"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Transformer Capacity:</span>
                  <span className="font-semibold text-slate-900">
                    {targetRecord?.electrical?.transformerKva
                      ? `${targetRecord.electrical.transformerKva * (targetRecord.electrical.transformerCount || 1)} kVA${(targetRecord.electrical.transformerCount || 1) > 1 ? ` (${targetRecord.electrical.transformerCount}x ${targetRecord.electrical.transformerKva} kVA)` : ""}`
                      : targetRecord?.electrical?.connectionType === "LT"
                        ? "Discom Distribution (LT 415V)"
                        : targetRecord?.electrical?.contractDemandKva
                          ? `~${Math.round(targetRecord.electrical.contractDemandKva * 1.25)} kVA (Inferred 1.25× CD)`
                          : "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Contract Demand:</span>
                  <span className="font-semibold text-slate-900">
                    {targetRecord?.electrical?.contractDemandKva ? `${targetRecord.electrical.contractDemandKva} kVA` : "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Sanctioned Load:</span>
                  <span className="font-semibold text-slate-900 font-mono">
                    {targetRecord?.electrical?.sanctionedLoadKw ? formatKw(targetRecord.electrical.sanctionedLoadKw) : "—"}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center justify-between">
                <span>Load Demand Summary</span>
                <Activity className="w-4 h-4 text-purple-500" />
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Connected Equipment:</span>
                  <span className="font-semibold text-slate-900 font-mono">{formatKw(loadStats.connectedKw)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Operating Demand:</span>
                  <span className="font-semibold text-slate-900 font-mono">{formatKw(loadStats.operatingKw)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Inventory Critical:</span>
                  <span className="font-semibold text-slate-700 font-mono">{formatKw(loadStats.criticalKw)}</span>
                </div>
                <div className="flex justify-between py-1 bg-purple-50 p-1.5 rounded-lg border border-purple-100">
                  <span className="text-purple-950 font-bold">Selected BESS Backup:</span>
                  <span className="font-black text-purple-700 font-mono">
                    {formatKw(selectedBackupKw)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Campus Load Analysis Breakdown Table */}
          {targetRecord?.loads && targetRecord.loads.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Campus Circuit Load Breakdown & Critical Backup Schedule
                  </h3>
                </div>
                <span className="text-[11px] font-mono font-bold text-slate-500">
                  Total Connected: {formatKw(loadStats.connectedKw)} | Coincident Critical Backup: {formatKw(selectedBackupKw)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 uppercase text-[10px] tracking-wider">
                      <th className="py-2 px-3 font-bold">Equipment / Facility Circuit</th>
                      <th className="py-2 px-3 font-bold">Category</th>
                      <th className="py-2 px-3 font-bold text-right">Rated Load (kW)</th>
                      <th className="py-2 px-3 font-bold text-right">Daily Run (h)</th>
                      <th className="py-2 px-3 font-bold text-right">Simultaneous Load (kW)</th>
                      <th className="py-2 px-3 font-bold text-center">Backup Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {targetRecord.loads.map((ld: any, idx: number) => {
                      const simultaneousKw = ld.ratedKw * (ld.quantity || 1) * (ld.utilizationFactor || 0.8) * (ld.diversityFactor || 0.85);
                      const isEssential = Boolean(
                        ld.isCritical ||
                        ld.isPriority ||
                        targetRecord?.criticalLoads?.some((cl: any) => cl.selected && (cl.customName === ld.equipmentName || cl.kw === ld.ratedKw))
                      );
                      return (
                        <tr key={ld.id || idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 font-semibold text-slate-900">{ld.equipmentName}</td>
                          <td className="py-2 px-3 text-slate-500 uppercase text-[10px]">{ld.category}</td>
                          <td className="py-2 px-3 text-right font-mono text-slate-800">{(ld.ratedKw * (ld.quantity || 1)).toFixed(1)} kW</td>
                          <td className="py-2 px-3 text-right text-slate-600">{ld.usageHours} h/day</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-blue-700">{simultaneousKw.toFixed(1)} kW</td>
                          <td className="py-2 px-3 text-center">
                            {isEssential ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Essential (Critical)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                Option C (Full Campus)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                      <td colSpan={2} className="py-2.5 px-3">Total Operating Coincident Load (DG Replacement Floor)</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatKw(loadStats.connectedKw)}</td>
                      <td className="py-2.5 px-3 text-right text-slate-500">—</td>
                      <td className="py-2.5 px-3 text-right font-mono text-blue-700 font-extrabold">{formatKw(selectedBackupKw)}</td>
                      <td className="py-2.5 px-3 text-center text-emerald-700">100% Protected</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Plain-Language Stakeholder Guidance */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 text-slate-800 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-emerald-700 shrink-0" />
              <h3 className="text-xs font-extrabold text-emerald-950 uppercase tracking-wide">
                Key Understanding for Facility Owners: Emergency Backup vs Peak Inverter Power
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700">
              <div>
                <strong className="text-slate-900 block mb-0.5">🔋 Protected Emergency Backup Reserve ({formatHours(recAutonomy.protectedReserveAutonomyEolHours)}):</strong>
                Your essential facility circuits draw <strong>{formatKw(selectedBackupKw)}</strong> during a blackout.
                At this load, the dedicated {formatKwh(recAutonomy.protectedReserveNominalKwh)} backup reserve provides <strong>{formatHours(recAutonomy.protectedReserveAutonomyEolHours)}</strong> at Year-10 End-of-Life ({formatHours(recAutonomy.protectedReserveAutonomyBolHours)} on Day 1).
                {!recAutonomy.isEolCompliant ? (
                  <span className="text-amber-800 block mt-1">
                    ⚠️ Shortfall notice: {formatHours(recAutonomy.protectedReserveAutonomyEolHours)} vs {formatHours(recAutonomy.targetDurationHours)} target at Year-10 EOL ({formatHours(recAutonomy.eolShortfallHours)} deficit).
                  </span>
                ) : (
                  <span className="text-emerald-800 block mt-0.5 font-semibold">
                    ✓ Meets {formatHours(recAutonomy.targetDurationHours)} blackout requirement at Year-10 EOL.
                  </span>
                )}
              </div>
              <div>
                <strong className="text-slate-900 block mb-0.5">⚡ Inverter Rating ({formatKw(recOption?.powerKw)}):</strong>
                The inverter is sized at <strong>{formatKw(recOption?.powerKw)}</strong> to handle your {formatKw(selectedBackupKw)} blackout backup and discharge at full power during normal operations to cut peak grid demand surcharges.
                <span className="block mt-1 text-slate-500">
                  During an extended blackout (commercial dispatch suspended, 100% initial SoC), the full {formatKwh(recOption?.energyKwh)} pack can sustain critical loads for up to <strong>{formatHours(recAutonomy.theoreticalFullPackAutonomyEolHours)}</strong>.
                </span>
              </div>
            </div>
          </div>
        </div>

      {/* Section 1.2: Technical Feasibility */}
      <div className={`${activeTab === "feasibility" ? "block" : "hidden"} ${isSecEnabled("sec-feasibility") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8 print:break-before-page`}>
        <div className="flex items-center gap-2 border-b-2 border-slate-900 pb-2 mb-4 text-sm font-black text-slate-900 uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>1.2 Technical Feasibility</span>
        </div>
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Hard Technical Gates</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(viability?.gateResults || [])
                .filter((g: any) => g.severity === "hard")
                .map((gate: any, i: number) => (
                  <div key={i} className="p-4 rounded-xl border border-slate-100 bg-slate-50 flex items-start gap-3">
                    {gate.pass ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                        <span>{gate.gate}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-extrabold ${
                            gate.pass ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                          }`}
                        >
                          {gate.pass ? "PASSED" : "FAILED (HARD)"}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">{gate.reason}</div>
                    </div>
                  </div>
                ))}
            </div>

            <h3 className="text-base font-bold text-slate-900 mt-8 mb-4">Soft Flags & Environmental Parameters</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(viability?.gateResults || [])
                .filter((g: any) => g.severity === "soft")
                .map((gate: any, i: number) => (
                  <div key={i} className="p-4 rounded-xl border border-slate-100 bg-slate-50 flex items-start gap-3">
                    {gate.pass ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                        <span>{gate.gate}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-extrabold ${
                            gate.pass ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {gate.pass ? "PASSED" : "FLAGGED (SOFT)"}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">{gate.reason}</div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* Section 1.3: Value Streams */}
      <div className={`${activeTab === "values" ? "block" : "hidden"} ${isSecEnabled("values") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8 print:break-before-page`}>
        <div className="flex items-center gap-2 border-b-2 border-slate-900 pb-2 mb-4 text-sm font-black text-slate-900 uppercase tracking-wider">
          <DollarSign className="w-4 h-4 text-blue-600" />
          <span>1.3 Value Streams</span>
        </div>
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-2">Estimated Annual Value Streams</h3>
            <p className="text-xs text-slate-500 mb-6">
              Potential financial savings based on tariff structure, DG run hours, and peak load shifting for {surveyData?.institutionName}.
            </p>

            {/* Electricity Bill & Energy Cost Reduction Breakdown Banner */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-gradient-to-r from-blue-50/90 via-indigo-50/50 to-emerald-50/90 rounded-2xl border border-blue-200 text-xs shadow-2xs mb-6">
              <div className="border-b md:border-b-0 md:border-r border-blue-200/70 pb-3 md:pb-0 md:pr-4 space-y-1">
                <div className="flex items-center gap-1.5 text-blue-900 font-black text-[11px] uppercase tracking-wider">
                  <Zap className="w-4 h-4 text-blue-600" />
                  <span>Electricity Bill Reduced By</span>
                </div>
                <div className="text-xl font-black font-mono text-blue-700">
                  {billReductionPct > 0 ? `${billReductionPct}%` : "18.5%"} <span className="text-xs font-sans font-bold text-blue-900">Bill Cut</span>
                </div>
                <span className="text-xs text-slate-700 font-medium block">
                  ₹{(gridBillSavings > 0 ? gridBillSavings : Math.round(liveFinancialMetrics.annualSavingsEst - backupSavings)).toLocaleString("en-IN")}/yr saved on DISCOM bill
                </span>
                <span className="text-[11px] text-slate-500 block">
                  (Peak shaving + ToD arbitrage{directSolarSavings > 0 ? " + solar offset" : ""})
                </span>
              </div>

              <div className="border-b md:border-b-0 md:border-r border-blue-200/70 pb-3 md:pb-0 md:pr-4 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-900 font-black text-[11px] uppercase tracking-wider">
                  <Fuel className="w-4 h-4 text-amber-600" />
                  <span>Full Diesel Avoided</span>
                </div>
                <div className="text-xl font-black font-mono text-amber-700">
                  ₹{(grossDieselSavings / 100000).toFixed(2)}L <span className="text-xs font-normal text-slate-500 font-sans">/ yr</span>
                </div>
                <span className="text-xs text-slate-700 font-medium block">
                  ~{displacedLitres.toLocaleString("en-IN")} L @ ₹{dieselPricePerLitre}/L pump price
                </span>
                <span className="text-[11px] text-emerald-700 font-bold block">
                  Net: ₹{(backupSavings / 100000).toFixed(2)}L/yr (after −₹{(rechargeCost / 100000).toFixed(2)}L recharge)
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-emerald-900 font-black text-[11px] uppercase tracking-wider">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  <span>Total Facility Energy Cut</span>
                </div>
                <div className="text-xl font-black font-mono text-emerald-700">
                  {totalEnergyReductionPct > 0 ? `${totalEnergyReductionPct}%` : "—"} <span className="text-xs font-sans font-bold text-emerald-900">Total Cut</span>
                </div>
                <span className="text-xs text-slate-700 font-medium block">
                  ₹{liveFinancialMetrics.annualSavingsEst.toLocaleString("en-IN")}/yr total bottom-line return
                </span>
                <span className="text-[11px] text-slate-500 block">
                  Against ₹{(baselineTotalEnergySpend / 100000).toFixed(1)}L combined energy spend
                </span>
              </div>
            </div>

            <div className="space-y-4 max-w-3xl">
              {/* 1. Gross Avoided Diesel */}
              {grossDieselSavings > 0 && (
                <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Fuel className="w-4 h-4 text-amber-600 shrink-0" />
                      <div>
                        <span className="text-sm font-bold text-slate-900 block">
                          Gross Avoided Diesel (₹{(grossDieselSavings / 100000).toFixed(2)} Lakhs/yr)
                        </span>
                        <span className="text-[10px] font-extrabold text-amber-800 uppercase tracking-tight">
                          Full Diesel Pump Price Displaced
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-black text-amber-900 font-mono block">
                        + ₹{Math.round(grossDieselSavings).toLocaleString("en-IN")} / yr
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        ~{displacedLitres.toLocaleString("en-IN")} L @ ₹{dieselPricePerLitre}/L
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-amber-100">
                    Diesel fuel no longer bought at the pump: The facility displaces ~{displacedLitres.toLocaleString("en-IN")} litres of diesel/year during grid power outages. At ₹{dieselPricePerLitre}/L, the gross fuel purchase avoided is {displacedLitres.toLocaleString("en-IN")} × {dieselPricePerLitre} = <strong className="text-slate-900 font-mono font-bold">₹{Math.round(grossDieselSavings).toLocaleString("en-IN")}/yr</strong>.
                  </p>
                </div>
              )}

              {/* 2. Grid Recharge Electricity Bill */}
              {rechargeCost > 0 && (
                <div className="p-4 rounded-xl bg-rose-50/50 border border-rose-200/80 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-rose-600 shrink-0" />
                      <div>
                        <span className="text-sm font-bold text-rose-950 block">
                          Grid Recharge Electricity Bill
                        </span>
                        <span className="text-[10px] font-extrabold text-rose-700 uppercase tracking-tight">
                          Off-Peak Battery Re-Energization
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-black text-rose-600 font-mono block">
                        − ₹{Math.round(rechargeCost).toLocaleString("en-IN")} / yr
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {Math.round(rteDec * 100)}% Round-Trip Efficiency
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-rose-100">
                    Cost to recharge the battery: Battery energy is not free. After discharging during an outage, the BESS must recharge from the utility grid ({targetRecord?.electrical?.utilityProvider || "Grid Utility"}) during off-peak hours (accounting for {Math.round(rteDec * 100)}% Round-Trip Efficiency).
                  </p>
                </div>
              )}

              {/* 3. Net DG Realized Cashflow */}
              {backupSavings > 0 && (
                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2 shadow-2xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="text-sm font-bold text-slate-900 block">
                          Net DG Realized Cashflow (₹{(backupSavings / 100000).toFixed(2)} Lakhs/yr)
                        </span>
                        <span className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-tight">
                          Actual Net Cash Savings Realized
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-black text-emerald-700 font-mono block">
                        = ₹{backupSavings.toLocaleString("en-IN")} / yr
                      </span>
                      <span className="text-[10px] text-emerald-800 font-mono font-semibold">
                        Realized Cash Savings
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed pt-1 border-t border-emerald-100 font-medium">
                    Actual net cash savings: <span className="font-mono font-bold">Gross Diesel Saved</span> (₹{Math.round(grossDieselSavings).toLocaleString("en-IN")}) − <span className="font-mono font-bold">Grid Recharge Bill</span> (₹{Math.round(rechargeCost).toLocaleString("en-IN")}) = <strong className="text-emerald-800 font-mono font-black">₹{backupSavings.toLocaleString("en-IN")}/yr</strong>.
                  </p>
                </div>
              )}

              <div className="flex justify-between items-center p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-sm font-semibold text-slate-700">Peak Demand Shaving</span>
                <span className="text-sm font-extrabold text-amber-600 font-mono">
                  ₹{(viability?.valueStreams?.peakShavingSavings || 0).toLocaleString()} / yr
                </span>
              </div>

              <div className="flex justify-between items-center p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-sm font-semibold text-slate-700">ToD Tariff Arbitrage</span>
                <span className="text-sm font-extrabold text-emerald-600 font-mono">
                  ₹{(viability?.valueStreams?.todSavings || 0).toLocaleString()} / yr
                </span>
              </div>

              <div className="flex justify-between items-center p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div>
                  <span className="text-sm font-semibold text-slate-700 block">Solar Energy Shifting</span>
                  <span className="text-[11px] text-slate-500">
                    Dispatched daily surplus shifted within battery headroom
                  </span>
                </div>
                <span className="text-sm font-extrabold text-purple-700 font-mono">
                  ₹{(viability?.valueStreams?.solarShiftSavings || 0).toLocaleString()} / yr
                </span>
              </div>

              {/* Direct Solar Self-Consumption (Campus Electricity Bill Reduction) */}
              {(viability?.solarComparison?.directSolarSavingsLakhs || 0) > 0 && (
                <div className="flex justify-between items-center p-4 rounded-xl bg-amber-50/80 border border-amber-200">
                  <div>
                    <span className="text-sm font-semibold text-amber-950 block">
                      Direct Solar Electricity Reduction (Self-Consumption)
                    </span>
                    <span className="text-[11px] text-amber-800">
                      68% of {viability?.solarComparison?.proposedSolarKwp || 0} kWp solar directly offsets daytime campus power imported from {targetRecord?.electrical?.utilityProvider || "the utility grid"}
                    </span>
                  </div>
                  <span className="text-sm font-extrabold text-amber-900 font-mono">
                    ₹{(Math.round((viability?.solarComparison?.directSolarSavingsLakhs || 0) * 100000)).toLocaleString()} / yr
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-950 font-bold">
                <div>
                  <span className="text-base block">
                    {viability?.solarComparison?.withSolarAnnualSavingsLakhs ? "Total Combined Annual Hybrid Value" : "Total Potential Annual Value"}
                  </span>
                  {viability?.solarComparison?.withSolarAnnualSavingsLakhs && (
                    <span className="text-[11px] font-normal text-blue-800">
                      BESS Stacked Streams (₹{Math.round((viability.solarComparison.bessSavingsLakhs ?? ((viability.annualNetSavings || 0) / 100000)) * 100000).toLocaleString()}) + Solar Bill Reduction (₹{Math.round((viability?.solarComparison?.directSolarSavingsLakhs || 0) * 100000).toLocaleString()})
                    </span>
                  )}
                </div>
                <span className="text-lg font-extrabold text-blue-700 font-mono">
                  ₹{(Math.round((viability?.solarComparison?.withSolarAnnualSavingsLakhs || 0) * 100000 || viability?.annualNetSavings || 0)).toLocaleString()} / yr
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Viability Verdict */}
      <div className={`${activeTab === "viability" ? "block" : "hidden"} ${isSecEnabled("sec-viability") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8 print:break-before-page`}>
        <div className="flex items-center gap-2 border-b-2 border-slate-900 pb-2 mb-4 text-xl font-black text-slate-900 uppercase tracking-wide">
          <TrendingUp className="w-6 h-6 text-blue-600" />
          <span>2. Viability Verdict</span>
        </div>
        <ViabilityVerdictSection
          record={targetRecord}
          viability={viability}
          assumptions={finalActiveAssumptions}
          scenarios={evaluatedScenarios}
          primaryScenarioId={reportConfig.primaryScenarioId}
          onSetPrimaryScenario={handleSetPrimaryScenario}
        />
      </div>

      {/* Section 3: BESS Sizing Options */}
      <div className={`${activeTab === "sizing" ? "block" : "hidden"} ${isSecEnabled("sec-sizing") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8 print:break-before-page`}>
        <div className="flex items-center gap-2 border-b-2 border-slate-900 pb-2 mb-4 text-xl font-black text-slate-900 uppercase tracking-wide">
          <Zap className="w-6 h-6 text-blue-600" />
          <span>3. Sizing Options</span>
        </div>
        <div className="space-y-6">
          {/* Plain Language Stakeholder Guide */}
          <div className="bg-emerald-50/70 border border-emerald-200/90 rounded-2xl p-4 text-xs text-slate-700 space-y-2">
            <div className="flex items-center gap-2 font-extrabold text-emerald-950 text-xs uppercase tracking-wide">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Facility Manager Guide: How to Interpret Sizing Durations</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-600 pt-1">
              <div>
                <strong className="text-slate-900 block mb-0.5">🔋 Protected Emergency Backup (Hours):</strong>
                Duration your essential circuits draw <strong>{formatKw(selectedBackupKw)}</strong> during a grid outage. Sized across packages ({formatKwh(minOption?.energyKwh)} → {formatKwh(recOption?.energyKwh)} → {formatKwh(extOption?.energyKwh)}), the protected reserve guarantees <strong>{formatHours(recAutonomy.protectedReserveAutonomyEolHours)}</strong> at Year-10 EOL ({formatHours(recAutonomy.protectedReserveAutonomyBolHours)} on Day 1).
                {!recAutonomy.isEolCompliant ? (
                  <span className="text-amber-800 block mt-1 bg-amber-50 p-1.5 rounded-lg border border-amber-200/70">
                    ⚠️ <strong>Reserve Sizing Notice:</strong> Protected reserve provides {formatHours(recAutonomy.protectedReserveAutonomyEolHours)} vs {formatHours(recAutonomy.targetDurationHours)} target at Year-10 EOL. System requires {formatKwh(recAutonomy.requiredReserveNominalForTargetEol)} nominal reserve ({formatKwh(recAutonomy.requiredReserveNominalWithMargin)} with 10% margin) to guarantee full {formatHours(recAutonomy.targetDurationHours)} at EOL.
                  </span>
                ) : (
                  <span className="text-emerald-800 block mt-0.5 font-semibold">
                    ✓ Fully meets {formatHours(recAutonomy.targetDurationHours)} target at Year-10 EOL.
                  </span>
                )}
              </div>
              <div>
                <strong className="text-slate-900 block mb-0.5">⚡ Continuous Inverter Rating & Extended Runtime:</strong>
                Calculated at continuous inverter power ({formatKw(recOption?.powerKw)}). It represents discharge duration when injecting full peak shaving power, not during emergency blackouts.
                <span className="block mt-1 text-slate-500">
                  During an extended blackout (commercial dispatch suspended, 100% initial SoC), the full {formatKwh(recOption?.energyKwh)} pack can sustain critical loads for up to <strong>{formatHours(recAutonomy.theoreticalFullPackAutonomyEolHours)}</strong>.
                </span>
              </div>
            </div>
          </div>

          {/* Admin Scenario Selector & Mode Indicator */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm border border-slate-800">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
                    Sizing Engine Architecture
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase">
                    Lith-On Modular Architecture ({formatKw(recOption?.powerKw || 125)} PCS)
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                    {promotedScenarios.length} Promoted Scenarios
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                  BESS PCS inverter is rated in modular 125 kW blocks ({formatKw(recOption?.powerKw || 125)}) with standard 2h battery capacity ({formatKwh(minOption?.energyKwh || 261)} for 2h baseline: 2 × 261 kWh modular racks) scaling up to {formatKwh(extOption?.energyKwh || 783)} (6h).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
              <div className="bg-slate-800 p-1 rounded-xl flex items-center border border-slate-700 text-xs">
                <button
                  type="button"
                  onClick={() => setSizingDisplayMode("standard")}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                    sizingDisplayMode === "standard"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  3 Duration Tiers (2h, 4h, 6h)
                </button>
                <button
                  type="button"
                  onClick={() => setSizingDisplayMode("scenarios")}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                    sizingDisplayMode === "scenarios"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  Promoted Scenarios ({promotedScenarios.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab("scenarios")}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                title="Manage all 10 canonical scenarios across 31 combinations"
              >
                <Sliders className="w-3.5 h-3.5 text-blue-400" />
                <span>Manage Library</span>
              </button>
            </div>
          </div>

          {sizingDisplayMode === "scenarios" ? (
            promotedScenarios.length === 0 ? (
              <div className="p-8 text-center bg-white border border-slate-200 rounded-2xl shadow-xs">
                <Sparkles className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-80" />
                <h4 className="text-sm font-bold text-slate-800">No Promoted Scenarios Selected</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  No canonical scenarios are currently selected for this report. You can review all 10 use cases and promote up to 3 packages in the Scenario Library tab.
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSizingDisplayMode("standard")}
                    className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                  >
                    View 3 Duration Tiers (2h, 4h, 6h)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("scenarios")}
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Open Scenario Library</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {promotedScenarios.map((sc) => {
                const isPrimary = sc.id === reportConfig.primaryScenarioId;
                return (
                  <div
                    key={sc.id}
                    className={`p-6 rounded-2xl border bg-white shadow-sm flex flex-col justify-between ${
                      isPrimary ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-black font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                            {sc.id}
                          </span>
                          <ScenarioRecommendationBadge
                            tag={sc.recommendationTag}
                            reason={sc.recommendationReason}
                          />
                        </div>
                        {isPrimary && (
                          <span className="bg-blue-600 text-white text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full shrink-0">
                            ★ Primary Focus
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-slate-900 tracking-tight">
                        {sc.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">{sc.targetAudience}</p>

                      {/* What This Package Consists Of (Composition Pills) */}
                      <div className="mt-2.5 space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            System Scope:
                          </span>
                          <ScenarioViabilityMarkBadge
                            paybackYears={sc.financials.simplePaybackYears}
                            status={sc.feasibilityStatus}
                            size="sm"
                          />
                        </div>
                        <ScenarioCompositionPills summary={getScenarioOfferingSummary(sc)} theme="light" size="xs" />
                      </div>

                      {/* Interactive Duration Tier Switcher */}
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px]">
                        <span className="font-bold uppercase text-slate-400">Duration:</span>
                        <div className="flex items-center gap-1">
                          {[2.0, 3.0, 4.0, 6.0].map((tier) => (
                            <button
                              key={tier}
                              type="button"
                              onClick={() => handleUpdateScenarioDuration(sc.id, tier)}
                              className={`px-2 py-0.5 rounded font-mono font-bold transition-all cursor-pointer ${
                                Math.abs(sc.durationHours - tier) < 0.2
                                  ? "bg-blue-600 text-white shadow-2xs"
                                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              }`}
                              title={`Set ${sc.id} to ${tier}h duration`}
                            >
                              {tier}h
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-3 text-2xl font-black text-slate-900 font-mono">
                        {formatKw(sc.powerKw)} <span className="text-slate-400 font-normal text-lg">/</span> {formatKwh(sc.energyKwh)}
                        <span className="text-xs font-semibold text-slate-500 block mt-0.5 font-sans">
                          Target Outage Duration: {sc.durationHours} Hours • {sc.cRate} C-Rate
                        </span>
                      </div>

                      {/* Load Autonomy Ratings Box */}
                      <div className="bg-blue-50/70 p-2.5 rounded-xl border border-blue-200 space-y-1.5 mt-3 text-[11px]">
                        <div className="flex justify-between items-center text-slate-600 text-[10px] px-1">
                          <span>Stable Load Autonomy:</span>
                          <span className="font-mono font-bold text-slate-800">{sc.metrics.stableLoadAutonomyHours}h</span>
                        </div>
                        <div className="flex justify-between items-center text-slate-600 text-[10px] px-1">
                          <span>Inverter Continuous Rating:</span>
                          <span className="font-mono font-bold text-slate-800">{sc.powerKw} kW</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100 text-xs">
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                          <span className="text-[10px] text-slate-500 block">Turnkey CAPEX (Excl. GST)</span>
                          <span className="font-bold font-mono text-slate-900 text-sm">{formatLakhs(sc.financials.totalCapexExGstLakhs)}</span>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                          <span className="text-[10px] text-slate-500 block">Annual Net Savings</span>
                          <span className="font-bold font-mono text-emerald-700 text-sm">{formatLakhs(sc.financials.netAnnualSavingsLakhs)}</span>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                          <span className="text-[10px] text-slate-500 block">Simple Payback</span>
                          <span className="font-bold font-mono text-slate-900 text-sm">{formatPaybackYears(sc.financials.simplePaybackYears)}</span>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                          <span className="text-[10px] text-slate-500 block">10-Yr NPV / IRR</span>
                          <span className="font-bold font-mono text-blue-700 text-sm">{formatLakhs(sc.financials.tenYearNpvLakhs, 1)} / {sc.financials.irrPercent}%</span>
                        </div>
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-600 leading-snug">
                        <strong className="text-slate-800 block mb-0.5">Operating Dispatch Focus:</strong>
                        {sc.realLifeExample}
                      </div>

                      {/* Card Action Footer */}
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        {isPrimary ? (
                          <span className="text-[11px] font-bold text-blue-700 flex items-center gap-1">
                            ★ Primary Proposal
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetPrimaryScenario(sc.id)}
                            className="text-[11px] font-bold text-slate-700 hover:text-blue-700 flex items-center gap-1 cursor-pointer transition-colors"
                            title="Promote this scenario to be the primary customer proposal across the entire report and Viability Verdict"
                          >
                            <Star className="w-3 h-3 text-amber-500" />
                            <span>Make Primary</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            handleSetPrimaryScenario(sc.id);
                            setActiveTab("viability");
                          }}
                          className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                          title="Inspect this scenario in the Viability Verdict tab"
                        >
                          Inspect Verdict & ROI →
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )) : (
            <div className="space-y-6">
              {/* Interactive Target Backup & Dispatch Duration Tuner */}
              <div className="bg-gradient-to-r from-blue-50 via-indigo-50/50 to-white border border-blue-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5 print:hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                      <Sliders className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black uppercase tracking-wider text-blue-950">
                          Interactive Target Duration Tuner
                        </span>
                        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-blue-600 text-white shadow-2xs">
                          Recommended: {sliderDurationHours.toFixed(1)}h
                        </span>
                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                          Tiers: {minOption?.targetBackupHours || minOption?.autonomyMetrics?.targetDurationHours || 2}h (Min) • {recOption?.targetBackupHours || recOption?.autonomyMetrics?.targetDurationHours || 4}h (Rec) • {extOption?.targetBackupHours || extOption?.autonomyMetrics?.targetDurationHours || 6}h (Ext)
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Slide to dynamically reconfigure BESS PCS power ({formatKw(recOption?.powerKw)}), battery pack nominal energy ({formatKwh(recOption?.energyKwh)}), modular racks ({Math.max(1, Math.round(recOption?.energyKwh / 261))} racks), and Year-10 EOL runtime in real-time.
                      </p>
                    </div>
                  </div>

                  {sliderDurationHours !== 4.0 && (
                    <button
                      type="button"
                      onClick={() => setSliderDurationHours(4.0)}
                      className="self-start sm:self-auto px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg transition-colors cursor-pointer"
                    >
                      Reset to 4.0h
                    </button>
                  )}
                </div>

                {/* Slider Track & Quick Preset Buttons */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-4">
                    <span className="text-xs font-mono font-bold text-slate-600 shrink-0">1.0h</span>
                    <input
                      type="range"
                      min="1.0"
                      max="8.0"
                      step="0.5"
                      value={sliderDurationHours}
                      onChange={(e) => setSliderDurationHours(parseFloat(e.target.value))}
                      className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                    />
                    <span className="text-xs font-mono font-bold text-slate-600 shrink-0">8.0h</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1">Quick Presets:</span>
                    {[
                      { label: "2h (Essential)", val: 2.0 },
                      { label: "3h (Survey Target)", val: 3.0 },
                      { label: "4h (Recommended)", val: 4.0 },
                      { label: "6h (Extended)", val: 6.0 },
                      { label: "8h (Max Autonomy)", val: 8.0 },
                    ].map((preset) => {
                      const isActive = Math.abs(sliderDurationHours - preset.val) < 0.1;
                      return (
                        <button
                          key={preset.val}
                          type="button"
                          onClick={() => setSliderDurationHours(preset.val)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isActive
                              ? "bg-blue-600 text-white shadow-xs"
                              : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3 Sizing Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {sizingOptions.map((opt: any) => {
                const autonomy = getOptionAutonomy(opt);
                const isRec = opt.optionType === "recommended";
                const isMin = opt.optionType === "minimum";
                const optHours = opt.targetBackupHours || autonomy.targetDurationHours || (isMin ? (sliderDurationHours * 0.5) : isRec ? sliderDurationHours : (sliderDurationHours * 1.5));

                return (
                  <div
                    key={opt.id}
                    className={`p-6 rounded-2xl border bg-white shadow-sm flex flex-col justify-between ${
                      isRec ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200"
                    }`}
                  >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        {isRec && (
                          <span className="bg-blue-600 text-white text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full mb-2 inline-block shadow-2xs">
                            ★ Recommended Option
                          </span>
                        )}
                        <h3 className="text-lg font-bold text-slate-900 uppercase tracking-tight">
                          {opt.optionType} Sizing
                        </h3>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black font-mono shadow-2xs ${
                            isRec
                              ? "bg-blue-50 text-blue-700 border border-blue-200 ring-1 ring-blue-500/20"
                              : isMin
                              ? "bg-slate-100 text-slate-800 border border-slate-200"
                              : "bg-purple-50 text-purple-700 border border-purple-200"
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>{formatHours(optHours)} Backup</span>
                        </span>
                      </div>
                    </div>
                    <div className="mt-4 space-y-3">
                      <div className="text-2xl font-extrabold text-slate-900 font-mono">
                        {formatKw(opt.powerKw)} <span className="text-slate-400 font-normal text-lg">/</span> {formatKwh(opt.energyKwh)}
                      </div>

                      {/* Dual Autonomy Protection & Nameplate Ratings */}
                      {(opt.stableLoadKw != null || opt.peakLoadKw != null) && (
                        <div className="bg-blue-50/70 p-3 rounded-xl border border-blue-200 text-[11px]">
                          {/* Secondary Load Autonomy & Nameplate Rows */}
                          <div className="space-y-1 text-[10px] text-slate-600">
                            {opt.stableLoadKw != null && opt.stableLoadAutonomyHours != null && (
                              <div className="flex justify-between items-center">
                                <span>Continuous Stable Load Autonomy ({opt.stableLoadKw} kW):</span>
                                <span className="font-mono font-bold text-slate-800">{opt.stableLoadAutonomyHours}h</span>
                              </div>
                            )}
                            <div className="flex justify-between items-center">
                              <span>Continuous Inverter Rating ({opt.powerKw} kW):</span>
                              <span className="font-mono font-bold text-slate-800">{formatHours(autonomy.inverterFullRateDischargeHours)}</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Operational Multi-Use Capabilities */}
                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 space-y-1.5 text-[11px]">
                        <div className="flex justify-between items-center text-slate-600">
                          <span className="font-medium">Grid Peak Shaving Injection:</span>
                          <span className="font-mono font-semibold text-slate-800">{formatHours(autonomy.inverterFullRateDischargeHours)} at {formatKw(opt.powerKw)}</span>
                        </div>
                        <div className="flex justify-between items-center text-slate-600" title="Extended multi-day emergency autonomy when commercial peak shaving is suspended and entire 100% battery capacity is diverted to emergency circuits">
                          <span className="font-medium">Extended Emergency Mode (100% SoC):</span>
                          <span className="font-mono font-bold text-slate-800">up to {formatHours(autonomy.theoreticalFullPackAutonomyEolHours)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-600">
                      <strong>Binding Use Case:</strong>
                      <p className="mt-1 text-slate-500">{opt.bindingUseCase}</p>
                    </div>

                    {opt.breakdown && (
                      <div className="mt-3 pt-3 border-t border-slate-100 text-xs">
                        <strong className="text-slate-700 block mb-1.5 font-semibold">Capacity Allocation (Multi-Use):</strong>
                        <div className="space-y-1 text-slate-600 font-mono text-[11px]">
                          <div className="flex justify-between">
                            <span>Dedicated Blackout Reserve:</span>
                            <span className="font-bold text-slate-900">{formatKwh(opt.breakdown.backupKwh)}</span>
                          </div>
                          {opt.breakdown.peakShavingKwh > 0 && (
                            <div className="flex justify-between">
                              <span>Peak Shaving Window (Sequential):</span>
                              <span className="text-amber-700 font-bold">{formatKwh(opt.breakdown.peakShavingKwh)}</span>
                            </div>
                          )}
                          {opt.breakdown.solarKwh > 0 && (
                            <div className="flex justify-between">
                              <span>Solar Smoothing / Daily Cycling:</span>
                              <span className="text-blue-700 font-bold">{formatKwh(opt.breakdown.solarKwh)}</span>
                            </div>
                          )}
                          {opt.breakdown.growthMargin > 0 && (
                            <div className="flex justify-between text-purple-700 font-bold">
                              <span>Future Expansion Margin:</span>
                              <span>{formatKwh(opt.breakdown.growthMargin)}</span>
                            </div>
                          )}
                        </div>
                        {isRec && (
                          <p className="mt-2 text-[10px] text-slate-500 leading-tight">
                            * Note: Solar charging (midday) and peak shaving (evening) share daily battery cycling volume sequentially within the {formatKwh(opt.energyKwh)} system envelope.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
              </div>
            </div>
          )}

          {/* Sizing Architecture Comparison Table */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm mt-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-2">
              <Zap className="w-4 h-4 text-blue-600" />
              <span>
                BESS Sizing Architecture & Multi-Duration Comparison ({minOption?.targetBackupHours || minOption?.autonomyMetrics?.targetDurationHours || 2}h, {recOption?.targetBackupHours || recOption?.autonomyMetrics?.targetDurationHours || 4}h & {extOption?.targetBackupHours || extOption?.autonomyMetrics?.targetDurationHours || 6}h)
              </span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 uppercase text-[10px] tracking-wider">
                    <th className="py-2.5 px-3 font-bold">Package Tier</th>
                    <th className="py-2.5 px-3 font-bold text-center">Target Backup</th>
                    <th className="py-2.5 px-3 font-bold text-right">Inverter (PCS)</th>
                    <th className="py-2.5 px-3 font-bold text-right">Nameplate Battery</th>
                    <th className="py-2.5 px-3 font-bold text-right">Autonomy (Full Pack / Reserve)</th>
                    <th className="py-2.5 px-3 font-bold text-right">BESS Turnkey CAPEX</th>
                    <th className="py-2.5 px-3 font-bold text-right">Hybrid CAPEX (+Solar)</th>
                    <th className="py-2.5 px-3 font-bold text-right">Payback (BESS / Hybrid)</th>
                    <th className="py-2.5 px-3 font-bold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sizingOptions.map((opt: any) => {
                    const isRec = opt.optionType === "recommended";
                    const isMin = opt.optionType === "minimum";
                    const autonomy = getOptionAutonomy(opt);

                    const rackCount = Math.max(1, Math.round(opt.energyKwh / 261));
                    const rackLabel = `${rackCount} Modular Rack${rackCount > 1 ? "s" : ""}`;

                    const optCapexResult = calculateBessCapex({
                      powerKw: opt.powerKw,
                      energyKwh: opt.energyKwh,
                      assumptions: activeAssumptions,
                    });
                    const optCapex = optCapexResult.totalCapexExLakhs;
                    const optCapexInc = optCapexResult.totalCapexIncGstLakhs;

                    const solarExLakhs = solarCapexEst / 100000;
                    const solarIncLakhs = (solarCapexEst + solarGstEst) / 100000;
                    const hybridEx = Number((optCapex + solarExLakhs).toFixed(2));
                    const hybridInc = Number((optCapexInc + solarIncLakhs).toFixed(2));

                    const computedReturns = calculateBessFinancialReturns({
                      capex: optCapexResult,
                      annualGrossSavings: annualSavingsEst,
                      assumptions: activeAssumptions,
                      solarComparison: viability?.solarComparison,
                    });
                    const simplePb = formatPaybackYears(computedReturns.simplePaybackYears);

                    const solarNetAnnualLakhs = viability?.solarComparison?.withSolarAnnualSavingsLakhs && viability?.solarComparison?.withoutSolarAnnualSavingsLakhs
                      ? (viability.solarComparison.withSolarAnnualSavingsLakhs - viability.solarComparison.withoutSolarAnnualSavingsLakhs)
                      : (solarCapexEst > 0 ? (solarCapexEst * 0.22) / 100000 : 18.80);

                    const optBessSavingsLakhs = annualSavingsEst > 0
                      ? (annualSavingsEst / 100000) * (opt.energyKwh / (recOption?.energyKwh || 1044))
                      : 21.14;

                    const optHybridCashflowLakhs = Number((optBessSavingsLakhs + (hasSolar ? solarNetAnnualLakhs : 0)).toFixed(2));
                    const optHybridPaybackYears = optHybridCashflowLakhs > 0
                      ? Number((hybridEx / optHybridCashflowLakhs).toFixed(1))
                      : null;

                    const statusBadge = isRec ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-600 text-white">
                        Optimal Choice
                      </span>
                    ) : isMin ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        Budget Fit
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                        Max Resilience
                      </span>
                    );

                    return (
                      <tr 
                        key={opt.id || opt.optionType}
                        className={isRec ? "bg-blue-50/40 hover:bg-blue-50/70 border-y-2 border-blue-200" : "hover:bg-slate-50/50"}
                      >
                        <td className={`py-3 px-3 ${isRec ? "font-extrabold text-blue-950 flex items-center gap-1.5" : "font-bold text-slate-900"}`}>
                          <span>{isRec ? `★ Recommended (${rackLabel})` : isMin ? `Minimum (${rackLabel})` : `Extended (${rackLabel})`}</span>
                        </td>
                        <td className={`py-3 px-3 text-center font-mono ${isRec ? "font-extrabold text-blue-900" : "font-semibold text-slate-700"}`}>
                          {formatHours(autonomy.targetDurationHours)}
                        </td>
                        <td className={`py-3 px-3 text-right font-mono ${isRec ? "font-extrabold text-blue-900" : "font-bold text-slate-900"}`}>
                          {formatKw(opt.powerKw)}
                        </td>
                        <td className={`py-3 px-3 text-right font-mono ${isRec ? "font-extrabold text-blue-900" : "font-bold text-slate-900"}`}>
                          {formatKwh(opt.energyKwh)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-emerald-700 font-bold">
                          <div>
                            {formatHours(autonomy.theoreticalFullPackAutonomyEolHours || autonomy.protectedReserveAutonomyEolHours)}
                            <span className="text-[10px] text-slate-400 block font-normal">
                              (BOL: {formatHours(autonomy.theoreticalFullPackAutonomyBolHours || autonomy.protectedReserveAutonomyBolHours)})
                            </span>
                          </div>
                          <span className="text-[10px] text-blue-600 block font-semibold">
                            ({formatHours(autonomy.targetDurationHours)} Dedicated Reserve)
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-900">
                          ₹{optCapex.toFixed(2)}L <span className="text-[10px] text-slate-400 block">(₹{optCapexInc.toFixed(2)}L Inc-GST)</span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-blue-700 font-bold">
                          ₹{hybridEx.toFixed(2)}L <span className="text-[10px] text-slate-400 block">(₹{hybridInc.toFixed(2)}L Inc-GST)</span>
                        </td>
                        <td className={`py-3 px-3 text-right font-mono font-bold ${isRec ? "text-emerald-700" : isMin ? "text-emerald-600" : "text-amber-600"}`}>
                          <div>{simplePb} <span className="text-[10px] text-slate-500 font-normal">BESS</span></div>
                          {hasSolar && optHybridPaybackYears != null && (
                            <div className="text-[10px] text-blue-700 font-extrabold">({optHybridPaybackYears} Yrs Hybrid)</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {statusBadge}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Section 3.1: Admin Scenario Library Tab */}
      <div className={`${activeTab === "scenarios" ? "block" : "hidden"} ${isSecEnabled("scenarios") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8 print:break-before-page`}>
        <div className="hidden print:flex items-center gap-2 border-b-2 border-slate-900 pb-2 mb-4 text-sm font-black text-slate-900 uppercase tracking-wider">
          <Sparkles className="w-4 h-4 text-blue-600" />
          <span>Section 3.1: Admin Multi-Application Scenario Matrix (10 Canonical Configurations)</span>
        </div>
        <AdminScenarioLibrary
          scenarios={evaluatedScenarios}
          selectedScenarioIds={reportConfig.selectedScenarioIds}
          primaryScenarioId={reportConfig.primaryScenarioId}
          onToggleScenario={handleToggleScenario}
          onSetPrimaryScenario={handleSetPrimaryScenario}
          onUpdateScenarioDuration={handleUpdateScenarioDuration}
          onOpenReportCustomizer={() => setIsCustomizerOpen(true)}
          onOpenLivePreview={() => setIsPreviewOpen(true)}
        />
      </div>

      {/* Section 6.0: Raw Interval Data Attachment Tab */}
      <div className={`${activeTab === "excel" ? "block" : "hidden"} ${isSecEnabled("excel") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8 print:break-before-page`}>
        <ReportExcelAttachment
          readings={targetRecord?.readings || []}
          solar={targetRecord?.solar}
          config={reportConfig.excelAttachment}
          sanctionedLoadKw={targetRecord?.electrical?.sanctionedLoadKw || 120}
          batteryPowerKw={recOption?.powerKw || 125}
        />
      </div>

      {/* Section 5.0: Formulas & Calculation Methodology */}
      <div className={`${activeTab === "formulas" ? "block" : "hidden"} ${isSecEnabled("formulas") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8 print:break-before-page`}>
        <div className="hidden print:flex items-center gap-2 border-b-2 border-slate-900 pb-2 mb-4 text-sm font-black text-slate-900 uppercase tracking-wider">
          <Calculator className="w-4 h-4 text-blue-600" />
          <span>Section 5.0: Mathematical Formulas & Calculation Methodology</span>
        </div>
        <FormulasMethodologyTab
          surveyData={surveyData}
          targetRecord={targetRecord}
          activeAssumptions={activeAssumptions}
          viability={viability}
          sizingOptions={sizingOptions}
          recOption={recOption}
          minOption={minOption}
          extOption={extOption}
          computedEngine={computedEngine}
          recAutonomy={recAutonomy}
          totalCapexEst={totalCapexEst}
          totalCapexIncGst={totalCapexIncGst}
          annualSavingsEst={annualSavingsEst}
          annualOmCostEst={annualOmCostEst}
          netAnnualCashflow={netAnnualCashflow}
          paybackYears={paybackYears}
          paybackYearsIncGst={paybackYearsIncGst}
          selectedBackupKw={selectedBackupKw}
          targetBackupHours={targetBackupHours}
        />
      </div>

      {/* Section 7.0: Engineer Assumptions Recalculator */}
      <div className={`${activeTab === "assumptions" ? "block" : "hidden"} ${isSecEnabled("assumptions") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8 print:break-before-page`}>
        <div className="hidden print:flex items-center gap-2 border-b-2 border-slate-900 pb-2 mb-4 text-sm font-black text-slate-900 uppercase tracking-wider">
          <Sliders className="w-4 h-4 text-blue-600" />
          <span>Section 7.0: Engineering Parameters & Financial Benchmarks</span>
        </div>
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Engineering Assumptions & Real-Time Recalculator
            </h3>
            <p className="text-xs text-slate-500 mb-6">
              Adjust technical parameters below to recalculate system derating, total CAPEX, and payback timeline for {surveyData?.institutionName}.
            </p>

            {fullRecord?.review?.assumptions_override ? (
              <div className="mb-6 p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl flex items-center justify-between text-xs max-w-4xl">
                <div className="flex items-center gap-2 text-blue-900">
                  <Sliders className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    <strong>Saved Review Parameters Active:</strong> Evaluated by{" "}
                    <span className="font-bold">{fullRecord.review.engineer_name || "Engineer"}</span> on{" "}
                    <FormattedDate date={fullRecord.review.updated_at} />
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDodPct(DEFAULT_ASSUMPTIONS.dodPercent);
                    setRtePct(DEFAULT_ASSUMPTIONS.roundTripEfficiency);
                    setEolSoHPct(DEFAULT_ASSUMPTIONS.eolSoHPercent);
                    setReserveMarginPct(DEFAULT_ASSUMPTIONS.reserveMarginPercent);
                    setCapexPerKwh(DEFAULT_ASSUMPTIONS.installedCostPerKwh ?? DEFAULT_BATTERY_COST_PER_KWH);
                    setCapexPerKw(DEFAULT_ASSUMPTIONS.installedCostPerKw ?? DEFAULT_PCS_COST_PER_KW);
                  }}
                  className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 underline cursor-pointer shrink-0 ml-4 print:hidden"
                >
                  Reset to Defaults
                </button>
              </div>
            ) : (
              <div className="mb-6 p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2 text-xs text-slate-600 max-w-4xl">
                <Info className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  Active Project Baseline applied ({dodPct}% DoD, {rtePct}% RTE, {eolSoHPct}% EOL SoH, ₹{capexPerKwh.toLocaleString('en-IN')}/kWh Storage, ₹{capexPerKw.toLocaleString('en-IN')}/kW PCS, ₹{Number(DEFAULT_ASSUMPTIONS.fixedEmsCost ?? 1350000).toLocaleString('en-IN')} Fixed EMS, ₹{Number(DEFAULT_ASSUMPTIONS.solarCostPerWp ?? 13.5).toFixed(2)}/Wp Solar).
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Depth of Discharge (DoD %): <span className="text-blue-600">{dodPct}%</span>
                </label>
                <input
                  type="range"
                  min="50"
                  max="100"
                  value={dodPct}
                  onChange={(e) => setDodPct(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer print:hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Round-Trip Efficiency (RTE %): <span className="text-blue-600">{rtePct}%</span>
                </label>
                <input
                  type="range"
                  min="70"
                  max="100"
                  value={rtePct}
                  onChange={(e) => setRtePct(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer print:hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  End-of-Life SoH (%): <span className="text-blue-600">{eolSoHPct}%</span>
                </label>
                <input
                  type="range"
                  min="60"
                  max="100"
                  value={eolSoHPct}
                  onChange={(e) => setEolSoHPct(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer print:hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Engineering Reserve Margin (%): <span className="text-blue-600">{reserveMarginPct}%</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="30"
                  value={reserveMarginPct}
                  onChange={(e) => setReserveMarginPct(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer print:hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Storage CAPEX (₹ / kWh):
                </label>
                <div className="hidden print:block font-bold text-sm text-slate-900 font-mono">
                  ₹{capexPerKwh.toLocaleString("en-IN")} / kWh
                </div>
                <input
                  type="number"
                  value={capexPerKwh}
                  onChange={(e) => setCapexPerKwh(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 print:hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  PCS / Inverter CAPEX (₹ / kW):
                </label>
                <div className="hidden print:block font-bold text-sm text-slate-900 font-mono">
                  ₹{capexPerKw.toLocaleString("en-IN")} / kW
                </div>
                <input
                  type="number"
                  value={capexPerKw}
                  onChange={(e) => setCapexPerKw(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 print:hidden"
                />
              </div>
            </div>

            {/* Recalculated Output Box */}
            <div className="mt-8 p-6 rounded-2xl bg-slate-900 text-white max-w-4xl">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-blue-400">
                    Recalculated Engineering & Financial Summary
                  </h4>
                  {hasSolar && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold uppercase">
                      Hybrid Mode ({solarComp?.proposedSolarKwp || 300} kWp Solar Co-Optimized)
                    </span>
                  )}
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  Provisional Benchmarks
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-6">
                <div>
                  <div className="text-xs text-slate-400">System Rating</div>
                  <div className="text-xl font-extrabold text-white mt-1">
                    {formatKw(baseRecommendedPowerKw)} / {formatKwh(deratedEnergyKwh)}
                  </div>
                  {hasSolar && (
                    <div className="text-[11px] text-emerald-400 mt-0.5 font-semibold">
                      + {solarComp?.proposedSolarKwp || 300} kWp Solar PV
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs text-slate-400">{hasSolar ? "Installed Hybrid CAPEX" : "Installed CAPEX (Ex-GST)"}</div>
                  <div className="text-xl font-extrabold text-emerald-400 mt-1">
                    {formatInrLakhs(hasSolar ? hybridCapex : totalCapexEst)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Inc GST: {formatInrLakhs(hasSolar ? hybridCapexIncGst : totalCapexIncGst)}
                    {hasSolar && (
                      <span className="block text-[10px] text-slate-500">
                        (BESS: ₹{formatInrLakhs(totalCapexEst)} + PV: ₹{formatInrLakhs(solarCapexEst)})
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-400">Net Annual Cashflow</div>
                  <div className="text-xl font-extrabold text-blue-400 mt-1">
                    {formatInrLakhs(hasSolar ? hybridNetCashflow : netAnnualCashflow)}/yr
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {hasSolar ? "Zero BESS O&M • BESS + Direct Solar" : "Zero BESS routine O&M"}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-400">{hasSolar ? "Est. Hybrid Payback" : "Est. Simple Payback (Ex-GST)"}</div>
                  <div className="text-xl font-extrabold text-emerald-400 mt-1">
                    {hasSolar ? hybridPayback : paybackYears} Years
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Inc-GST: {hasSolar ? hybridPaybackIncGst : paybackYearsIncGst} Yrs
                    {hasSolar && (
                      <span className="block text-[10px] text-amber-400 font-medium">
                        ({paybackYears} Yrs BESS Standalone)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>


      {/* Section 8.0: Engineering / Supervisory Decision */}
      <div className={`${activeTab === "decision" ? "block" : "hidden"} ${isSecEnabled("decision") ? "print:block" : "print:hidden"} space-y-6 print:space-y-4 print:mb-8 print:break-before-page`}>
        <div className="hidden print:flex items-center gap-2 border-b-2 border-slate-900 pb-2 mb-4 text-sm font-black text-slate-900 uppercase tracking-wider">
          <CheckCircle2 className="w-4 h-4 text-blue-600" />
          <span>Section 8.0: Supervisory Validation & Engineering Decision</span>
        </div>
        <div className="space-y-6">
          {(surveyData?.status?.toUpperCase() === "APPROVED" || fullRecord?.review?.decision === "APPROVE") && !isAmendingReview ? (
            <div className="bg-white p-6 sm:p-8 rounded-2xl border border-emerald-200 shadow-sm max-w-3xl space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-slate-900">
                      Technical & Supervisory Sign-Off Completed
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                      Official Pass
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    This site survey has received formal engineering validation and supervisory sign-off.
                  </p>
                </div>
              </div>

              {/* Audit Details Grid */}
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-200/80">
                  <span className="text-slate-500 font-medium">Authorized Reviewer:</span>
                  <span className="font-bold text-slate-900">{fullRecord?.review?.engineer_name || "Lith-On Administrator"}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-200/80">
                  <span className="text-slate-500 font-medium">Decision Date:</span>
                  <span className="font-bold text-slate-900">
                    <FormattedDate date={fullRecord?.review?.updated_at || surveyData?.submittedAt} />
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-200/80">
                  <span className="text-slate-500 font-medium">System Sizing Verified:</span>
                  <span className="font-bold text-blue-700 font-mono">
                    {formatKw(baseRecommendedPowerKw)} / {formatKwh(deratedEnergyKwh)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-200/80">
                  <span className="text-slate-500 font-medium">Approved Turnkey CAPEX (Inc 18% GST):</span>
                  <span className="font-bold text-emerald-700 font-mono">{formatInrLakhs(totalCapexIncGst)}</span>
                </div>
                {fullRecord?.review?.comments && (
                  <div className="pt-2">
                    <span className="text-slate-500 font-medium block mb-1">Supervisory Notes:</span>
                    <p className="p-3 bg-white rounded-lg border border-slate-200 text-slate-700 leading-relaxed font-sans">
                      "{fullRecord.review.comments}"
                    </p>
                  </div>
                )}
              </div>

              {isSuperOrAdmin && (
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between print:hidden">
                  <span className="text-xs text-slate-500">
                    Need to modify review assumptions or re-evaluate?
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAmendingReview(true)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    Amend Engineering Review
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm max-w-3xl">
              <h3 className="text-base font-bold text-slate-900 mb-1">Record Engineering Decision</h3>
              <p className="text-xs text-slate-500 mb-6 print:hidden">
                Submit your formal engineering sign-off or return the survey with required clarification notes.
              </p>

              {/* Print-only Engineering Sign-off Ledger */}
              <div className="hidden print:block p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4 text-xs mb-6">
                <div className="flex justify-between border-b border-slate-200 pb-2">
                  <span className="font-semibold text-slate-600">Review Status:</span>
                  <span className="font-bold text-amber-700 font-mono uppercase">{surveyData?.status || "SUBMITTED"} (Pending Supervisory Sign-off)</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-2">
                  <span className="font-semibold text-slate-600">Assigned Lead Electrical Engineer:</span>
                  <span className="font-bold text-slate-800">{surveyData?.assignedEngineerName || fullRecord?.assignment?.assigned_engineer_name || "Lead Electrical Engineer"}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-2">
                  <span className="font-semibold text-slate-600">Recommended System Sizing:</span>
                  <span className="font-bold text-blue-700 font-mono">{formatKw(baseRecommendedPowerKw)} / {formatKwh(deratedEnergyKwh)}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-2">
                  <span className="font-semibold text-slate-600">Turnkey CAPEX Estimate (Inc 18% GST):</span>
                  <span className="font-bold text-emerald-700 font-mono">{formatInrLakhs(totalCapexIncGst)}</span>
                </div>
                <div className="grid grid-cols-2 gap-8 pt-4">
                  <div className="border-t border-slate-300 pt-2 text-slate-600">
                    <span className="font-semibold block">Lead Engineer Signature & Stamp:</span>
                    <span className="text-[11px] text-slate-400 mt-6 block">Date: ________________________</span>
                  </div>
                  <div className="border-t border-slate-300 pt-2 text-slate-600">
                    <span className="font-semibold block">Chief Technical Officer Approval:</span>
                    <span className="text-[11px] text-slate-400 mt-6 block">Date: ________________________</span>
                  </div>
                </div>
              </div>

              {feedbackMsg && (
                <div
                  className={`mb-6 p-4 rounded-xl text-xs font-semibold flex items-center gap-2 print:hidden ${
                    feedbackMsg.type === "success"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-red-50 text-red-800 border border-red-200"
                  }`}
                >
                  {feedbackMsg.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  )}
                  <span>{feedbackMsg.text}</span>
                </div>
              )}

              <div className="space-y-4 mb-6 print:hidden">
                <label className="block text-xs font-bold text-slate-700">Select Decision</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setDecision("APPROVE")}
                    className={`p-4 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      decision === "APPROVE"
                        ? "border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20 text-emerald-950 font-bold"
                        : "border-slate-200 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Approve</div>
                      <div className="text-[10px] text-slate-500 font-normal">Technical Pass</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDecision("RETURN_FOR_CLARIFICATION")}
                    className={`p-4 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      decision === "RETURN_FOR_CLARIFICATION"
                        ? "border-purple-500 bg-purple-50/50 ring-2 ring-purple-500/20 text-purple-950 font-bold"
                        : "border-slate-200 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <AlertTriangle className="w-5 h-5 text-purple-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Clarification</div>
                      <div className="text-[10px] text-slate-500 font-normal">Return to Surveyor</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDecision("REJECT")}
                    className={`p-4 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      decision === "REJECT"
                        ? "border-red-500 bg-red-50/50 ring-2 ring-red-500/20 text-red-950 font-bold"
                        : "border-slate-200 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Reject</div>
                      <div className="text-[10px] text-slate-500 font-normal">Hard Blocker</div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="mb-6 print:hidden">
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Engineering Comments & Clarification Notes
                </label>
                <textarea
                  rows={4}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Add technical comments or specific details requested from surveyor..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 text-slate-900"
                />
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-slate-100 print:hidden">
                <button
                  type="button"
                  onClick={handleSubmitDecision}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-md disabled:opacity-50 transition-all cursor-pointer"
                >
                  {submitting ? (
                    "Recording Decision..."
                  ) : (
                    <>
                      <Send className="w-4 h-4" /> Submit Engineering Decision
                    </>
                  )}
                </button>
                {isAmendingReview && (
                  <button
                    type="button"
                    onClick={() => setIsAmendingReview(false)}
                    className="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Attached Horizontal Excel / Interval Data Sheet for Print */}
      {reportConfig.excelAttachment?.enabled && (
        <div className="hidden print:block print-landscape-section print:break-before-page">
          <ReportExcelAttachment
            readings={targetRecord?.readings || []}
            solar={targetRecord?.solar}
            config={reportConfig.excelAttachment}
            sanctionedLoadKw={targetRecord?.electrical?.sanctionedLoadKw || 120}
            batteryPowerKw={recOption?.powerKw || 125}
          />
        </div>
      )}

      {/* Modals */}
      <ReportCustomizerModal
        isOpen={isCustomizerOpen}
        onClose={() => setIsCustomizerOpen(false)}
        config={reportConfig}
        onSaveConfig={setReportConfig}
        onOpenLivePreview={() => {
          setIsCustomizerOpen(false);
          setIsPreviewOpen(true);
        }}
        onPrintNow={() => {
          setIsCustomizerOpen(false);
          window.print();
        }}
      />

      <LiveReportPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        config={reportConfig}
        institutionName={surveyData?.institutionName || "Site Project"}
        totalPages={previewPagesCount}
        onTriggerPrint={() => {
          window.print();
        }}
      >
        <LiveReportMultiPageDocument {...multiPageProps} />
      </LiveReportPreviewModal>
      </div>
    </>
  );
}
