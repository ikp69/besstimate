// ============================================================
// BESStimate Shared Customer Financing Engine (5-Year Model)
// Authoritative calculation module for project capex, down payments,
// loan principal, monthly EMI, and the two critical financial tests:
//   Test A — Monthly Affordability (During 60-month loan term)
//   Test B — Five-Year Investment Recovery (Cumulative Net Cash)
//
// Engineering Safeguard:
// The customer report must NEVER force positive savings. If a proposed
// configuration cannot reduce outflows, the shortfall is transparently flagged.
// ============================================================

export const DEFAULT_FINANCING_INTEREST_RATE = 0.1528; // 15.28% nominal annual rate (for loan comparison)
export const DEFAULT_FINANCING_TERM_MONTHS = 60; // 5-year financing (60 monthly payments / 20 quarters)
export const DEFAULT_FINANCING_DOWN_PAYMENT_PCT = 10; // 10% upfront security deposit
export const DEFAULT_FINANCING_BESS_BENCHMARK = 14751; // ₹14,751/kWh (Standard 125kW/261kWh template @ ₹38.50L blended ex-GST baseline)
export const DEFAULT_FINANCING_SOLAR_BENCHMARK_PER_W = 13.5; // ₹13.50/W (= ₹13,500/kWp, Solar 630Wp @ ₹8,505)
export const DEFAULT_FINANCING_DIESEL_PRICE = 96; // ₹96/litre
export const DEFAULT_FINANCING_OM_PERCENT = 0.0; // 0% - BESS has zero routine O&M cost

import { DEFAULT_BATTERY_COST_PER_KWH, DEFAULT_PCS_COST_PER_KW, DEFAULT_FIXED_EMS_COST } from "./bess-financials";
export { DEFAULT_BATTERY_COST_PER_KWH, DEFAULT_PCS_COST_PER_KW, DEFAULT_FIXED_EMS_COST };
import { resolveDgFleetMetrics } from "./survey-resolvers";
import { calculateLease } from "./lease-calc";

// ============================================================
// Authoritative 5-Year Lease Model Constants
// Sourced from: Loan vs lease_5Y Worst Case(AutoRecovered).xlsx
// Sheets: 'Cashflows' and '5 Years'
// ============================================================
export const DEFAULT_CORPORATE_TAX_RATE = 0.2516; // 25.16%
export const DEFAULT_LEASE_RENTAL_RATE_PER_THOUSAND = 62; // 62 per 1000 of B4 (Standard Best Case preset; 67 Worst Case)
export const DEFAULT_LEASE_QUARTERS = 20; // 20 quarters = 60 months
export const DEFAULT_LEASE_SECURITY_DEPOSIT_PCT = 10; // 10%
export const DEFAULT_LEASE_BUYOUT_PCT = 10; // 10%
export const DEFAULT_BESS_GST_RATE = 0.18; // 18% GST for BESS (both PCS and Battery Pack)
export const BASE_TEMPLATE_KW = 125;
export const BASE_TEMPLATE_KWH = 261;
export const BASE_TEMPLATE_COST_EX_GST = 3850000; // ₹38,50,000 per standard 125 kW / 261 kWh modular package

export interface LeaseFinancingBreakdown {
  invoiceValueB4: number; // Complete Setup Price B4 (Cashflows!B4)
  baseCostB2: number; // B4 / 1.18 (Cashflows!B2)
  gstB3: number; // B4 - B2 (Cashflows!B3)
  rentalRateB7: number; // PTPQ * B4 / 1000 (Cashflows!B7, preset 62 Best / 67 Worst)
  rentalRebateB8: number; // B3 / 20 (Cashflows!B8)
  quarterlyLeaseRentJ4: number; // B7 - B8 (Net Quarterly Lease Rent, Cashflows!J4 / 5 Years!N16)
  taxShelterO16: number; // J4 * corporateTaxRate (5 Years!O16)
  quarterlyAfterTaxQ16: number; // J4 - O16 (Net outflow per quarter after tax rebate, 5 Years!Q16)
  monthlyLeaseEmi: number; // Q16 / 3 (After Tax Rebation monthly equivalent)
  securityDeposit: number; // 10% of B4 (Cashflows!B6)
  indicativeBuyoutValue: number; // 10% of B4 (Cashflows!B9)
}

