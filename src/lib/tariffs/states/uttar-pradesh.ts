import type { StateTariffDefinition, TariffPreset } from "../types";

export const UTTAR_PRADESH_TARIFFS: StateTariffDefinition = {
  stateId: "uttar-pradesh",
  stateName: "Uttar Pradesh",
  regulatoryCommission: "UPERC (Uttar Pradesh Electricity Regulatory Commission)",
  effectiveYear: "FY 2026-27",
  officialGazetteReference: "UPERC Tariff Order dated 06.02.2026 / UPPCL Notice (PuVVNL, MVVNL, DVVNL, PVVNL, KESCO)",
  discoms: [
    "Madhyanchal Vidyut Vitran Nigam Ltd (MVVNL)",
    "Pashchimanchal Vidyut Vitran Nigam Ltd (PVVNL)",
    "Purvanchal Vidyut Vitran Nigam Ltd (PuVVNL)",
    "Dakshinanchal Vidyut Vitran Nigam Ltd (DVVNL)",
    "Kanpur Electricity Supply Company Ltd (KESCO)",
  ],
  presets: [
    // -------------------------------------------------------------------------
    // 1. HV-1 (a): Private Universities, Colleges & Commercial Bulk (11 kV)
    // -------------------------------------------------------------------------
    {
      id: "UPPCL_HV1_A_11KV",
      stateId: "uttar-pradesh",
      stateName: "Uttar Pradesh",
      discomName: "UPPCL (PVVNL / MVVNL / PuVVNL / DVVNL / KESCO)",
      categoryCode: "HV-1 (a)",
      title: "Commercial & Private Institutions Bulk (11 kV)",
      shortDescription: "Private Universities, Technical Campuses, Medical Colleges, Commercial IT Parks (≥ 75 kW @ 11 kV)",
      targetSector: "university_private",
      voltageGrade: "HT (11 kV)",
      billingBasis: "kVAh",
      fixedDemandCharge: 430,
      fixedDemandUnit: "INR/kVA/month",
      energyCharge: 8.32,
      energyUnit: "INR/kVAh",
      todApplicable: true,
      defaultSeason: "Winter (Oct-Mar)",
      seasonalWindows: [
        {
          seasonName: "Winter (Oct-Mar)",
          description: "Evening Peak Surcharge 17:00–23:00 (+15%), Night Off-Peak Rebate 23:00–05:00 (-15%)",
          offPeakRebatePct: -15,
          peakSurchargePct: 15,
          netArbitrageSpreadPct: 30,
          slabs: [
            { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 7.07 },
            { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 8.32 },
            { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 9.57 },
          ],
        },
        {
          seasonName: "Summer (Apr-Sep)",
          description: "Morning Off-Peak 05:00–10:00 (-15%), Night Peak 19:00–03:00 (+15%)",
          offPeakRebatePct: -15,
          peakSurchargePct: 15,
          netArbitrageSpreadPct: 30,
          slabs: [
            { name: "Morning Off-Peak (Rebate -15%)", startHour: 5, endHour: 10, ratePerKwh: 7.07 },
            { name: "Solar Day Normal (Base Rate)", startHour: 10, endHour: 19, ratePerKwh: 8.32 },
            { name: "Night Peak (Surcharge +15%)", startHour: 19, endHour: 3, ratePerKwh: 9.57 },
            { name: "Early Morning Normal", startHour: 3, endHour: 5, ratePerKwh: 8.32 },
          ],
        },
      ],
      defaultTodSlabs: [
        { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 7.07 },
        { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 8.32 },
        { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 9.57 },
      ],
      excessDemandPenaltyRate: 250,
      regulatoryCommission: "UPERC",
      orderReference: "UPERC Rate Schedule FY 2026-27 (Page 5)",
      notes: "kVAh billing implies reactive power penalties if PF < 1.0. BESS 4-quadrant inverters eliminate PF penalties while capturing ₹2.50/kVAh ToD arbitrage.",
    },

    // -------------------------------------------------------------------------
    // 2. HV-1 (a): Private Universities & Commercial Bulk (> 11 kV / 33 kV)
    // -------------------------------------------------------------------------
    {
      id: "UPPCL_HV1_A_33KV",
      stateId: "uttar-pradesh",
      stateName: "Uttar Pradesh",
      discomName: "UPPCL (PVVNL / MVVNL / PuVVNL / DVVNL / KESCO)",
      categoryCode: "HV-1 (a)",
      title: "Commercial & Private Institutions Bulk (> 11 kV / 33 kV)",
      shortDescription: "Large Multi-acre University Campuses & Large Tech Hubs receiving supply at 33 kV or above",
      targetSector: "university_private",
      voltageGrade: "HT (33 kV / 66 kV)",
      billingBasis: "kVAh",
      fixedDemandCharge: 400,
      fixedDemandUnit: "INR/kVA/month",
      energyCharge: 8.12,
      energyUnit: "INR/kVAh",
      todApplicable: true,
      defaultSeason: "Winter (Oct-Mar)",
      seasonalWindows: [
        {
          seasonName: "Winter (Oct-Mar)",
          description: "Evening Peak Surcharge 17:00–23:00 (+15%), Night Off-Peak Rebate 23:00–05:00 (-15%)",
          offPeakRebatePct: -15,
          peakSurchargePct: 15,
          netArbitrageSpreadPct: 30,
          slabs: [
            { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 6.90 },
            { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 8.12 },
            { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 9.34 },
          ],
        },
      ],
      defaultTodSlabs: [
        { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 6.90 },
        { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 8.12 },
        { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 9.34 },
      ],
      excessDemandPenaltyRate: 250,
      regulatoryCommission: "UPERC",
      orderReference: "UPERC Rate Schedule FY 2026-27 (Page 5)",
    },

    // -------------------------------------------------------------------------
    // 3. HV-1 (b): Public Institutions & Government Universities Bulk (11 kV)
    // -------------------------------------------------------------------------
    {
      id: "UPPCL_HV1_B_11KV",
      stateId: "uttar-pradesh",
      stateName: "Uttar Pradesh",
      discomName: "UPPCL (PVVNL / MVVNL / PuVVNL / DVVNL / KESCO)",
      categoryCode: "HV-1 (b)",
      title: "Public Institutions Bulk (11 kV)",
      shortDescription: "Government Universities (IIT, NIT, AIIMS, State Universities, Govt Hospitals) ≥ 75 kW @ 11 kV",
      targetSector: "university_public",
      voltageGrade: "HT (11 kV)",
      billingBasis: "kVAh",
      fixedDemandCharge: 380,
      fixedDemandUnit: "INR/kVA/month",
      energyCharge: 7.70,
      energyUnit: "INR/kVAh",
      todApplicable: true,
      defaultSeason: "Winter (Oct-Mar)",
      seasonalWindows: [
        {
          seasonName: "Winter (Oct-Mar)",
          description: "Evening Peak Surcharge 17:00–23:00 (+15%), Night Off-Peak Rebate 23:00–05:00 (-15%)",
          offPeakRebatePct: -15,
          peakSurchargePct: 15,
          netArbitrageSpreadPct: 30,
          slabs: [
            { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 6.55 },
            { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 7.70 },
            { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 8.86 },
          ],
        },
      ],
      defaultTodSlabs: [
        { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 6.55 },
        { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 7.70 },
        { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 8.86 },
      ],
      excessDemandPenaltyRate: 250,
      regulatoryCommission: "UPERC",
      orderReference: "UPERC Rate Schedule FY 2026-27 (Page 5)",
    },

    // -------------------------------------------------------------------------
    // 4. LMV-4 (B): Private Institutions (LT Metered)
    // -------------------------------------------------------------------------
    {
      id: "UPPCL_LMV4_B",
      stateId: "uttar-pradesh",
      stateName: "Uttar Pradesh",
      discomName: "UPPCL (PVVNL / MVVNL / PuVVNL / DVVNL / KESCO)",
      categoryCode: "LMV-4 (B)",
      title: "Private Educational Institutions (LT)",
      shortDescription: "Private Schools, Degree Colleges, Coaching Institutes, Hostels on Low-Tension (LT) supply",
      targetSector: "university_private",
      voltageGrade: "LT (415 V)",
      billingBasis: "kWh",
      fixedDemandCharge: 350,
      fixedDemandUnit: "INR/kW/month",
      energyCharge: 9.00,
      energyUnit: "INR/kWh",
      todApplicable: false,
      defaultSeason: "Standard",
      seasonalWindows: [],
      defaultTodSlabs: [],
      regulatoryCommission: "UPERC",
      orderReference: "UPERC Rate Schedule FY 2026-27 (Page 2)",
      notes: "High flat energy rate of ₹9.00/kWh makes solar-plus-storage energy self-consumption and DG replacement highly lucrative.",
    },

    // -------------------------------------------------------------------------
    // 5. LMV-4 (A): Public Institutions (LT Metered)
    // -------------------------------------------------------------------------
    {
      id: "UPPCL_LMV4_A",
      stateId: "uttar-pradesh",
      stateName: "Uttar Pradesh",
      discomName: "UPPCL (PVVNL / MVVNL / PuVVNL / DVVNL / KESCO)",
      categoryCode: "LMV-4 (A)",
      title: "Public Educational & Healthcare Institutions (LT)",
      shortDescription: "Government Schools, District Hospitals, Community Centers, Municipal Facilities on LT supply",
      targetSector: "university_public",
      voltageGrade: "LT (415 V)",
      billingBasis: "kWh",
      fixedDemandCharge: 300,
      fixedDemandUnit: "INR/kW/month",
      energyCharge: 8.25,
      energyUnit: "INR/kWh",
      todApplicable: false,
      defaultSeason: "Standard",
      seasonalWindows: [],
      defaultTodSlabs: [],
      regulatoryCommission: "UPERC",
      orderReference: "UPERC Rate Schedule FY 2026-27 (Page 2)",
    },

    // -------------------------------------------------------------------------
    // 6. HV-2: Large and Heavy Power (Industrial HT 11 kV)
    // -------------------------------------------------------------------------
    {
      id: "UPPCL_HV2_11KV",
      stateId: "uttar-pradesh",
      stateName: "Uttar Pradesh",
      discomName: "UPPCL (PVVNL / MVVNL / PuVVNL / DVVNL / KESCO)",
      categoryCode: "HV-2",
      title: "Large & Heavy Industrial Power (11 kV)",
      shortDescription: "Manufacturing Plants, Heavy Fabrication, Cement, Cold Storage, Industrial Parks",
      targetSector: "industrial_heavy",
      voltageGrade: "HT (11 kV)",
      billingBasis: "kVAh",
      fixedDemandCharge: 300,
      fixedDemandUnit: "INR/kVA/month",
      energyCharge: 7.10,
      energyUnit: "INR/kVAh",
      todApplicable: true,
      defaultSeason: "Winter (Oct-Mar)",
      seasonalWindows: [
        {
          seasonName: "Winter (Oct-Mar)",
          description: "Evening Peak Surcharge 17:00–23:00 (+15%), Night Off-Peak Rebate 23:00–05:00 (-15%)",
          offPeakRebatePct: -15,
          peakSurchargePct: 15,
          netArbitrageSpreadPct: 30,
          slabs: [
            { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 6.04 },
            { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 7.10 },
            { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 8.17 },
          ],
        },
        {
          seasonName: "Summer (Apr-Sep)",
          description: "Morning Off-Peak 05:00–10:00 (-15%), Night Peak 19:00–03:00 (+15%)",
          offPeakRebatePct: -15,
          peakSurchargePct: 15,
          netArbitrageSpreadPct: 30,
          slabs: [
            { name: "Morning Off-Peak (Rebate -15%)", startHour: 5, endHour: 10, ratePerKwh: 6.04 },
            { name: "Day Normal (Base Rate)", startHour: 10, endHour: 19, ratePerKwh: 7.10 },
            { name: "Night Peak (Surcharge +15%)", startHour: 19, endHour: 3, ratePerKwh: 8.17 },
            { name: "Early Morning Normal", startHour: 3, endHour: 5, ratePerKwh: 7.10 },
          ],
        },
      ],
      defaultTodSlabs: [
        { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 6.04 },
        { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 7.10 },
        { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 8.17 },
      ],
      excessDemandPenaltyRate: 250,
      regulatoryCommission: "UPERC",
      orderReference: "UPERC Rate Schedule FY 2026-27 (Page 5)",
    },

    // -------------------------------------------------------------------------
    // 7. LMV-6: Small and Medium Power (Industrial LT)
    // -------------------------------------------------------------------------
    {
      id: "UPPCL_LMV6_LT",
      stateId: "uttar-pradesh",
      stateName: "Uttar Pradesh",
      discomName: "UPPCL (PVVNL / MVVNL / PuVVNL / DVVNL / KESCO)",
      categoryCode: "LMV-6",
      title: "Small & Medium Power / MSME (LT)",
      shortDescription: "Workshops, Fabrication Units, Flour Mills, MSME Manufacturing on LT 415 V",
      targetSector: "industrial_msme",
      voltageGrade: "LT (415 V)",
      billingBasis: "kWh",
      fixedDemandCharge: 290,
      fixedDemandUnit: "INR/kW/month",
      energyCharge: 7.30,
      energyUnit: "INR/kWh",
      todApplicable: true,
      defaultSeason: "Winter (Oct-Mar)",
      seasonalWindows: [
        {
          seasonName: "Winter (Oct-Mar)",
          description: "Evening Peak Surcharge 17:00–23:00 (+15%), Night Off-Peak Rebate 23:00–05:00 (-15%)",
          offPeakRebatePct: -15,
          peakSurchargePct: 15,
          netArbitrageSpreadPct: 30,
          slabs: [
            { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 6.21 },
            { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 7.30 },
            { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 8.40 },
          ],
        },
      ],
      defaultTodSlabs: [
        { name: "Night Off-Peak (Rebate -15%)", startHour: 23, endHour: 5, ratePerKwh: 6.21 },
        { name: "Day Normal (Base Rate)", startHour: 5, endHour: 17, ratePerKwh: 7.30 },
        { name: "Evening Peak (Surcharge +15%)", startHour: 17, endHour: 23, ratePerKwh: 8.40 },
      ],
      regulatoryCommission: "UPERC",
      orderReference: "UPERC Rate Schedule FY 2026-27 (Page 3)",
    },

    // -------------------------------------------------------------------------
    // 8. LMV-11 (3): Public EV Charging & Battery as a Service (BaaS) HT
    // -------------------------------------------------------------------------
    {
      id: "UPPCL_LMV11_BAAS_HT",
      stateId: "uttar-pradesh",
      stateName: "Uttar Pradesh",
      discomName: "UPPCL (PVVNL / MVVNL / PuVVNL / DVVNL / KESCO)",
      categoryCode: "LMV-11 (3)",
      title: "Public EV Charging & Battery as a Service (BaaS) HT",
      shortDescription: "Campus EV Bus/Car Charging Hubs & Battery Swapping Stations (NIL Demand Charges + 20% Solar Hours Discount)",
      targetSector: "ev_charging_baas",
      voltageGrade: "HT (11 kV)",
      billingBasis: "kWh",
      fixedDemandCharge: 0, // Demand Charge is NIL!
      fixedDemandUnit: "INR/kVA/month",
      energyCharge: 7.30,
      energyUnit: "INR/kWh",
      todApplicable: true,
      defaultSeason: "Standard",
      seasonalWindows: [
        {
          seasonName: "Standard",
          description: "Solar Hours 09:00–16:00 (-20% discount on energy charge = ₹5.84/kWh)",
          offPeakRebatePct: -20,
          peakSurchargePct: 0,
          netArbitrageSpreadPct: 20,
          slabs: [
            { name: "Morning Normal", startHour: 0, endHour: 9, ratePerKwh: 7.30 },
            { name: "Solar Super-Off-Peak (-20% Discount)", startHour: 9, endHour: 16, ratePerKwh: 5.84 },
            { name: "Evening/Night Normal", startHour: 16, endHour: 24, ratePerKwh: 7.30 },
          ],
        },
      ],
      defaultTodSlabs: [
        { name: "Morning Normal", startHour: 0, endHour: 9, ratePerKwh: 7.30 },
        { name: "Solar Super-Off-Peak (-20% Discount)", startHour: 9, endHour: 16, ratePerKwh: 5.84 },
        { name: "Evening/Night Normal", startHour: 16, endHour: 24, ratePerKwh: 7.30 },
      ],
      regulatoryCommission: "UPERC",
      orderReference: "UPERC Rate Schedule FY 2026-27 (Page 5)",
      notes: "Demand charge is completely waived (NIL). 20% daytime discount allows BESS to charge at ₹5.84/kWh for campus EV fleets.",
    },
  ],
};
