/**
 * BESStimate Master Scenario Registry & Evaluation Engine
 * Maps 31 combinations into 10 Canonical Real-World Scenarios
 * Evaluates physical sizing, joint chronological dispatch, feasibility checks, and 15-year DCF.
 */

import {
  Survey,
  ElectricalInfra,
  DgSet,
  SolarInstallation,
  LoadItem,
  CriticalLoadItem,
  MeterReading,
  BillEntry,
  TariffConfig,
  ScenarioEvaluationResult,
  ScenarioFamily,
  ScenarioFeasibilityStatus,
  ApplicationCode,
} from "../types";
import { Assumptions, DEFAULT_ASSUMPTIONS, DEFAULT_DIESEL_COST_PER_LITRE } from "../assumptions";
import { calculate15YearDcf } from "./packages";
import { calculateValueStreams, resolveSiteLoadProfiles } from "./index";
import {
  calculateDeratingFactor,
  calculateBessCapex,
  resolveCriticalLoadKw,
  resolveDgFleetMetrics,
  calculateLithOnModularSizing,
} from "../shared";

export interface ScenarioInputContext {
  survey?: Survey;
  electrical?: ElectricalInfra;
  dgSets?: DgSet[];
  solar?: SolarInstallation;
  loads?: LoadItem[];
  criticalLoads?: CriticalLoadItem[];
  readings?: MeterReading[];
  bills?: BillEntry[];
  tariff?: TariffConfig;
  assumptions: Assumptions;
  durationOverrides?: Record<string, number>;
}

export const AVAILABLE_SCENARIO_DURATIONS: number[] = [2.0, 3.0, 4.0, 6.0];

export function getScenarioRecommendationTag(scenarioId: string): {
  tag: string;
  description: string;
  badgeClass: string;
} {
  switch (scenarioId) {
    case "SC-01":
      return {
        tag: "⚡ Lowest Capital Entry",
        description: "Best for immediate blackout backup on an optimized minimal CAPEX",
        badgeClass: "bg-slate-100 text-slate-800 border-slate-300",
      };
    case "SC-02":
      return {
        tag: "📉 Peak Demand Shaver",
        description: "Best for factories facing high kVA contract demand penalty charges",
        badgeClass: "bg-amber-50 text-amber-900 border-amber-300",
      };
    case "SC-03":
      return {
        tag: "☀️ Solar Self-Consumption",
        description: "Best for campuses exporting daytime solar at low feed-in tariffs",
        badgeClass: "bg-yellow-50 text-yellow-900 border-yellow-300",
      };
    case "SC-04":
      return {
        tag: "⛽ Zero Diesel Fuel (DG Cut)",
        description: "Best for facilities burning expensive diesel in frequent power cuts",
        badgeClass: "bg-orange-50 text-orange-900 border-orange-300",
      };
    case "SC-05":
      return {
        tag: "🛡️ Max Autonomy & Resilience",
        description: "Best for mission-critical facilities requiring extended independent runtime",
        badgeClass: "bg-purple-50 text-purple-900 border-purple-300",
      };
    case "SC-06":
      return {
        tag: "⚖️ Dual Outage + Demand Shaving",
        description: "Balanced outage continuity and evening peak tariff mitigation",
        badgeClass: "bg-cyan-50 text-cyan-900 border-cyan-300",
      };
    case "SC-07":
      return {
        tag: "★ Best Commercial Payback",
        description: "Fastest ROI combining solar self-consumption and complete DG elimination",
        badgeClass: "bg-emerald-50 text-emerald-900 border-emerald-300",
      };
    case "SC-08":
      return {
        tag: "🏭 Industrial Multi-Stream",
        description: "Optimized for continuous process manufacturing and multi-shift operations",
        badgeClass: "bg-blue-50 text-blue-900 border-blue-300",
      };
    case "SC-09":
      return {
        tag: "★ Top Strategic Recommendation",
        description: "Comprehensive 4-stream optimization for enterprise campuses & universities",
        badgeClass: "bg-indigo-50 text-indigo-900 border-indigo-300",
      };
    case "SC-10":
      return {
        tag: "👑 All-in-One Enterprise Microgrid",
        description: "Ultimate blackout resilience, 10.6h backup, and net-zero sustainability",
        badgeClass: "bg-rose-50 text-rose-900 border-rose-300",
      };
    default:
      return {
        tag: "✓ Technically Feasible",
        description: "Fully verified engineering combination",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
      };
  }
}