export interface CustomerFinancingParams {
  // Sizing inputs (from BESStimate engineering engine)
  bessKwh: number;
  solarKwp: number;
  bessPowerKw?: number; // Optional PCS power in kW (for decoupled BESS storage + PCS pricing)

  // Baseline monthly expenditure
  currentMonthlyElectricityBill: number;
  currentMonthlyDieselSpend: number;

  // Post-installation monthly operating costs (0 by default: BESS has no O&M or residual burdens)
  residualMonthlyElectricityBill?: number;
  residualMonthlyDieselSpend?: number;
  monthlyOmCostOverride?: number | null;

  // Financing terms & pricing overrides
  annualInterestRate?: number; // e.g. 0.1528 (retained for comparison/loan mode)
  corporateTaxRate?: number; // e.g. 0.2516 (25.16% corporate tax rate in 5-Year model)
  loanTermMonths?: number; // e.g. 60
  downPaymentPercent?: number; // e.g. 10 (%)
  bessCostPerKwhOverride?: number | null;
  pcsCostPerKwOverride?: number | null;
  solarCostPerWOverride?: number | null;
  setupPriceB4Override?: number | null; // Direct complete setup price override (Cell B4)
  financingMode?: "lease" | "bank_loan"; // Defaults to "lease" per 5Y model
  otherProjectCosts?: number; // e.g. BOS / civil works not covered in benchmarks

  // Escalation rates (annual % / decimal)
  baselineEscalationPercent?: number; // e.g. 0%
  postInstallEscalationPercent?: number; // e.g. 0%
}

export interface MonthlyCashFlowPoint {
  month: number;
  baselineElectricity: number;
  baselineDiesel: number;
  baselineTotal: number;
  loanEmi: number;
  residualElectricity: number;
  residualDiesel: number;
  om: number;
  postInstallTotal: number;
  monthlySaving: number;
  cumulativeSavingAfterDownPayment: number;
}

export interface MonthlyAffordabilityResult {
  currentOutflow: number;
  newOutflow: number;
  monthlyNetSaving: number;
  isAffordable: boolean;
  shortfallAmount: number;
  verdict: "Lower monthly outflow during loan" | "Break-even monthly outflow" | "Higher monthly outflow during loan";
}

export interface FiveYearRecoveryResult {
  baselineFiveYearSpend: number;
  postInstallFiveYearOutflow: number;
  downPayment: number;
  netFiveYearCashSaving: number;
  isRecovered: boolean;
  recoveryGap: number;
  verdict: "Positive vs baseline over 5 years" | "Break-even over 5 years" | "Higher total outflow over 5 years";
}

export interface CustomerFinancingResult {
  // Sizing Context
  modularUnits: number;
  bessKwh: number;
  bessPowerKw: number;
  solarKwp: number;

  // Ex-GST and Inc-GST Breakdown for BESS
  bessCostExGst: number;
  bessGstAmount: number;
  bessCostIncGst: number;
  bessCost: number; // Inc-18% GST (alias for bessCostIncGst)

  // Ex-GST and Inc-GST Breakdown for Solar
  solarCostExGst: number;
  solarGstAmount: number;
  solarCostIncGst: number;
  solarCost: number; // Inc-12% GST (alias for solarCostIncGst)

  otherProjectCosts: number;

  // Project Totals
  totalProjectCostExGst: number;
  totalGstAmount: number;
  totalProjectCostIncGst: number;
  totalProjectCost: number;
  totalProjectCostLakhs: number;
  totalProjectCostExGstLakhs: number;

  // Authoritative Lease Breakdown (from Loan vs lease_5Y Worst Case workbook)
  leaseBreakdown: LeaseFinancingBreakdown;
  invoiceValueB4: number;
  baseCostB2: number;
  gstB3: number;
  rentalRateB7: number;
  rentalRebateB8: number;
  quarterlyLeaseRentJ4: number;
  taxShelterO16: number;
  quarterlyAfterTaxQ16: number;

  // Financing Breakdown
  downPayment: number;
  downPaymentLakhs: number;
  loanPrincipal: number;
  loanPrincipalLakhs: number;
  monthlyEmi: number;
  monthlyEmiLakhs: number;
  totalEmiPayments: number;
  totalEmiPaymentsLakhs: number;
  totalLoanInterest: number;
  totalLoanInterestLakhs: number;

