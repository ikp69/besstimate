import type { SurveyRecord } from "./survey-context";
import { checkCriticalLoadVsBillPeak } from "./shared";

export interface StepValidationResult {
  stepSlug: string;
  stepTitle: string;
  stepNumber: number;
  isComplete: boolean;
  missingRequirements: string[];
}

export interface SurveyCompletenessResult {
  isComplete: boolean;
  completionScore: number;
  incompleteSteps: StepValidationResult[];
  summaryMessage: string;
}

/**
 * Helper to get step metadata
 */
function getStepMeta(slug: string): { title: string; number: number } {
  const map: Record<string, { title: string; number: number }> = {
    "site-info": { title: "Site Information", number: 0 },
    "bill-analysis": { title: "Electricity Bill Analysis", number: 1 },
    "electrical": { title: "Electrical Infrastructure", number: 2 },
    "load-inventory": { title: "Load Inventory", number: 3 },
    "meter-readings": { title: "Meter Readings", number: 4 },
    "bills-tariff": { title: "Bills & Tariff Structure", number: 5 },
    "critical-loads": { title: "Critical Loads & Backup", number: 6 },
    "bess-objective": { title: "BESS Objectives", number: 7 },
    "feasibility": { title: "Feasibility & Safety", number: 8 },
    "photos": { title: "Site Photos", number: 9 },
    "summary": { title: "Summary & Submit", number: 10 },
  };
  return map[slug] || { title: "Survey Step", number: 1 };
}

/**
 * Validates a single wizard step.
 * Returns StepValidationResult indicating whether that specific page requirements are met.
 */
export function validateStepCompleteness(
  stepSlug: string,
  record: SurveyRecord | null | undefined
): StepValidationResult {
  const meta = getStepMeta(stepSlug);

  if (!record || !record.survey) {
    return {
      stepSlug,
      stepTitle: meta.title,
      stepNumber: meta.number,
      isComplete: false,
      missingRequirements: ["Survey record is empty or not initialized"],
    };
  }

  const missing: string[] = [];

  switch (stepSlug) {
    case "site-info": {
      // Institution info from collegeProfile
      if (!record.collegeProfile?.institutionName || record.collegeProfile.institutionName.trim().length === 0) {
        missing.push("Institution Name is required");
      }
      if (!record.collegeProfile?.institutionType) {
        missing.push("Institution Type is required");
      }
      if (!record.collegeProfile?.studentStrength || record.collegeProfile.studentStrength <= 0) {
        missing.push("Student Strength must be greater than 0");
      }
      
      // Location info from survey
      if (!record.survey.city?.trim()) {
        missing.push("City is required");
      }
      if (!record.survey.state?.trim()) {
        missing.push("State is required");
      }
      if (!record.survey.pincode?.trim()) {
        missing.push("Pincode is required");
      } else if (!/^\d{6}$/.test(record.survey.pincode)) {
        missing.push("Pincode must be a valid 6-digit number");
      }
      if (!record.survey.campusName?.trim() && !record.survey.address?.trim()) {
        missing.push("Campus / Branch or Postal Address is required");
      }
      
      // Contact info from survey
      if (
        !record.survey.contactName?.trim() &&
        !record.survey.contactPhone?.trim() &&
        !record.survey.contactEmail?.trim() &&
        !record.survey.surveyorPhone?.trim()
      ) {
        missing.push("At least one contact method (Site Contact Person, Phone, or Email) is required");
      }
      break;
    }

    case "site-info": {
      // Institution info from collegeProfile
      if (!record.collegeProfile?.institutionName || record.collegeProfile.institutionName.trim().length === 0) {
        missing.push("Institution Name is required");
      }
      if (!record.collegeProfile?.institutionType) {
        missing.push("Institution Type is required");
      }
      if (!record.collegeProfile?.studentStrength || record.collegeProfile.studentStrength <= 0) {
        missing.push("Student Strength must be greater than 0");
      }
      
      // Location info from survey
      if (!record.survey.city?.trim()) {
        missing.push("City is required");
      }
      if (!record.survey.state?.trim()) {
        missing.push("State is required");
      }
      if (!record.survey.pincode?.trim()) {
        missing.push("Pincode is required");
      } else if (!/^\d{6}$/.test(record.survey.pincode)) {
        missing.push("Pincode must be a valid 6-digit number");
      }
      if (!record.survey.campusName?.trim() && !record.survey.address?.trim()) {
        missing.push("Campus / Branch or Postal Address is required");
      }
      
      // Contact info from survey
      if (
        !record.survey.contactName?.trim() &&
        !record.survey.contactPhone?.trim() &&
        !record.survey.contactEmail?.trim() &&
        !record.survey.surveyorPhone?.trim()
      ) {
        missing.push("At least one contact method (Site Contact Person, Phone, or Email) is required");
      }
      break;
    }

    case "bill-analysis": {
      const hasBills = (record.bills || []).some((b) => (Number(b.kwhConsumed || 0) > 0) || (Number(b.billAmount || 0) > 0));
      const hasQuickBracket = record.billAnalysis && record.billAnalysis.avgDailyKwh > 0;
      if (!hasBills && !hasQuickBracket) {
        missing.push("Enter at least 3 months of electricity bills or select a quick estimate bracket");
      }
      break;
    }

    case "electrical": {
      // Intelligent fallback: if connectionType is missing or unselected, infer from sanctionedLoadKw or contractDemandKva
      let connType = record.electrical?.connectionType?.trim();
      if (!connType || connType.length === 0) {
        const load = Number(record.electrical?.sanctionedLoadKw || 0);
        const demand = Number(record.electrical?.contractDemandKva || 0);
        if (load >= 50 || demand >= 55) {
          connType = "HT";
          if (record.electrical) record.electrical.connectionType = "HT";
        } else if (load > 0 || demand > 0) {
          connType = "LT";
          if (record.electrical) record.electrical.connectionType = "LT";
        }
      }

      if (!connType || connType.length === 0) {
        missing.push("Grid Connection Voltage Type (LT or HT) is required");
      }
      const hasSanctioned = Number(record.electrical?.sanctionedLoadKw || 0) > 0;
      const hasDemand = Number(record.electrical?.contractDemandKva || 0) > 0;
      if (!hasSanctioned && !hasDemand) {
        missing.push("Sanctioned Load (kW) or Contract Demand (kVA) must be greater than 0");
      }
      break;
    }

    case "load-inventory": {
      const validLoads = (record.loads || []).filter((l) => l && Number(l.ratedKw || 0) > 0 && Number(l.quantity || 0) > 0);
      if (validLoads.length === 0) {
        missing.push("At least one equipment load item with Rated kW > 0 and Quantity > 0 is required");
      }
      break;
    }

    case "meter-readings": {
      const validReadings = (record.readings || []).filter((r) => r.kw !== undefined && Number(r.kw) > 0);
      const hasBills = (record.bills || []).some((b) => (Number(b.kwhConsumed || 0) > 0) || (Number(b.billAmount || 0) > 0));
      if (validReadings.length === 0 && !hasBills) {
        missing.push("At least one spot/interval meter reading (kW > 0) or electricity bill record is required");
      }
      break;
    }

    case "bills-tariff": {
      const tariffRate = Number(record.tariff?.energyChargePerKwh || 0);
      if (tariffRate <= 0) {
        missing.push("Grid Electricity Tariff Rate (₹/kWh) must be greater than 0");
      }
      break;
    }

    case "critical-loads": {
      const selectedCritical = (record.criticalLoads || []).filter((c) => c?.selected);
      if (selectedCritical.length === 0) {
        missing.push("Select at least one connected facility load as a Critical Load");
      }
      const backupHours = Number(record.backupReq?.requiredBackupHours || 0);
      if (backupHours <= 0) {
        missing.push("Required Battery Backup Duration (hours) must be greater than 0");
      }

      // Real-life electricity bill peak sanity check
      const selectedKw = selectedCritical.reduce((sum, c) => sum + (c?.kw || 0), 0);
      const totalCritKw = (record.backupReq?.totalCriticalKw && record.backupReq.totalCriticalKw > 0)
        ? record.backupReq.totalCriticalKw
        : selectedKw;

      if (totalCritKw > 0) {
        const peakCheck = checkCriticalLoadVsBillPeak(totalCritKw, record);
        if (peakCheck.isExceeded) {
          missing.push(
            `Critical backup load (${peakCheck.criticalKw} kW) cannot exceed the facility peak demand (${peakCheck.peakDemandKw} kW from ${peakCheck.billPeakInfo.sourceLabel})`
          );
        }
      }
      break;
    }

    case "bess-objective": {
      if (!record.objectives || record.objectives.length === 0) {
        missing.push("Select at least one BESS deployment objective (e.g. Peak Shaving, Backup, ToD Arbitrage)");
      }
      break;
    }

    case "feasibility": {
      const areaL = Number(record.feasibility?.areaLengthM || 0);
      const areaW = Number(record.feasibility?.areaWidthM || 0);
      if (areaL <= 0 || areaW <= 0) {
        missing.push("Physical Land Dimensions (Length & Width in meters) for BESS yard must be greater than 0");
      }
      break;
    }

    case "photos": {
      // Photos are optional — no longer blocks survey completion
      break;
    }

    case "summary":
    default:
      return {
        stepSlug,
        stepTitle: meta.title,
        stepNumber: meta.number,
        isComplete: true,
        missingRequirements: [],
      };
  }

  return {
    stepSlug,
    stepTitle: meta.title,
    stepNumber: meta.number,
    isComplete: missing.length === 0,
    missingRequirements: missing,
  };
}