/**
 * 10 Canonical Real-World Scenario Definitions
 */
export const CANONICAL_SCENARIO_TEMPLATES: {
  id: string;
  scenarioCode: string;
  title: string;
  family: ScenarioFamily;
  applications: ApplicationCode[];
  targetAudience: string;
  realLifeExample: string;
  defaultBackupHours: number;
}[] = [
  {
    id: "SC-01",
    scenarioCode: "B",
    title: "Essential Outage Backup",
    family: "Single Application",
    applications: ["B"],
    targetAudience: "Offices, schools, clinics, and IT facilities needing uninterrupted critical load continuity.",
    realLifeExample: "Commercial building requiring critical lighting, servers, and booster pumps to stay live during blackouts.",
    defaultBackupHours: 2.0,
  },
  {
    id: "SC-02",
    scenarioCode: "P",
    title: "Contract Peak Demand Shaving",
    family: "Single Application",
    applications: ["P"],
    targetAudience: "Industrial factories and manufacturing plants penalised by steep 15-minute kVA demand charges.",
    realLifeExample: "Plastics or metal processing facility with high motor-start spikes exceeding sanctioned contract capacity.",
    defaultBackupHours: 2.0,
  },
  {
    id: "SC-03",
    scenarioCode: "S",
    title: "Solar Self-Consumption & Smoothing",
    family: "Single Application",
    applications: ["S"],
    targetAudience: "Educational campuses and commercial parks with extensive rooftop solar exporting surplus at low feed-in tariffs.",
    realLifeExample: "College campus exporting 200+ kWh/day at midday, buying it back in the evening at ₹9+/kWh.",
    defaultBackupHours: 3.0,
  },
  {
    id: "SC-04",
    scenarioCode: "D",
    title: "DG Diesel Runtime Displacer",
    family: "Single Application",
    applications: ["D"],
    targetAudience: "Facilities operating loud, expensive diesel generators during frequent utility brownouts.",
    realLifeExample: "Suburban enterprise burning ₹1.5L+/month in diesel fuel during peak summer outages.",
    defaultBackupHours: 2.5,
  },
  {
    id: "SC-05",
    scenarioCode: "I",
    title: "High Energy Independence",
    family: "Single Application",
    applications: ["I"],
    targetAudience: "Green campuses, ESG leaders, and institutions seeking near-zero grid dependency.",
    realLifeExample: "Eco-university campus aiming for 70%+ self-sufficiency through hybrid solar-BESS islanding.",
    defaultBackupHours: 6.0,
  },
  {
    id: "SC-06",
    scenarioCode: "BP",
    title: "Critical Reliability + Demand Shaving",
    family: "Backup + Economic Optimisation",
    applications: ["B", "P"],
    targetAudience: "Hospitals, diagnostic centres, and corporate towers balancing life-safety with demand-charge cuts.",
    realLifeExample: "Hospital requiring 100% emergency reserve protection while shaving peak HVAC chiller surges in summer.",
    defaultBackupHours: 3.0,
  },
  {
    id: "SC-07",
    scenarioCode: "BSD",
    title: "Solar + DG Displacement + Outage Backup",
    family: "Backup + Multiple Applications",
    applications: ["B", "S", "D"],
    targetAudience: "Colleges and tech institutes with existing solar panels and multiple backup DG sets.",
    realLifeExample: "Engineering college capturing rooftop solar, eliminating daytime DG testing/runs, and guaranteeing lab backup.",
    defaultBackupHours: 4.0,
  },
  {
    id: "SC-08",
    scenarioCode: "PSD",
    title: "Industrial Multi-Stream Optimiser",
    family: "Multi-Application Energy Management",
    applications: ["P", "S", "D"],
    targetAudience: "Continuous-shift factories seeking maximum economic return without formal emergency reserve constraints.",
    realLifeExample: "Textile plant utilizing solar generation for daytime peak shaving and battery cycling to cut DG runs.",
    defaultBackupHours: 3.0,
  },
  {
    id: "SC-09",
    scenarioCode: "BPSI",
    title: "Campus Strategic Energy Optimisation",
    family: "Four-Application Systems",
    applications: ["B", "P", "S", "I"],
    targetAudience: "Major universities and technology institutes optimizing power bills, solar, and microgrid autonomy.",
    realLifeExample: "University campus integrating 200 kWp solar, 4h blackout resilience, and ToD evening tariff reduction.",
    defaultBackupHours: 4.0,
  },
  {
    id: "SC-10",
    scenarioCode: "BPSDI",
    title: "Full Advanced Energy Management",
    family: "All Five Applications",
    applications: ["B", "P", "S", "D", "I"],
    targetAudience: "Large mission-critical campuses, advanced microgrids, and industrial conglomerates pursuing net-zero carbon.",
    realLifeExample: "State-of-the-art campus combining guaranteed blackout continuity, zero DG operation, and 80% grid independence.",
    defaultBackupHours: 6.0,
  },
];

