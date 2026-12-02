import { calculateViabilityAndSizing, calculateValueStreams } from "../src/lib/engine";
import { generateBOM } from "../src/lib/bom-generator";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";

// Loan amortization calculator
function calculateDebtService(loanAmount: number, annualInterestRate: number, tenureYears: number) {
  const r = annualInterestRate / 100 / 12;
  const n = tenureYears * 12;
  const monthlyEmi = (loanAmount * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const annualEmi = monthlyEmi * 12;
  const totalPayment = monthlyEmi * n;
  const totalInterest = totalPayment - loanAmount;
  return { monthlyEmi, annualEmi, totalPayment, totalInterest };
}

// IRR calculator using Newton-Raphson
function calculateIRR(cashflows: number[], guess = 0.1): number {
  const maxIter = 1000;
  const tol = 1e-6;
  let rate = guess;
  for (let i = 0; i < maxIter; i++) {
    let npv = 0;
    let dnpv = 0;
    for (let t = 0; t < cashflows.length; t++) {
      npv += cashflows[t] / Math.pow(1 + rate, t);
      if (t > 0) {
        dnpv -= (t * cashflows[t]) / Math.pow(1 + rate, t + 1);
      }
    }
    const diff = npv / dnpv;
    rate -= diff;
    if (Math.abs(diff) < tol) return rate * 100;
  }
  return rate * 100;
}

const packages = [
  { name: "Package 1 (Minimum Continuity — 198 kW / 300 kWh — 2h Target)", hours: 2.2, powerKw: 198, energyKwh: 300 },
  { name: "Package 2 (Recommended Resilience — 250 kW / 600 kWh — 4h Target)", hours: 4.4, powerKw: 250, energyKwh: 600 },
  { name: "Package 3 (Extended Campus Microgrid — 310 kW / 900 kWh — 6h Target)", hours: 6.6, powerKw: 310, energyKwh: 900 },
];

console.log("=== AIET 3-TIER SIZING & COMMERCIAL ANALYSIS ===");

const fuelPrice = 96;
const annualDieselSpendSaved = 1800000; // Rs 1.5 Lakhs / month calibrated user directive (Rs 18.00 Lakhs / yr)
const opDays = 360; // Campus operational days

console.log(`Annual Diesel Spend Saved: Rs ${annualDieselSpendSaved.toLocaleString()} (${(annualDieselSpendSaved/100000).toFixed(2)} Lakhs / yr)`);

// 200 kWp Solar Generation
const solarKwp = 200;
const solarDerating = 0.75;
const psh = 4.5;
const solarDailyKwh = solarKwp * solarDerating * psh; // 675 kWh/day
const solarSelfConsFraction = 0.68;
const solarDirectLoadDailyKwh = solarDailyKwh * solarSelfConsFraction; // 459 kWh/day
const solarSurplusDailyKwh = solarDailyKwh * (1 - solarSelfConsFraction); // 216 kWh/day

const gridTariff = 8.32;
const directSolarAnnualSavings = Math.round(solarDirectLoadDailyKwh * gridTariff * opDays);
console.log(`Solar Daily Gen: ${solarDailyKwh} kWh | Direct Load: ${solarDirectLoadDailyKwh.toFixed(1)} kWh | Surplus: ${solarSurplusDailyKwh.toFixed(1)} kWh`);
console.log(`Direct Solar Annual Savings on Campus Bills (300 days): Rs ${directSolarAnnualSavings.toLocaleString()} (${(directSolarAnnualSavings/100000).toFixed(2)} Lakhs)`);

// Solar CAPEX
const solarCostPerWp = 40;
const solarCapex = solarKwp * 1000 * solarCostPerWp; // Rs 80 Lakhs
const solarOmAnnual = solarCapex * 0.01; // 1% = Rs 80,000/yr

packages.forEach((pkg) => {
  console.log(`\n============================================================`);
  console.log(`>>> ${pkg.name.toUpperCase()} <<<`);
  console.log(`============================================================`);

  const bessCapex = (pkg.energyKwh * 22000) + (pkg.powerKw * 9000);
  const bessCapexIncGst = Math.round(bessCapex * 1.18);
  const bessOmAnnual = bessCapex * 0.025; // 2.5% O&M

  // Value streams:
  // 1. DG displacement (100% covered by zero-cost solar surplus recharge):
  const dgSavings = annualDieselSpendSaved;
  // 2. Solar Shifting (storing part of surplus to avoid peak energy):
  const dailyDisplacedOutageKwh = Math.min(pkg.energyKwh * 0.9 * 0.959, 93.6 * 2.0); // ~187.2 kWh
  const remainingSurplusKwh = Math.max(0, solarSurplusDailyKwh - (dailyDisplacedOutageKwh / 0.88));
  const dailyShiftedKwh = Math.min(pkg.energyKwh * 0.9 * 0.88 - dailyDisplacedOutageKwh, remainingSurplusKwh);
  const solarShiftAnnualSavings = Math.round(Math.max(0, dailyShiftedKwh) * (gridTariff - 3.5) * opDays);

  // 3. Peak Shaving (shaving demand spikes during high campus hours):
  const peakShavedKw = Math.min(pkg.powerKw * 0.3, 30); // ~25-30 kW shaved
  const peakShavingAnnualSavings = Math.round(peakShavedKw * 430 * 12);

  // 4. ToD Arbitrage (cycling during off-peak night to peak day, delta ~Rs 3.33/kWh):
  const todDailyKwh = Math.min(pkg.powerKw * 1.5, 60);
  const todAnnualSavings = Math.round(todDailyKwh * (9.98 - 6.65) * 0.88 * opDays);

  const totalBessSavings = dgSavings + solarShiftAnnualSavings + peakShavingAnnualSavings + todAnnualSavings;
  const totalHybridSavings = totalBessSavings + directSolarAnnualSavings;
  const totalCombinedCapex = bessCapex + solarCapex;
  const totalCombinedCapexIncGst = bessCapexIncGst + Math.round(solarCapex * 1.18);
  const totalCombinedOm = bessOmAnnual + solarOmAnnual;
  const netAnnualCashflow = totalHybridSavings - totalCombinedOm;

  const simplePaybackHybrid = Number((totalCombinedCapex / netAnnualCashflow).toFixed(1));
  const simplePaybackBessOnly = Number((bessCapex / (totalBessSavings - bessOmAnnual)).toFixed(1));

  console.log(`BESS CAPEX (Ex-GST): Rs ${(bessCapex/100000).toFixed(2)} Lakhs | Inc-GST: Rs ${(bessCapexIncGst/100000).toFixed(2)} Lakhs`);
  console.log(`Solar CAPEX (Ex-GST): Rs ${(solarCapex/100000).toFixed(2)} Lakhs | Inc-GST: Rs ${(solarCapex*1.18/100000).toFixed(2)} Lakhs`);
  console.log(`TOTAL Combined CAPEX (Ex-GST): Rs ${(totalCombinedCapex/100000).toFixed(2)} Lakhs | Inc-GST: Rs ${(totalCombinedCapexIncGst/100000).toFixed(2)} Lakhs`);
  console.log(`\nAnnual Value Streams:`);
  console.log(`- DG Diesel Savings: Rs ${(dgSavings/100000).toFixed(2)} Lakhs/yr`);
  console.log(`- Direct Solar Savings on Campus: Rs ${(directSolarAnnualSavings/100000).toFixed(2)} Lakhs/yr`);
  console.log(`- Solar Shifting: Rs ${(solarShiftAnnualSavings/100000).toFixed(2)} Lakhs/yr`);
  console.log(`- Peak Shaving: Rs ${(peakShavingAnnualSavings/100000).toFixed(2)} Lakhs/yr`);
  console.log(`- ToD Arbitrage: Rs ${(todAnnualSavings/100000).toFixed(2)} Lakhs/yr`);
  console.log(`Total Gross Savings: Rs ${(totalHybridSavings/100000).toFixed(2)} Lakhs/yr`);
  console.log(`Annual O&M Provision (BESS 2.5% + Solar 1%): Rs ${(totalCombinedOm/100000).toFixed(2)} Lakhs/yr`);
  console.log(`Net Annual Operating Cashflow: Rs ${(netAnnualCashflow/100000).toFixed(2)} Lakhs/yr`);
  console.log(`Simple Payback (Hybrid Solar + BESS): ${simplePaybackHybrid} Years`);
  console.log(`Simple Payback (BESS Alone): ${simplePaybackBessOnly} Years`);

  // Financing Modelling: 70% Debt / 30% Equity @ 10% Interest for 5 Years and 7 Years
  const debtFraction = 0.70;
  const equityFraction = 0.30;
  const loanAmount = totalCombinedCapex * debtFraction;
  const equityDownpayment = totalCombinedCapex * equityFraction;

  const debt5Yr = calculateDebtService(loanAmount, 10.0, 5);
  const debt7Yr = calculateDebtService(loanAmount, 10.0, 7);

  console.log(`\n--- FINANCING STRUCTURE (70:30 Debt:Equity @ 10.0% p.a.) ---`);
  console.log(`Upfront Equity Contribution (30%): Rs ${(equityDownpayment/100000).toFixed(2)} Lakhs`);
  console.log(`Bank Term Loan (70%): Rs ${(loanAmount/100000).toFixed(2)} Lakhs`);
  console.log(`5-Year Tenure: Annual EMI = Rs ${(debt5Yr.annualEmi/100000).toFixed(2)} Lakhs | Monthly = Rs ${Math.round(debt5Yr.monthlyEmi).toLocaleString()}`);
  console.log(`5-Year DSCR (Operating Cashflow / Debt Service): ${(netAnnualCashflow / debt5Yr.annualEmi).toFixed(2)}x`);
  console.log(`Post-Debt Net Cash Flow (Years 1-5): Rs ${((netAnnualCashflow - debt5Yr.annualEmi)/100000).toFixed(2)} Lakhs/yr`);
  console.log(`Post-Debt Net Cash Flow (Years 6-10): Rs ${(netAnnualCashflow/100000).toFixed(2)} Lakhs/yr`);

  console.log(`7-Year Tenure: Annual EMI = Rs ${(debt7Yr.annualEmi/100000).toFixed(2)} Lakhs | Monthly = Rs ${Math.round(debt7Yr.monthlyEmi).toLocaleString()}`);
  console.log(`7-Year DSCR: ${(netAnnualCashflow / debt7Yr.annualEmi).toFixed(2)}x`);
  console.log(`Post-Debt Net Cash Flow (Years 1-7): Rs ${((netAnnualCashflow - debt7Yr.annualEmi)/100000).toFixed(2)} Lakhs/yr`);
  console.log(`Post-Debt Net Cash Flow (Years 8-10): Rs ${(netAnnualCashflow/100000).toFixed(2)} Lakhs/yr`);

  // 10-Year Project Cash Flows for IRR
  const projectCashflows = [-totalCombinedCapex];
  for (let y = 1; y <= 10; y++) {
    // 0.8% degradation per year
    const deg = Math.pow(1 - 0.008, y - 1);
    projectCashflows.push(netAnnualCashflow * deg);
  }
  const projectIrr = calculateIRR(projectCashflows);

  // 10-Year Equity Cash Flows (with 5-yr debt)
  const equityCashflows5 = [-equityDownpayment];
  for (let y = 1; y <= 10; y++) {
    const deg = Math.pow(1 - 0.008, y - 1);
    const op = netAnnualCashflow * deg;
    const debt = y <= 5 ? debt5Yr.annualEmi : 0;
    equityCashflows5.push(op - debt);
  }
  const equityIrr5 = calculateIRR(equityCashflows5);

  console.log(`10-Year Project IRR (Unlevered): ${projectIrr.toFixed(1)}%`);
  console.log(`10-Year Equity IRR (Levered with 5-Yr Debt): ${equityIrr5.toFixed(1)}%`);

  const bom = generateBOM("srv-aiet-01", pkg.hours === 2 ? "minimum" : (pkg.hours === 4 ? "recommended" : "extended"), pkg.powerKw, pkg.energyKwh);
  console.log(`BOM Equipment Items: ${bom.items.length} items catalogued.`);
});