  // Test A & Test B
  testA: MonthlyAffordabilityResult;
  testB: FiveYearRecoveryResult;

  // Cash Flow Schedule (Months 0..60)
  schedule: MonthlyCashFlowPoint[];

  // Safeguards & Interpretations
  hasSafeguardAlert: boolean;
  safeguardMessage: string;
  customerNarrative: string;
}

/**
 * Authoritative 5-Year Lease EMI calculation from workbook:
 * Loan vs lease_5Y Worst Case(AutoRecovered).xlsx
 *
 * In B4(Cashflows): Complete setup price (Gross Invoice Value Inc-GST)
 *   B2: Base Cost = B4 / (1 + gstRate)
 *   B3: GST = B4 - B2
 *   B5: Quarters = 20
 *   B6: Security Deposit = 10%
 *   B7: Rental Rate = PTPQ * B4 / 1000 (presets: 62 Best, 67 Worst)
 *   B8: Rental rebate = B3 / 20
 *   J4: Net Lease Rent = B7 - B8
 *
 * In '5 Years':
 *   N16: Lease Rent = Cashflows!J4
 *   C7: Corporate Tax Rate = 25.16%
 *   O16: Tax Shelter = N16 * C7
 *   Q16: Net Outflow = N16 - O16 (After Tax Rebation)
 *   Monthly EMI = Q16 / 3
 */
export function calculateLeaseEmiFromB4(
  invoiceValueB4: number,
  corporateTaxRate: number = DEFAULT_CORPORATE_TAX_RATE,
  ptpq: number = DEFAULT_LEASE_RENTAL_RATE_PER_THOUSAND,
  gstRate: number = DEFAULT_BESS_GST_RATE
): LeaseFinancingBreakdown {
  const safeB4 = Math.max(0, invoiceValueB4);
  const lease = calculateLease({
    invoiceValue: safeB4,
    ptpq,
    gstRate,
    termQuarters: DEFAULT_LEASE_QUARTERS,
    depositPct: DEFAULT_LEASE_SECURITY_DEPOSIT_PCT / 100,
    buyoutPct: DEFAULT_LEASE_BUYOUT_PCT / 100,
    rebateClaimable: true,
  });

  return {
    invoiceValueB4: safeB4,
    baseCostB2: lease.baseCost,
    gstB3: lease.gst,
    rentalRateB7: lease.inGst.grossQuarterlyRent,
    rentalRebateB8: lease.inGst.rebatePerQuarter,
    quarterlyLeaseRentJ4: lease.inGst.netQuarterlyCost,
    taxShelterO16: 0,
    quarterlyAfterTaxQ16: lease.inGst.netQuarterlyCost,
    monthlyLeaseEmi: lease.inGst.netMonthlyCost,
    securityDeposit: lease.inGst.deposit,
    indicativeBuyoutValue: lease.inGst.buyout,
  };
}

/**
 * Calculate fixed monthly EMI using standard amortization formula:
 * EMI = P * r * (1 + r)^n / ((1 + r)^n - 1)
 * where r = annualNominalRate / 12, n = loanTermMonths
 */
export function calculateLoanEmi(
  principal: number,
  annualNominalRate: number = DEFAULT_FINANCING_INTEREST_RATE,
  termMonths: number = DEFAULT_FINANCING_TERM_MONTHS
): number {
  if (principal <= 0 || termMonths <= 0) return 0;
  if (annualNominalRate <= 0) return Math.round(principal / termMonths);

  const monthlyRate = annualNominalRate / 12;
  const factor = Math.pow(1 + monthlyRate, termMonths);
  const emi = (principal * monthlyRate * factor) / (factor - 1);
  return Math.round(emi);
}

/**
 * Authoritative 5-Year Financing & Dual-Test Affordability Calculator.
 * Exactly implements the rules and tests established in BESStimate_5Y_Financing_Model.xlsx:
 *  - Test A: Monthly Affordability = Current Outflow (Baseline Elec + Diesel) − Monthly Outflow (Loan EMI)
 *  - Test B: 5-Year Net Cash Recovery = Baseline 5Y Spend − Post-Install 5Y Outflow − Down Payment
 *
 * Solid-state BESS has zero routine O&M cost and zero residual grid/diesel operating burdens.
 */
