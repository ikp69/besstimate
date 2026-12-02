import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateLoanEmi,
  calculateLeaseEmiFromB4,
  calculateCustomerFinancing,
  DEFAULT_FINANCING_INTEREST_RATE,
  DEFAULT_FINANCING_TERM_MONTHS,
} from "../src/lib/shared/bess-financing";

test("Excel Workbook Truth: 'Loan vs lease_5Y Worst Case.xlsx' Exact Cell Audit", () => {
  // Test case directly corresponding to User Screenshots:
  // Sheet 'Cashflows' Cell B4: Invoice Value = ₹2,60,00,000.00
  const invoiceValueB4 = 26000000;
  const corporateTaxRate = 0.2516; // Sheet '5 Years' Cell C7

  const lease = calculateLeaseEmiFromB4(invoiceValueB4, corporateTaxRate, 66);

  // Cell B2: Base Cost = B4 / 1.18
  assert.equal(Number(lease.baseCostB2.toFixed(2)), 22033898.31, "Cell B2 Base Cost mismatch");

  // Cell B3: GST = B4 - B2
  assert.equal(Number(lease.gstB3.toFixed(2)), 3966101.69, "Cell B3 GST mismatch");

  // Cell B7: Rental Rate = 66 * B4 / 1000
  assert.equal(lease.rentalRateB7, 1716000.00, "Cell B7 Rental Rate mismatch");

  // Cell B8: Rental Rebate = B3 / 20
  assert.equal(Number(lease.rentalRebateB8.toFixed(2)), 198305.08, "Cell B8 Rental Rebate mismatch");

  // Cell J4 (Cashflows) / N16 (5 Years): Net Quarterly Lease Rent = B7 - B8
  assert.equal(Number(lease.quarterlyLeaseRentJ4.toFixed(2)), 1517694.92, "Cell J4 Net Lease Rent mismatch");
  assert.equal(Math.round(lease.quarterlyLeaseRentJ4), 1517695, "Screenshot 1 Lease Rent: Rs. 15,17,695");

  // Cell Q16 (5 Years): Net Outflow
  assert.equal(Math.round(lease.quarterlyAfterTaxQ16), 1517695, "Net Outflow before corporate shelter");

  // Monthly EMI = Q16 / 3
  assert.equal(Math.round(lease.monthlyLeaseEmi), 505898, "Monthly EMI integer rounding");

  // Security Deposit (10%)
  assert.equal(lease.securityDeposit, 2600000.00, "Security deposit mismatch");
});

test("B4 Sizing Formulation: Standard Modular BESS (125kW/261kWh) + Proposed Solar (Ex-GST & Inc-GST)", () => {
  const result = calculateCustomerFinancing({
    bessKwh: 261,
    bessPowerKw: 125,
    solarKwp: 100,
    currentMonthlyElectricityBill: 400000,
    currentMonthlyDieselSpend: 150000,
  });

  // 1 Modular unit: ₹38.50L + ₹13.50L Fixed EMS = ₹52.00L Ex-GST
  assert.equal(result.modularUnits, 1);
  assert.equal(result.bessCostExGst, 5200000);
  assert.equal(result.bessGstAmount, 936000); // 18% of 52L = 9.36L
  assert.equal(result.bessCostIncGst, 6136000);
  assert.equal(result.bessCost, 6136000);

  // Solar 100 kWp @ ₹13.50/W = ₹13.50L Ex-GST
  assert.equal(result.solarCostExGst, 1350000);
  assert.equal(result.solarGstAmount, 162000); // 12% of 13.50L = 1.62L
  assert.equal(result.solarCostIncGst, 1512000);
  assert.equal(result.solarCost, 1512000);

  // Total Setup Price
  assert.equal(result.totalProjectCostExGst, 6550000); // 52L + 13.5L = 65.50L
  assert.equal(result.totalGstAmount, 1098000); // 9.36L + 1.62L = 10.98L
  assert.equal(result.totalProjectCostIncGst, 7648000);
  assert.equal(result.totalProjectCost, 7648000);
  assert.equal(result.invoiceValueB4, 7648000);

  // Down payment = 10% Security Deposit = ₹7,64,800
  assert.equal(result.downPayment, 764800);
});

test("Section 8 Benchmark: ₹1 Crore Project EMI and Interest Math (Bank Loan Mode)", () => {
  const projectCost = 10000000; // ₹1 Crore
  const downPayment = 1000000; // ₹10 Lakhs (10%)
  const loanPrincipal = 9000000; // ₹90 Lakhs (90%)
  const rate = 0.1528;
  const term = 60;

  const emi = calculateLoanEmi(loanPrincipal, rate, term);
  // Monthly EMI is ₹2.154 lakh (exact: 215,434)
  assert.ok(Math.abs(emi - 215434) <= 2, `EMI was ${emi}, expected ~215434`);

  const totalEmi = emi * term;
  assert.ok(Math.abs(totalEmi - 12926040) <= 120, `Total EMI was ${totalEmi}, expected ~1.293 crore`);

  const totalInterest = totalEmi - loanPrincipal;
  assert.ok(Math.abs(totalInterest - 3926040) <= 120, `Total Interest was ${totalInterest}, expected ~39.26 lakh`);
});

test("Engineering Safeguard: Truthful Shortfall Reporting (Never Force Positive Savings)", () => {
  // A customer with only ₹50k bill trying to install a massive 500 kWh battery
  const result = calculateCustomerFinancing({
    bessKwh: 500,
    solarKwp: 0,
    currentMonthlyElectricityBill: 35000,
    currentMonthlyDieselSpend: 15000,
    residualMonthlyElectricityBill: 20000,
    residualMonthlyDieselSpend: 5000,
    bessCostPerKwhOverride: 18000,
  });

  assert.equal(result.testA.isAffordable, false);
  assert.ok(result.testA.shortfallAmount > 50000);
  assert.equal(result.testA.verdict, "Higher monthly outflow during loan");

  assert.equal(result.testB.isRecovered, false);
  assert.ok(result.testB.recoveryGap > 0);
  assert.equal(result.testB.verdict, "Higher total outflow over 5 years");

  // Verify safeguard alerts
  assert.equal(result.hasSafeguardAlert, true);
  assert.match(result.safeguardMessage, /Configuration Shortfall/);
  assert.match(result.customerNarrative, /shortfall/);
});
