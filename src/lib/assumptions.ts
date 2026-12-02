// ============================================================
// Default Assumptions — all configurable by engineer
// ============================================================

export interface Assumptions {
  // Battery parameters
  dodPercent: number;
  roundTripEfficiency: number;
  dischargeEfficiencyPercent?: number | null; // AC discharge path efficiency. If null/undefined, derived as sqrt(RTE)
  chargeEfficiencyPercent?: number | null; // AC-to-DC charge path efficiency. If null/undefined, derived as RTE / η_discharge
  eolSoHPercent: number; // End-of-life State of Health remaining capacity (provisional default: 80% / 0.80)
  reserveMarginPercent: number; // Engineering safety margin (distinct from EOL degradation)
  ageingReserveMargin?: number; // Legacy alias/deprecated
  growthMargin: number;
  dailyCycles: number;
  auxiliaryStandbyKw?: number | null; // Standby DC auxiliary load during outage (default 0.328 kW as specified in V5.3 Section 2.C)
  maxCRate?: number; // Maximum continuous battery C-rate (default: 0.5C for 2h utility/C&I LFP storage)
  capacityAllocationPolicy?: 'shared_sequential' | 'dedicated_concurrent'; // 'shared_sequential' (default) reuses capacity sequentially; 'dedicated_concurrent' stacks backup reserve + cycling
  sizingStrategy?: 'peak_load_multiplier' | 'contract_demand' | 'critical_load'; // Mode 1: peak_load_multiplier (+25% on peak, P*T, +20% steps); Mode 2: contract_demand
  peakSizingMarginPercent?: number; // Sizing headroom margin on peak load (default 25%)
  stepUpMarginPercent?: number; // Step-up margin between Minimum -> Recommended -> Extended (default 20%)
  stableLoadKw?: number; // Optional facility stable base load override (kW)
  peakLoadKw?: number; // Optional facility peak load override (kW)
  contractDemandSizingStrategy?: 'enabled' | 'disabled'; // Benchmark sizing against Contract Demand (Min: CD; Rec: CD+2h+20%; Ext: CD+4h+20%)
  minPcsKw?: number | null; // Optional minimum PCS inverter power rating floor (kW)
  
  // Product template constraints (125kW/261kWh base unit)
  baseTemplateKw?: number; // Base template power rating (125 kW standard)
  baseTemplateKwh?: number; // Base template energy capacity (261 kWh standard)
  allowSubTemplateSize?: boolean; // Whether to allow systems smaller than base template (default: false)

  // Solar
  solarYieldHours: number;
  exportFraction: number;
  solarSelfConsumptionFraction?: number; // Fraction of solar generation directly consumed by facility running loads (e.g. 0.65-0.70)
  solarSystemDerating: number;

  // Feasibility thresholds
  minBessAreaSqm: number;
  maxCableRunM: number;
  warnCableRunM: number;
  defaultCableRunM?: number;

  // Load estimation
  peakDurationHours: number;
  specificFuelConsumption: number; // litres/kWh
  annualOperatingDays: number; // Operating days per year for ToD arbitrage
  dgDieselCostPerLitre?: number; // Standard baseline diesel cost (₹/L) e.g. 96

  // Economics (Lith-On commercial benchmarks — provisional pending signed proposal)
  installedCostPerKwh: number | null;
  installedCostPerKw: number | null;
  fixedEmsCost?: number | null; // Fixed one-time EMS setup cost (₹13,50,000 pre-GST)
  solarCostPerWp?: number | null; // Solar PV benchmark rate per Wp (₹13.50/Wp pre-GST)
  gstRatePercent: number; // e.g. 18 for legacy blended GST
  batteryGstRatePercent?: number; // e.g. 18 for 18% GST on Battery Pack
  pcsGstRatePercent?: number; // e.g. 5 for 5% GST on Inverter/PCS
  omPercent: number | null;
  degradationPercent: number | null;
  corporateTaxRatePercent?: number | null; // e.g. 25.17% corporate tax rate
  wdvDepreciationPercent?: number | null; // e.g. 40.0% WDV accelerated depreciation
  tariffEscalationPercent?: number | null; // e.g. 3.5% retail tariff escalation
  discountRatePercent?: number | null; // e.g. 10.0% discount rate
  analysisPeriodYears: number | null;
  greenPaybackThreshold: number | null;
  amberPaybackThreshold: number | null;