export function calculateCustomerFinancing(params: CustomerFinancingParams): CustomerFinancingResult {
  const {
    bessKwh,
    solarKwp,
    bessPowerKw,
    currentMonthlyElectricityBill,
    currentMonthlyDieselSpend,
    residualMonthlyElectricityBill = 0,
    residualMonthlyDieselSpend = 0,
    monthlyOmCostOverride = 0,
    annualInterestRate = DEFAULT_FINANCING_INTEREST_RATE,
    corporateTaxRate = DEFAULT_CORPORATE_TAX_RATE,
    loanTermMonths = DEFAULT_FINANCING_TERM_MONTHS,
    downPaymentPercent = DEFAULT_FINANCING_DOWN_PAYMENT_PCT,
    bessCostPerKwhOverride,
    pcsCostPerKwOverride,
    solarCostPerWOverride,
    setupPriceB4Override,
    financingMode = "lease",
    otherProjectCosts = 0,
    baselineEscalationPercent = 0,
    postInstallEscalationPercent = 0,
  } = params;


  // 1. Project Cost Calculations & Invoice Value B4 (Cashflows!B4)
  // Sourced from: Loan vs lease_5Y Worst Case(AutoRecovered).xlsx
  // Standard BESS is sold strictly in modular units of 125 kW / 261 kWh @ ₹38.50L (Ex-GST) + ₹13.50L Fixed EMS
  let bessExGst = 0;
  let modularUnits = 0;
  if ((bessKwh && bessKwh > 0) || (typeof bessPowerKw === "number" && bessPowerKw > 0)) {
    const unitsByKwh = bessKwh > 0 ? Math.round(bessKwh / BASE_TEMPLATE_KWH) : 0;
    const unitsByKw = typeof bessPowerKw === "number" && bessPowerKw > 0 ? Math.round(bessPowerKw / BASE_TEMPLATE_KW) : 0;
    modularUnits = Math.max(1, Math.max(unitsByKwh, unitsByKw));

    const isCustomOverride =
      (typeof bessCostPerKwhOverride === "number" && bessCostPerKwhOverride > 0 && bessCostPerKwhOverride !== DEFAULT_BATTERY_COST_PER_KWH && bessCostPerKwhOverride !== DEFAULT_FINANCING_BESS_BENCHMARK) ||
      (typeof pcsCostPerKwOverride === "number" && pcsCostPerKwOverride > 0 && pcsCostPerKwOverride !== DEFAULT_PCS_COST_PER_KW);

    if (isCustomOverride && typeof bessPowerKw === "number" && bessPowerKw > 0) {
      const storageCapexEx = Math.round(Math.max(0, bessKwh) * (bessCostPerKwhOverride || DEFAULT_BATTERY_COST_PER_KWH));
      const pcsCapexEx = Math.round(Math.max(0, bessPowerKw) * (pcsCostPerKwOverride || DEFAULT_PCS_COST_PER_KW));
      bessExGst = storageCapexEx + pcsCapexEx + DEFAULT_FIXED_EMS_COST;
    } else if (isCustomOverride && bessKwh > 0) {
      bessExGst = Math.round(bessKwh * (bessCostPerKwhOverride || DEFAULT_BATTERY_COST_PER_KWH));
    } else {
      // Standard commercial Lith-On pricing: Multiples of 125 kW / 261 kWh @ ₹38.50L (Ex-GST) + ₹13.50L Fixed EMS
      const hardwareCapexEx = modularUnits * BASE_TEMPLATE_COST_EX_GST;
      bessExGst = hardwareCapexEx + DEFAULT_FIXED_EMS_COST;
    }
  }

  const bessGstAmount = Math.round(bessExGst * DEFAULT_BESS_GST_RATE);
  const bessCost = bessExGst + bessGstAmount; // Inc-18% GST

  // Solar: Pre-GST benchmark per Wp (₹13.50/Wp default pre-GST) + 12% GST
  const solarBenchmarkPerW =
    typeof solarCostPerWOverride === "number" && solarCostPerWOverride > 0
      ? solarCostPerWOverride
      : DEFAULT_FINANCING_SOLAR_BENCHMARK_PER_W;
  const safeSolarKwp = Math.max(0, solarKwp || 0);
  const solarCostExGst = Math.round(safeSolarKwp * 1000 * solarBenchmarkPerW);
  const solarGstRate = 0.12; // 12% GST for Solar EPC in India
  const solarGstAmount = Math.round(solarCostExGst * solarGstRate);
  const solarCostIncGst = solarCostExGst + solarGstAmount;
  const solarCost = solarCostIncGst;

  const safeOther = Math.max(0, otherProjectCosts || 0);

  const totalProjectCostExGst = bessExGst + solarCostExGst + safeOther;
  const totalGstAmount = bessGstAmount + solarGstAmount;
  const totalProjectCostIncGst = totalProjectCostExGst + totalGstAmount;

  // Complete Setup Price (Invoice Value B4 in Sheet 'Cashflows')
  const invoiceValueB4 =
    typeof setupPriceB4Override === "number" && setupPriceB4Override > 0
      ? Math.round(setupPriceB4Override)
      : totalProjectCostIncGst;

  const totalProjectCost = invoiceValueB4;

  // 2. Authoritative Lease Model Calculation (from Loan vs lease_5Y Worst Case workbook)
  const effectiveGstRate =
    totalProjectCostExGst > 0
      ? Number((totalGstAmount / totalProjectCostExGst).toFixed(4))
      : DEFAULT_BESS_GST_RATE;

  const lease = calculateLeaseEmiFromB4(invoiceValueB4, corporateTaxRate, DEFAULT_LEASE_RENTAL_RATE_PER_THOUSAND, effectiveGstRate);

  // 3. Financing Terms
  // In the 5-Year Lease Model, Month 0 upfront outflow is the 10% Security Deposit (Cashflows!B6)
  const downPayment = Math.round(
    downPaymentPercent === DEFAULT_FINANCING_DOWN_PAYMENT_PCT
      ? lease.securityDeposit
      : totalProjectCost * (Math.max(0, Math.min(100, downPaymentPercent)) / 100)
  );
  const loanPrincipal = Math.max(0, totalProjectCost - downPayment);

  // Monthly EMI: Q16(5 Year)/3 (After Tax Rebation)
  const monthlyEmi =
    financingMode === "bank_loan"
      ? calculateLoanEmi(loanPrincipal, annualInterestRate, loanTermMonths)
      : Math.round(lease.monthlyLeaseEmi);

  const totalEmiPayments = Math.round(monthlyEmi * loanTermMonths);
  const totalLoanInterest = Math.max(0, totalEmiPayments - loanPrincipal);

  // 4. O&M Allowance (0% - solid state BESS has zero routine O&M)
  const monthlyOm =
    typeof monthlyOmCostOverride === "number" && monthlyOmCostOverride >= 0
      ? monthlyOmCostOverride
      : Math.round((totalProjectCost * (DEFAULT_FINANCING_OM_PERCENT / 100)) / 12);

  // 5. Test A: Monthly Affordability (Month 1 unescalated baseline)
  const baselineMonthly = Math.round(currentMonthlyElectricityBill + currentMonthlyDieselSpend);
  const newMonthlyOutflow = Math.round(
    monthlyEmi + residualMonthlyElectricityBill + residualMonthlyDieselSpend + monthlyOm
  );
  const monthlyNetSaving = baselineMonthly - newMonthlyOutflow;
  const isAffordable = monthlyNetSaving > 0;
  const shortfallAmount = isAffordable ? 0 : Math.abs(monthlyNetSaving);

  const testAVerdict: MonthlyAffordabilityResult["verdict"] =
    monthlyNetSaving > 0
      ? "Lower monthly outflow during loan"
      : monthlyNetSaving === 0
      ? "Break-even monthly outflow"
      : "Higher monthly outflow during loan";

  const testA: MonthlyAffordabilityResult = {
    currentOutflow: baselineMonthly,
    newOutflow: newMonthlyOutflow,
    monthlyNetSaving,
    isAffordable,
    shortfallAmount,
    verdict: testAVerdict,
  };

  // 6. 60-Month Cash Flow Schedule & Test B: Five-Year Recovery
  const baseEscRate = (baselineEscalationPercent || 0) / 100;
  const postEscRate = (postInstallEscalationPercent || 0) / 100;

  const schedule: MonthlyCashFlowPoint[] = [];

  // Month 0: Security Deposit cash outflow
  schedule.push({
    month: 0,
    baselineElectricity: 0,
    baselineDiesel: 0,
    baselineTotal: 0,
    loanEmi: 0,
    residualElectricity: 0,
    residualDiesel: 0,
    om: 0,
    postInstallTotal: 0,
    monthlySaving: 0,
    cumulativeSavingAfterDownPayment: -downPayment,
  });

  let runningCumSaving = -downPayment;
  let totalBaseSpend60 = 0;
  let totalPostOutflow60 = 0;

  for (let m = 1; m <= loanTermMonths; m++) {
    const escYears = (m - 1) / 12;
    const baseMult = Math.pow(1 + baseEscRate, escYears);
    const postMult = Math.pow(1 + postEscRate, escYears);

    const mBaseElec = Math.round(currentMonthlyElectricityBill * baseMult);
    const mBaseDiesel = Math.round(currentMonthlyDieselSpend * baseMult);
    const mBaseTotal = mBaseElec + mBaseDiesel;
    totalBaseSpend60 += mBaseTotal;

    const mEmi = m <= loanTermMonths ? monthlyEmi : 0;
    const mResElec = Math.round(residualMonthlyElectricityBill * postMult);
    const mResDiesel = Math.round(residualMonthlyDieselSpend * postMult);
    const mOm = Math.round(monthlyOm * postMult);
    const mPostTotal = mEmi + mResElec + mResDiesel + mOm;
    totalPostOutflow60 += mPostTotal;

    const mSaving = mBaseTotal - mPostTotal;
    runningCumSaving += mSaving;

    schedule.push({
      month: m,
      baselineElectricity: mBaseElec,
      baselineDiesel: mBaseDiesel,
      baselineTotal: mBaseTotal,
      loanEmi: mEmi,
      residualElectricity: mResElec,
      residualDiesel: mResDiesel,
      om: mOm,
      postInstallTotal: mPostTotal,
      monthlySaving: mSaving,
      cumulativeSavingAfterDownPayment: runningCumSaving,
    });
  }

  const netFiveYearCashSaving = totalBaseSpend60 - totalPostOutflow60 - downPayment;
  const isRecovered = netFiveYearCashSaving > 0;
  const recoveryGap = isRecovered ? 0 : Math.abs(netFiveYearCashSaving);

  const testBVerdict: FiveYearRecoveryResult["verdict"] =
    netFiveYearCashSaving > 0
      ? "Positive vs baseline over 5 years"
      : netFiveYearCashSaving === 0
      ? "Break-even over 5 years"
      : "Higher total outflow over 5 years";

  const testB: FiveYearRecoveryResult = {
    baselineFiveYearSpend: totalBaseSpend60,
    postInstallFiveYearOutflow: totalPostOutflow60,
    downPayment,
    netFiveYearCashSaving,
    isRecovered,
    recoveryGap,
    verdict: testBVerdict,
  };

  // 7. Safeguards & Descriptive Narrative
  const hasSafeguardAlert = !isAffordable || !isRecovered;
  let safeguardMessage = "";
  if (!isAffordable && !isRecovered) {
    safeguardMessage = `Configuration Shortfall: Proposed system increases monthly outflow by ₹${shortfallAmount.toLocaleString(
      "en-IN"
    )}/mo and fails to recover the ₹${downPayment.toLocaleString(
      "en-IN"
    )} security deposit over 5 years (gap: ₹${recoveryGap.toLocaleString(
      "en-IN"
    )}). Re-evaluate solar/BESS sizing, seek longer financing tenure, or review tariff structures.`;
  } else if (!isAffordable) {
    safeguardMessage = `Monthly Affordability Alert: While 5-year recovery is positive, monthly cash outflow increases by ₹${shortfallAmount.toLocaleString(
      "en-IN"
    )}/mo during the lease term. Consider a higher initial deposit or longer repayment horizon.`;
  } else if (!isRecovered) {
    safeguardMessage = `Investment Payback Alert: Monthly payments are affordable (saving ₹${monthlyNetSaving.toLocaleString(
      "en-IN"
    )}/mo), but cumulative savings over 5 years do not fully amortize the ₹${downPayment.toLocaleString(
      "en-IN"
    )} upfront security deposit (remaining gap: ₹${recoveryGap.toLocaleString(
      "en-IN"
    )}). Payback extends beyond Month 60.`;
  }

  const customerNarrative =
    `During the ${loanTermMonths}-month financing period, the estimated new monthly outflow is ₹${newMonthlyOutflow.toLocaleString(
      "en-IN"
    )} (Lease EMI: ₹${monthlyEmi.toLocaleString("en-IN")}/mo after corporate tax rebate) versus current monthly energy spend of ₹${baselineMonthly.toLocaleString(
      "en-IN"
    )}. ` +
    (isAffordable
      ? `The estimated monthly saving is ₹${monthlyNetSaving.toLocaleString("en-IN")}. `
      : `The monthly shortfall is ₹${shortfallAmount.toLocaleString("en-IN")}. `) +
    `The 5-year net cash result after the ₹${downPayment.toLocaleString(
      "en-IN"
    )} security deposit is ${
      isRecovered
        ? `+₹${netFiveYearCashSaving.toLocaleString("en-IN")}`
        : `-₹${recoveryGap.toLocaleString("en-IN")}`
    }. Results depend on validated site inputs, actual system performance, tariff rules, and final lessor terms.`;

  return {
    modularUnits,
    bessKwh: bessKwh || 0,
    bessPowerKw: typeof bessPowerKw === "number" ? bessPowerKw : 0,
    solarKwp: safeSolarKwp,

    bessCostExGst: bessExGst,
    bessGstAmount,
    bessCostIncGst: bessCost,
    bessCost,

    solarCostExGst,
    solarGstAmount,
    solarCostIncGst,
    solarCost,

    otherProjectCosts: safeOther,

    totalProjectCostExGst,
    totalGstAmount,
    totalProjectCostIncGst,
    totalProjectCost,
    totalProjectCostLakhs: Number((totalProjectCost / 100000).toFixed(2)),
    totalProjectCostExGstLakhs: Number((totalProjectCostExGst / 100000).toFixed(2)),

    // Authoritative Lease Breakdown
    leaseBreakdown: lease,
    invoiceValueB4: lease.invoiceValueB4,
    baseCostB2: lease.baseCostB2,
    gstB3: lease.gstB3,
    rentalRateB7: lease.rentalRateB7,
    rentalRebateB8: lease.rentalRebateB8,
    quarterlyLeaseRentJ4: lease.quarterlyLeaseRentJ4,
    taxShelterO16: lease.taxShelterO16,
    quarterlyAfterTaxQ16: lease.quarterlyAfterTaxQ16,

    downPayment,
    downPaymentLakhs: Number((downPayment / 100000).toFixed(2)),
    loanPrincipal,
    loanPrincipalLakhs: Number((loanPrincipal / 100000).toFixed(2)),
    monthlyEmi,
    monthlyEmiLakhs: Number((monthlyEmi / 100000).toFixed(2)),
    totalEmiPayments,
    totalEmiPaymentsLakhs: Number((totalEmiPayments / 100000).toFixed(2)),
    totalLoanInterest,
    totalLoanInterestLakhs: Number((totalLoanInterest / 100000).toFixed(2)),

    testA,
    testB,
    schedule,
    hasSafeguardAlert,
    safeguardMessage,
    customerNarrative,
  };
}