/**
 * Validates whether all mandatory sections of a survey are complete before submission.
 * Enforces technical validation across all 9 data entry wizard steps.
 */
export function validateSurveyCompleteness(record: SurveyRecord | null | undefined): SurveyCompletenessResult {
  if (!record || !record.survey) {
    return {
      isComplete: false,
      completionScore: 0,
      incompleteSteps: [
        {
          stepSlug: "site-info",
          stepTitle: "Site Information",
          stepNumber: 1,
          isComplete: false,
          missingRequirements: ["Survey record is empty or not initialized"],
        },
      ],
      summaryMessage: "Survey data has not been initialized.",
    };
  }

  const mandatorySlugs = [
    "site-info",
    "bill-analysis",
    "electrical",
    "load-inventory",
    "meter-readings",
    "bills-tariff",
    "critical-loads",
    "bess-objective",
    "feasibility",
    // "photos" — removed: photos are optional, not mandatory for completion
  ];

  const steps: StepValidationResult[] = mandatorySlugs.map((slug) =>
    validateStepCompleteness(slug, record)
  );

  const incompleteSteps = steps.filter((s) => !s.isComplete);
  const completedCount = steps.length - incompleteSteps.length;
  const completionScore = Math.round((completedCount / steps.length) * 100);
  const isComplete = incompleteSteps.length === 0;

  let summaryMessage = "All required survey sections are complete and verified.";
  if (!isComplete) {
    summaryMessage = `${incompleteSteps.length} of ${steps.length} required sections have missing parameters.`;
  }

  return {
    isComplete,
    completionScore,
    incompleteSteps,
    summaryMessage,
  };
}
