import type { TodSlab } from "@/lib/types";

export type BillingBasis = "kWh" | "kVAh";
export type VoltageGrade = "LT (415 V)" | "HT (11 kV)" | "HT (33 kV / 66 kV)" | "EHT (> 66 kV)";
export type TargetSector =
  | "university_private"
  | "university_public"
  | "commercial_bulk"
  | "industrial_heavy"
  | "industrial_msme"
  | "ev_charging_baas"
  | "hospital_healthcare"
  | "data_center";

export interface SeasonalTodWindow {
  seasonName: "Summer (Apr-Sep)" | "Winter (Oct-Mar)" | "Standard";
  description: string;
  slabs: TodSlab[];
  offPeakRebatePct?: number; // e.g. -15%
  peakSurchargePct?: number; // e.g. +15%
  netArbitrageSpreadPct?: number; // e.g. 30%
}

export interface TariffPreset {
  id: string; // e.g. "UPPCL_HV1_A_11KV"
  stateId: string; // e.g. "uttar-pradesh"
  stateName: string; // e.g. "Uttar Pradesh"
  discomName: string; // e.g. "UPPCL (PuVVNL / MVVNL / DVVNL / PVVNL / KESCO)"
  categoryCode: string; // e.g. "HV-1 (a)"
  title: string; // e.g. "Commercial & Private Institutions Bulk (11 kV)"
  shortDescription: string;
  targetSector: TargetSector;
  voltageGrade: VoltageGrade;
  billingBasis: BillingBasis;
  
  // Rate Structure
  fixedDemandCharge: number; // e.g. 430
  fixedDemandUnit: "INR/kVA/month" | "INR/kW/month";
  energyCharge: number; // e.g. 8.32
  energyUnit: "INR/kVAh" | "INR/kWh";
  
  // Time-of-Day (ToD)
  todApplicable: boolean;
  defaultSeason: "Summer (Apr-Sep)" | "Winter (Oct-Mar)" | "Standard";
  seasonalWindows: SeasonalTodWindow[];
  defaultTodSlabs: TodSlab[]; // Form-ready TodSlab array for direct injection
  
  // Excess Demand / Penalties
  excessDemandPenaltyRate?: number; // e.g. ₹250 or ₹540 per kVA
  minimumMonthlyCharge?: string;
  
  // Regulatory Provenance
  regulatoryCommission: string; // e.g. "UPERC"
  orderReference: string; // e.g. "Tariff Order FY 2026-27 dated 06.02.2026"
  notes?: string;
}

export interface StateTariffDefinition {
  stateId: string;
  stateName: string;
  regulatoryCommission: string;
  effectiveYear: string;
  officialGazetteReference: string;
  discoms: string[];
  presets: TariffPreset[];
}
