import type { StateTariffDefinition } from "../types";

export const DELHI_TARIFFS: StateTariffDefinition = {
  stateId: "delhi",
  stateName: "Delhi (NCT)",
  regulatoryCommission: "DERC (Delhi Electricity Regulatory Commission)",
  effectiveYear: "FY 2025-26 / 2026",
  officialGazetteReference: "DERC Tariff Order for BRPL, BYPL, TPDDL",
  discoms: [
    "BSES Rajdhani Power Ltd (BRPL)",
    "BSES Yamuna Power Ltd (BYPL)",
    "Tata Power Delhi Distribution Ltd (TPDDL)",
    "New Delhi Municipal Council (NDMC)",
  ],
  presets: [
    {
      id: "DERC_COMM_HT_11KV",
      stateId: "delhi",
      stateName: "Delhi (NCT)",
      discomName: "BSES (BRPL / BYPL / TPDDL)",
      categoryCode: "Non-Domestic HT",
      title: "Commercial & Private Institutions (11 kV)",
      shortDescription: "Universities, Hospitals, Commercial Complexes, Metro Hubs in Delhi NCR",
      targetSector: "university_private",
      voltageGrade: "HT (11 kV)",
      billingBasis: "kVAh",
      fixedDemandCharge: 250,
      fixedDemandUnit: "INR/kVA/month",
      energyCharge: 8.50,
      energyUnit: "INR/kVAh",
      todApplicable: true,
      defaultSeason: "Summer (Apr-Sep)",
      seasonalWindows: [
        {
          seasonName: "Summer (Apr-Sep)",
          description: "Peak Hours 14:00–17:00 & 22:00–01:00 (+20%), Off-Peak Hours 04:00–10:00 (-20%)",
          slabs: [
            { name: "Morning Off-Peak (-20%)", startHour: 4, endHour: 10, ratePerKwh: 6.80 },
            { name: "Day Normal", startHour: 10, endHour: 14, ratePerKwh: 8.50 },
            { name: "Afternoon Peak (+20%)", startHour: 14, endHour: 17, ratePerKwh: 10.20 },
            { name: "Evening Normal", startHour: 17, endHour: 22, ratePerKwh: 8.50 },
            { name: "Night Peak (+20%)", startHour: 22, endHour: 1, ratePerKwh: 10.20 },
            { name: "Late Night Normal", startHour: 1, endHour: 4, ratePerKwh: 8.50 },
          ],
        },
      ],
      defaultTodSlabs: [
        { name: "Morning Off-Peak (-20%)", startHour: 4, endHour: 10, ratePerKwh: 6.80 },
        { name: "Day Normal", startHour: 10, endHour: 14, ratePerKwh: 8.50 },
        { name: "Afternoon Peak (+20%)", startHour: 14, endHour: 17, ratePerKwh: 10.20 },
        { name: "Evening Peak (+20%)", startHour: 22, endHour: 1, ratePerKwh: 10.20 },
      ],
      regulatoryCommission: "DERC",
      orderReference: "DERC Non-Domestic HT Order",
    },
  ],
};