  // Data quality
  minReadingsWarning: number;
  minIntervalDays: number;
  minBillMonths: number;
}

export const DEFAULT_DIESEL_COST_PER_LITRE = 96;

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  dodPercent: 90,
  roundTripEfficiency: 92,
  dischargeEfficiencyPercent: null, // Null defaults to sqrt(RTE) as documented provisional symmetric approximation
  chargeEfficiencyPercent: null, // Null defaults to RTE / η_discharge (asymmetric; ensures η_ch × η_dis = RTE)
  eolSoHPercent: 80, // Provisional 80% EOL warranty baseline
  reserveMarginPercent: 10, // 10% engineering safety reserve buffer for Recommended package (0% for Minimum)
  ageingReserveMargin: 0,
  growthMargin: 20,
  dailyCycles: 1.0,
  auxiliaryStandbyKw: 0.328, // 0.328 kW DC auxiliary standby load during blackout (HVAC, BMS, controls)
  maxCRate: 0.5, // 0.5C max continuous discharge rate standard for Lith-On 2-hour LFP packs
  capacityAllocationPolicy: 'shared_sequential',
  sizingStrategy: 'contract_demand', // Standard benchmark & contract demand baseline (Default)
  peakSizingMarginPercent: 25,
  stepUpMarginPercent: 20,
  contractDemandSizingStrategy: 'enabled',
  minPcsKw: null,
  
  // Product template constraints: 125kW/261kWh base unit (absolute minimum for all projects)
  baseTemplateKw: 125, // Base template power rating (125 kW standard - minimum package size)
  baseTemplateKwh: 261, // Base template energy capacity (261 kWh standard - minimum package size)
  allowSubTemplateSize: false, // Do not allow systems smaller than base template

  solarYieldHours: 4.5,
  exportFraction: 0.3,
  solarSystemDerating: 0.75, // 70-75% standard commercial solar system efficiency (PR derating)

  minBessAreaSqm: 6,
  maxCableRunM: 100,
  warnCableRunM: 50,
  defaultCableRunM: 25,

  peakDurationHours: 2,
  specificFuelConsumption: 0.25,
  annualOperatingDays: 300,
  dgDieselCostPerLitre: DEFAULT_DIESEL_COST_PER_LITRE,

  // Lith-On Commercial Pricing (Based on 125kW/261kWh template @ ₹38.50 lakhs Ex-GST)
  installedCostPerKwh: 8851, // ₹8,851/kWh without GST (updated from real product pricing)
  installedCostPerKw: 12320, // ₹12,320/kW bi-directional PCS hardware & integration (updated from real product pricing)
  fixedEmsCost: 1350000, // ₹13,50,000 pre-GST fixed cost for whole setup
  solarCostPerWp: 13.50, // ₹13.50/Wp pre-GST (630Wp @ ₹8,505)
  gstRatePercent: 18,
  batteryGstRatePercent: 18, // 18% GST on Battery Pack
  pcsGstRatePercent: 5, // 5% GST on Inverter / PCS
  omPercent: 0, // 0% annual O&M of installed CAPEX (BESS has zero routine O&M)
  degradationPercent: 2.5,
  corporateTaxRatePercent: 25.17, // 25.17% corporate tax rate in India
  wdvDepreciationPercent: 40.0, // 40.0% WDV accelerated depreciation
  tariffEscalationPercent: 3.5, // 3.5% retail tariff escalation per year
  discountRatePercent: 10.0, // 10% discount rate
  analysisPeriodYears: 10,
  greenPaybackThreshold: 5.0,
  amberPaybackThreshold: 8.0,

  minReadingsWarning: 10,
  minIntervalDays: 7,
  minBillMonths: 6,
};