/**
 * Authoritative resolver for CustomerFinancingParams from a survey record and optional active scenario.
 * Enforces DRY across ViabilityVerdictSection, FinancingAffordabilitySection, and executive reports.
 */
export function resolveScenarioFinancingParams(
  record: any,
  activeScenario?: any,
  assumptions?: any,
  options?: Partial<CustomerFinancingParams>
): CustomerFinancingParams {
  const bills = record?.bills || [];
  let avgMonthlyElecBill = 0;
  if (bills.length > 0) {
    const sum = bills.reduce((acc: number, b: any) => acc + (Number(b.billAmount) || 0), 0);
    avgMonthlyElecBill = Math.round(sum / bills.length);
  } else {
    const kw = record?.electrical?.sanctionedLoadKw || 100;
    avgMonthlyElecBill = Math.round(kw * 250 * 9);
  }

  const dgSets = record?.dgSets || [];
  let avgMonthlyDieselSpend = 150000;
  if (dgSets.length > 0) {
    const fleet = resolveDgFleetMetrics(dgSets);
    if (fleet.totalDailyGrossSpend > 0) {
      avgMonthlyDieselSpend = Math.round(fleet.totalDailyGrossSpend * 30);
    }
  }

  let bessKwh = 0;
  if (activeScenario) {
    const scenarioKwh =
      Number(activeScenario.energyKwh) ||
      Number(activeScenario.sizing?.batteryCapacityKwh) ||
      Number(activeScenario.batteryCapacityKwh);
    if (scenarioKwh > 0) bessKwh = scenarioKwh;
  } else if (Number(record?.viability?.energyKwh) > 0) {
    bessKwh = Number(record.viability.energyKwh);
  } else {
    const sizingOptions = Array.isArray(record?.sizing)
      ? record.sizing
      : record?.sizing?.options || [];
    if (sizingOptions.length > 0) {
      const opt = sizingOptions.find((s: any) => s.optionType === "recommended") || sizingOptions[1] || sizingOptions[0];
      bessKwh = Number(opt.energyKwh) || 0;
    }
  }

  let bessPowerKw = 0;
  if (activeScenario) {
    const scenarioKw =
      Number(activeScenario.powerKw) ||
      Number(activeScenario.sizing?.inverterRatingKw) ||
      Number(activeScenario.inverterRatingKw);
    if (scenarioKw > 0) bessPowerKw = scenarioKw;
  } else if (Number(record?.viability?.powerKw) > 0) {
    bessPowerKw = Number(record.viability.powerKw);
  } else {
    const sizingOptions = Array.isArray(record?.sizing)
      ? record.sizing
      : record?.sizing?.options || [];
    if (sizingOptions.length > 0) {
      const opt = sizingOptions.find((s: any) => s.optionType === "recommended") || sizingOptions[1] || sizingOptions[0];
      bessPowerKw = Number(opt.powerKw) || 0;
    }
  }

  // Proposed solar from survey (Electrical -> Solar step) or viability engine
  const proposedSolar =
    Number(record?.solar?.proposedKwp) ||
    Number(record?.viability?.solarComparison?.proposedSolarKwp) ||
    0;

  let solarKwp = 0;
  if (typeof options?.solarKwp === "number") {
    solarKwp = options.solarKwp;
  } else if (activeScenario) {
    const apps = activeScenario.applications || [];
    const hasSolarApp =
      apps.includes("S") ||
      apps.includes("SR") ||
      Boolean(activeScenario.metrics?.solarShiftKwhPerDay && activeScenario.metrics.solarShiftKwhPerDay > 0);
    solarKwp = hasSolarApp ? proposedSolar : 0;
  } else {
    solarKwp = proposedSolar;
  }

  const batteryRate =
    Number(assumptions?.installedCostPerKwh) ||
    Number(assumptions?.batteryCostPerKwh) ||
    DEFAULT_BATTERY_COST_PER_KWH;
  const pcsRate =
    Number(assumptions?.installedCostPerKw) ||
    Number(assumptions?.pcsCostPerKw) ||
    DEFAULT_PCS_COST_PER_KW;
  const solarBenchmarkPerW =
    Number(assumptions?.solarCostPerWp) ||
    DEFAULT_FINANCING_SOLAR_BENCHMARK_PER_W;

  return {
    bessKwh,
    solarKwp,
    bessPowerKw,
    currentMonthlyElectricityBill: avgMonthlyElecBill,
    currentMonthlyDieselSpend: avgMonthlyDieselSpend,
    residualMonthlyElectricityBill: 0,
    residualMonthlyDieselSpend: 0,
    monthlyOmCostOverride: 0,
    annualInterestRate: DEFAULT_FINANCING_INTEREST_RATE,
    corporateTaxRate: DEFAULT_CORPORATE_TAX_RATE,
    loanTermMonths: DEFAULT_FINANCING_TERM_MONTHS,
    downPaymentPercent: DEFAULT_FINANCING_DOWN_PAYMENT_PCT,
    bessCostPerKwhOverride: batteryRate,
    pcsCostPerKwOverride: pcsRate,
    solarCostPerWOverride: solarBenchmarkPerW,
    ...options,
  };
}

/**
 * Calculates CustomerFinancingResult directly for a given record and scenario.
 */
export function getScenarioCustomerFinancing(
  record: any,
  activeScenario?: any,
  assumptions?: any,
  options?: Partial<CustomerFinancingParams>
): CustomerFinancingResult {
  const params = resolveScenarioFinancingParams(record, activeScenario, assumptions, options);
  return calculateCustomerFinancing(params);
}