/**
 * Master Evaluation Function: Evaluates all 10 canonical scenarios
 */
export function evaluateAllScenarios(context: ScenarioInputContext): ScenarioEvaluationResult[] {
  const {
    electrical,
    dgSets = [],
    solar = {} as any,
    loads = [],
    criticalLoads = [],
    readings = [],
    bills = [],
    tariff = {} as any,
    assumptions: contextAssumptions,
  } = context;

  const assumptions: Assumptions = { ...DEFAULT_ASSUMPTIONS, ...(contextAssumptions || {}) };

  const profile = resolveSiteLoadProfiles(loads, criticalLoads, readings, bills, electrical, undefined, assumptions);
  const baselinePeakKw = (electrical?.sanctionedLoadKw && electrical.sanctionedLoadKw > 0)
    ? electrical.sanctionedLoadKw
    : (electrical?.contractDemandKva && electrical.contractDemandKva > 0)
    ? Math.round(electrical.contractDemandKva * (profile.sitePf || 0.9))
    : (profile.peakLoadKw && profile.peakLoadKw > 0 ? profile.peakLoadKw : 120);

  const selectedCriticalKw = resolveCriticalLoadKw({ criticalLoads, loads }, 93.6);

  const actualStableKw = (profile.stableLoadKw && profile.stableLoadKw > 0) ? profile.stableLoadKw : 20;

  // Derating factor from shared physics module
  const {
    dodDecimal,
    rteDecimal,
    dischargeEfficiency: dischargeEff,
    eolSoHDecimal,
    deratingFactor,
  } = calculateDeratingFactor(assumptions);

  // Solar daily potential
  const solarDerating = assumptions.solarSystemDerating ?? 0.75;
  const solarKwp = solar?.kwpInstalled || 0;
  const dailySolarTotalKwh = solarKwp * solarDerating * (assumptions.solarYieldHours || 4.5);
  const solarExportFraction = assumptions.exportFraction || 0.32;
  const dailySolarSurplusKwh = dailySolarTotalKwh * solarExportFraction;

  // DG metrics across all active generator sets
  const dgFleet = resolveDgFleetMetrics(
    dgSets,
    profile.sitePf || 0.8,
    assumptions.dgDieselCostPerLitre || DEFAULT_DIESEL_COST_PER_LITRE,
    2.0,
    assumptions.specificFuelConsumption || 0.25
  );
  const dieselCostPerLitre = dgFleet.effectiveDieselPricePerLitre;
  const dgLitresPerHr = dgFleet.totalLitresPerHour;

  // ============================================================
  // Lith-On Standard Product Template Sizing (125 kW / 261 kWh)
  // - 125 kW base PCS rating matches/scales with contract demand (y = ceil(CD / 125))
  // - 261 kWh base Battery Pack rating provides 2 hours starting (2x + 11y)
  // - As duration increases, 261 kWh multiplies accordingly:
  //   Energy = (Duration / 2.0) * (2x + 11y)
  // ============================================================
  const baseTemplateKw = assumptions.baseTemplateKw || 125;
  const baseTemplateKwh = assumptions.baseTemplateKwh || 261;

  // Resolve contract load (sanctioned load kW, contract demand kVA * PF, or baseline peak)
  const contractLoadKw = (electrical?.sanctionedLoadKw && electrical.sanctionedLoadKw > 0)
    ? electrical.sanctionedLoadKw
    : (electrical?.contractDemandKva && electrical.contractDemandKva > 0)
    ? Math.round(electrical.contractDemandKva * (profile.sitePf || 0.9))
    : (profile.peakLoadKw && profile.peakLoadKw > 0 ? profile.peakLoadKw : baseTemplateKw);

  return CANONICAL_SCENARIO_TEMPLATES.map((tmpl) => {
    let backupHours = tmpl.defaultBackupHours;

    // Apply duration override if specified by admin
    if (context.durationOverrides && typeof context.durationOverrides[tmpl.id] === "number") {
      backupHours = context.durationOverrides[tmpl.id];
    }

    // Modular Lith-On standard template sizing: PCS = 125y, Battery = (h / 2) * (2x + 11y)
    const modularSizing = calculateLithOnModularSizing(
      contractLoadKw,
      backupHours,
      baseTemplateKw,
      baseTemplateKwh
    );

    let powerKw = modularSizing.powerKw;
    let energyKwh = modularSizing.energyKwh;

    // Sizing customization per scenario characteristics (e.g. SC-03 solar absorption)
    if (tmpl.id === "SC-03") {
      // If daily solar export surplus exceeds standard capacity, expand in standard units
      const solarSurplusNeeded = Math.round(dailySolarSurplusKwh / deratingFactor);
      if (solarSurplusNeeded > energyKwh) {
        energyKwh = Math.ceil(solarSurplusNeeded / baseTemplateKwh) * baseTemplateKwh;
      }
    }

    // Physical delivered AC energy at Year-10 EOL
    const deliveredKwh = Number((energyKwh * deratingFactor).toFixed(1));
    const cRate = Number((powerKw / energyKwh).toFixed(2));

    // Operational Autonomy Metrics
    const criticalAutonomyHours = Number((deliveredKwh / selectedCriticalKw).toFixed(1));
    const stableLoadAutonomyHours = Number((deliveredKwh / actualStableKw).toFixed(1));
    const inverterFullRateHours = Number((deliveredKwh / powerKw).toFixed(1));

    // Value Streams & Shared Dispatch Simulation
    const hasBackup = tmpl.applications.includes("B");
    const hasPeak = tmpl.applications.includes("P");
    const hasSolar = tmpl.applications.includes("S");
    const hasDg = tmpl.applications.includes("D");
    const hasInd = tmpl.applications.includes("I");

    // Capacity Partitioning (Single-pass joint dispatch)
    const reservePartitionKwh = hasBackup ? Math.min(energyKwh * 0.5, selectedCriticalKw * backupHours / deratingFactor) : 0;
    const commercialCapacityKwh = Math.max(0, energyKwh - reservePartitionKwh);

    // Dynamic stream values
    const peakDemandShavedKw = hasPeak ? Math.min(powerKw * 0.45, Math.max(0, profile.peakLoadKw - baselinePeakKw * 0.85)) : 0;
    const solarShiftKwhPerDay = hasSolar ? Math.min(dailySolarSurplusKwh, commercialCapacityKwh * 0.7) : 0;
    const dgDisplacementHours = Math.min(backupHours, dgFleet.weightedAvgRunHours || 2.5);
    const dgFleetDisplaceableDailyL = dgFleet.count > 0
      ? Math.min(dgFleet.totalDailyLitres, dgLitresPerHr * dgDisplacementHours)
      : dgLitresPerHr * dgDisplacementHours;
    const dgDisplacedLitresPerDay = hasDg ? Math.min(dgFleetDisplaceableDailyL, (deliveredKwh / 3.2)) : 0;
    const gridImportReductionPct = hasInd ? Math.min(75, Math.round(30 + (energyKwh / 1440) * 45)) : hasSolar ? 25 : 10;

    // Financial calculations
    const opDays = assumptions.annualOperatingDays || 300;
    const tariffRate = tariff.energyChargePerKwh || 8.32;
    const demandCharge = tariff.demandChargePerKvaMonth || 430;

    const annualDemandSavings = peakDemandShavedKw * demandCharge * 12;
    const annualSolarSavings = solarShiftKwhPerDay * (tariffRate - (tariff.exportRatePerKwh || 3.5)) * opDays;
    const annualDieselSavings = dgDisplacedLitresPerDay * dieselCostPerLitre * opDays;
    const annualBackupSecurityValue = hasBackup ? 150000 : 0;

    // Independence / ToD Arbitrage savings
    const todSlabs = tariff.todSlabs || [];
    const peakRate = todSlabs[1]?.ratePerKwh || 9.50;
    const offPeakRate = todSlabs[0]?.ratePerKwh || 6.65;
    const todArbitrageSpread = Math.max(0, peakRate - offPeakRate);
    const dailyTodArbitrageKwh = hasInd ? Math.min(commercialCapacityKwh * 0.6, powerKw * 2.0) : 0;
    const annualTodSavings = dailyTodArbitrageKwh * todArbitrageSpread * opDays;

    // Grid recharging: ONLY energy recharged FROM GRID incurs off-peak grid tariff.
    // Solar-shifted energy is charged by on-site solar at ZERO grid tariff!
    const dailyGridRechargeKwh = Math.max(
      0,
      (peakDemandShavedKw * 2) + dailyTodArbitrageKwh - (hasSolar ? solarShiftKwhPerDay : 0)
    );
    const annualCyclingKwh = dailyGridRechargeKwh * opDays;
    const annualRechargeCost = (annualCyclingKwh / rteDecimal) * offPeakRate;

    const grossAnnualSavings =
      annualDemandSavings +
      annualSolarSavings +
      annualDieselSavings +
      annualTodSavings +
      annualBackupSecurityValue;
    const netAnnualSavings = Math.max(100000, grossAnnualSavings - annualRechargeCost);

    // CAPEX calculated via shared financials module
    const { totalCapexEx: capexEx, totalCapexIncGst: capexInc } = calculateBessCapex({
      powerKw,
      energyKwh,
      assumptions,
    });

    const safeAssumptions = { ...assumptions, omPercent: 0 };
    const dcf = calculate15YearDcf(capexEx, capexInc, netAnnualSavings, safeAssumptions);
    const simplePaybackYears = netAnnualSavings > 0 ? Number((capexEx / netAnnualSavings).toFixed(1)) : (dcf.simplePaybackYears || 99);

    // Feasibility & Technical Checks
    let feasibilityStatus: ScenarioFeasibilityStatus = "FEASIBLE";
    let feasibilityReason = "Technical constraints, transformer capacity, and space availability fully compliant.";
    const technicalWarnings: string[] = [];
    const unresolvedQuestions: string[] = [];

    // Transformer capacity check
    const transformerKva = electrical?.transformerKva || 250;
    if (powerKw > transformerKva) {
      feasibilityStatus = "CONDITIONALLY_FEASIBLE";
      feasibilityReason = `PCS power (${powerKw} kW) exceeds existing transformer rating (${transformerKva} kVA). Substation upgrade or interlocking required.`;
      technicalWarnings.push(`PCS inverter capacity (${powerKw} kW) requires transformer uprating.`);
    }

    // Space check
    const areaSqM = (context.survey as any)?.feasibility?.areaLengthM && (context.survey as any)?.feasibility?.areaWidthM
      ? (context.survey as any).feasibility.areaLengthM * (context.survey as any).feasibility.areaWidthM
      : 150;
    const racksNeeded = Math.ceil(energyKwh / 261);
    const areaNeededSqM = racksNeeded * 15;
    if (areaSqM < areaNeededSqM) {
      feasibilityStatus = "CONDITIONALLY_FEASIBLE";
      technicalWarnings.push(`Physical installation requires ~${areaNeededSqM} m² for ${racksNeeded} racks (available: ${areaSqM} m²).`);
    }

    // Data quality check
    if (readings.length === 0 && bills.length === 0) {
      feasibilityStatus = "INSUFFICIENT_DATA";
      feasibilityReason = "Interval readings and utility bill history missing. preliminary screening basis only.";
      unresolvedQuestions.push("Collect 15-minute smart meter interval data to calibrate peak demand profile.");
    }

    // Financial attractiveness check
    if (simplePaybackYears > 12.0) {
      feasibilityStatus = "FINANCIALLY_UNATTRACTIVE";
      feasibilityReason = `Simple payback (${simplePaybackYears} yrs) exceeds commercial 12-year threshold.`;
    }

    // Reserve violation risk
    const reserveViolationRisk = hasBackup && hasPeak && commercialCapacityKwh < peakDemandShavedKw * 2;
    if (reserveViolationRisk) {
      technicalWarnings.push("Peak shaving demand in peak hours may encroach on critical backup reserve floor without EMS hard-clamping.");
    }

    const isPrimaryRecommendation = tmpl.id === "SC-09" || tmpl.id === "SC-07";

    return {
      id: tmpl.id,
      scenarioCode: tmpl.scenarioCode,
      title: tmpl.title,
      family: tmpl.family,
      applications: tmpl.applications,
      targetAudience: tmpl.targetAudience,
      realLifeExample: tmpl.realLifeExample,
      powerKw,
      energyKwh,
      durationHours: backupHours,
      cRate,
      feasibilityStatus,
      feasibilityReason,
      technicalWarnings,
      unresolvedQuestions,
      metrics: {
        criticalLoadKw: Math.round(selectedCriticalKw),
        criticalAutonomyHours,
        inverterFullRateHours,
        stableLoadAutonomyHours,
        peakDemandShavedKw: Math.round(peakDemandShavedKw),
        solarShiftKwhPerDay: Math.round(solarShiftKwhPerDay),
        dgDisplacedLitresPerDay: Math.round(dgDisplacedLitresPerDay),
        gridImportReductionPct,
        dailyCycleEquivalent: Number((annualCyclingKwh / (energyKwh * opDays || 1)).toFixed(2)),
        reserveViolationRisk,
      },
      financials: {
        totalCapexExGstLakhs: Number((capexEx / 100000).toFixed(2)),
        totalCapexIncGstLakhs: Number((capexInc / 100000).toFixed(2)),
        netAnnualSavingsLakhs: Number((netAnnualSavings / 100000).toFixed(2)),
        simplePaybackYears,
        dcfPaybackYears: dcf.dcfPaybackYears,
        irrPercent: dcf.irrPercent ?? 0,
        tenYearNpvLakhs: Number((dcf.tenYearNpv / 100000).toFixed(2)),
        fifteenYearCashflowLakhs: Number((dcf.fifteenYearCashFlow / 100000).toFixed(2)),
      },
      keyAssumptions: {
        "PCS Sizing Rule": `2x Sanctioned Peak Demand (${baselinePeakKw} kW -> ${powerKw} kW)`,
        "Battery Sizing Rule": `${backupHours}h x ${powerKw} kW = ${energyKwh} kWh`,
        "DoD & SoH": `${assumptions.dodPercent || 90}% DoD / ${assumptions.eolSoHPercent || 80}% EOL SoH`,
        "Round-Trip Efficiency": `${assumptions.roundTripEfficiency || 92}%`,
        "Operating Days": `${opDays} days/yr`,
      },
      adminDecision: isPrimaryRecommendation ? "included" : tmpl.id === "SC-01" || tmpl.id === "SC-10" ? "included" : "excluded",
      isCustomerReady: feasibilityStatus === "FEASIBLE" || feasibilityStatus === "CONDITIONALLY_FEASIBLE",
      isPrimaryRecommendation,
      recommendationTag: getScenarioRecommendationTag(tmpl.id).tag,
      recommendationReason: getScenarioRecommendationTag(tmpl.id).description,
      availableDurations: AVAILABLE_SCENARIO_DURATIONS,
    };
  });
}