export const ASSUMPTION_LABELS: Record<keyof Assumptions, { label: string; unit: string; description: string }> = {
  dodPercent: { label: 'Depth of Discharge', unit: '%', description: 'Maximum battery depth of discharge' },
  roundTripEfficiency: { label: 'Round-Trip Efficiency', unit: '%', description: 'AC-AC round-trip efficiency' },
  dischargeEfficiencyPercent: { label: 'Discharge Path Efficiency', unit: '%', description: 'Single-trip discharge efficiency (defaults to sqrt(RTE) if unconfigured)' },
  chargeEfficiencyPercent: { label: 'Charge Path Efficiency', unit: '%', description: 'Single-trip AC-to-DC charging efficiency (defaults to RTE / η_discharge if unconfigured)' },
  eolSoHPercent: { label: 'End-of-Life State of Health (SoH)', unit: '%', description: 'Warranted residual battery capacity at end of warranty period (typically 70-80%)' },
  reserveMarginPercent: { label: 'Recommended Reserve Margin', unit: '%', description: 'Additional 10% engineering buffer capacity for Recommended option (0% applied to Minimum option)' },
  ageingReserveMargin: { label: 'Legacy Ageing Reserve Margin', unit: '%', description: 'Legacy capacity degradation buffer' },
  growthMargin: { label: 'Growth Margin', unit: '%', description: 'Extra capacity for future load growth (Extended option)' },
  dailyCycles: { label: 'Daily Cycles', unit: 'cycles/day', description: 'Maximum battery cycles per day' },
  auxiliaryStandbyKw: { label: 'DC Auxiliary Standby Load', unit: 'kW', description: 'Internal BESS standby auxiliary power (HVAC/BMS/controls) during grid outage' },
  maxCRate: { label: 'Max Continuous C-Rate', unit: 'C', description: 'Maximum continuous discharge rate (0.5C means rated capacity discharges in 2 hours)' },
  capacityAllocationPolicy: { label: 'Capacity Allocation Policy', unit: '', description: 'shared_sequential (sequential EMS dispatch) vs dedicated_concurrent (dedicated backup reserve stacked with cycling capacity)' },
  sizingStrategy: { label: 'BESS Sizing Strategy', unit: '', description: 'Mode 1: peak_load_multiplier (+25% peak margin, P*T backup duration, +20% step-up); contract_demand: CD baseline; critical_load: dedicated critical loads' },
  peakSizingMarginPercent: { label: 'Peak Load Sizing Margin', unit: '%', description: 'Headroom margin applied to peak load for Minimum recommendation (default 25%)' },
  stepUpMarginPercent: { label: 'Package Step-Up Margin', unit: '%', description: 'Percentage increment from Minimum to Recommended and Recommended to Extended (default 20%)' },
  stableLoadKw: { label: 'Stable Base Load Override', unit: 'kW', description: 'Manual override for facility stable continuous base load (defaults to site survey profile)' },
  peakLoadKw: { label: 'Peak Load Override', unit: 'kW', description: 'Manual override for facility maximum peak load (defaults to site survey profile)' },
  contractDemandSizingStrategy: { label: 'Contract Demand Sizing Baseline', unit: '', description: 'When enabled, benchmarks minimum power to Contract Demand kW, recommended to CD + 2h + 20%, and extended to CD + 4h + 20%' },
  minPcsKw: { label: 'Minimum PCS Rating Floor', unit: 'kW', description: 'Enforced lower bound for PCS inverter power rating (e.g. 2x sanctioned load for microgrid/motor inrush)' },

  solarYieldHours: { label: 'Solar Yield', unit: 'hrs/day', description: 'Equivalent sun hours for solar generation' },
  exportFraction: { label: 'Solar Export Fraction', unit: '', description: 'Fraction of solar generation exported to grid' },
  solarSelfConsumptionFraction: { label: 'Solar Self-Consumption Fraction', unit: '', description: 'Fraction of solar generation directly consumed by facility running loads (default 0.65-0.70)' },
  solarSystemDerating: { label: 'Solar System Performance Ratio', unit: '', description: 'DC-to-AC derating factor including inverter efficiency, cabling, and temperature losses' },

  minBessAreaSqm: { label: 'Min BESS Area', unit: 'm²', description: 'Minimum area required for BESS installation' },
  defaultCableRunM: { label: 'Default Cable Run', unit: 'm', description: 'Assumed baseline cable run if distance is unmeasured' },
  maxCableRunM: { label: 'Max Cable Run', unit: 'm', description: 'Maximum feasible cable distance (hard gate)' },
  warnCableRunM: { label: 'Cable Run Warning', unit: 'm', description: 'Cable distance warning threshold (soft gate)' },

  peakDurationHours: { label: 'Peak Duration', unit: 'hrs', description: 'Default peak demand duration if no interval data' },
  specificFuelConsumption: { label: 'DG Specific Fuel Consumption', unit: 'L/kWh', description: 'Diesel consumption per kWh generated' },
  annualOperatingDays: { label: 'Annual Operating Days', unit: 'days/yr', description: 'Operating days per year for Time-of-Day arbitrage (e.g. 300 for academic, 365 for 24/7 continuous operations)' },
  dgDieselCostPerLitre: { label: 'DG Diesel Price', unit: '₹/L', description: 'Baseline cost of diesel fuel per litre for generator displacement calculations' },

  installedCostPerKwh: { label: 'Storage Installed Cost / kWh', unit: '₹/kWh', description: 'Provisional BESS pack & storage cost per kWh (Ex-GST)' },
  installedCostPerKw: { label: 'PCS Installed Cost / kW', unit: '₹/kW', description: 'Provisional bi-directional PCS & inverter cost per kW' },
  fixedEmsCost: { label: 'Fixed EMS Cost', unit: '₹', description: 'One-time Energy Management System setup cost (Ex-GST)' },
  solarCostPerWp: { label: 'Solar Cost / Wp', unit: '₹/Wp', description: 'Solar PV panel cost benchmark (Ex-GST)' },
  gstRatePercent: { label: 'GST Tax Rate', unit: '%', description: 'Statutory GST applicable to turnkey EPC works' },
  batteryGstRatePercent: { label: 'Battery Pack GST Rate', unit: '%', description: 'Statutory GST applicable to LiFePO4 battery modules & racks (18%)' },
  pcsGstRatePercent: { label: 'PCS Inverter GST Rate', unit: '%', description: 'Statutory GST applicable to bi-directional power conversion system (5%)' },
  omPercent: { label: 'O&M Cost', unit: '% of CAPEX/yr', description: 'Annual O&M as % of installed cost' },
  degradationPercent: { label: 'Degradation', unit: '%/yr', description: 'Annual capacity degradation' },
  corporateTaxRatePercent: { label: 'Corporate Tax Rate', unit: '%', description: 'Statutory Indian corporate income tax rate for depreciation tax shield calculation' },
  wdvDepreciationPercent: { label: 'WDV Depreciation Rate', unit: '%', description: 'Written Down Value (WDV) accelerated depreciation rate for BESS assets in India (40%)' },
  tariffEscalationPercent: { label: 'Tariff Escalation Rate', unit: '%/yr', description: 'Compound annual growth rate of retail utility electricity tariffs' },
  discountRatePercent: { label: 'Discount Rate (WACC)', unit: '%', description: 'Weighted average cost of capital / hurdle rate for 10-year NPV calculation' },
  analysisPeriodYears: { label: 'Analysis Period', unit: 'years', description: 'Period for economic analysis' },
  greenPaybackThreshold: { label: 'Green Payback Threshold', unit: 'years', description: 'Max payback for Green verdict' },
  amberPaybackThreshold: { label: 'Amber Payback Threshold', unit: 'years', description: 'Max payback for Amber verdict' },

  minReadingsWarning: { label: 'Min Readings for Warning', unit: '', description: 'Minimum meter readings before suppressing warning' },
  minIntervalDays: { label: 'Min Interval Data Days', unit: 'days', description: 'Minimum days of interval data for High confidence' },
  minBillMonths: { label: 'Min Bill Months', unit: 'months', description: 'Minimum bill entries for High confidence' },

  // BESS Product Template Fields
  baseTemplateKw: { label: 'Base Template Power', unit: 'kW', description: 'Minimum BESS template power rating (125kW)' },
  baseTemplateKwh: { label: 'Base Template Energy', unit: 'kWh', description: 'Minimum BESS template energy capacity (261kWh)' },
  allowSubTemplateSize: { label: 'Allow Sub-Template Sizing', unit: '', description: 'enabled or disabled - allow sizing below minimum template' },
};
