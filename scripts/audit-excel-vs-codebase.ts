import { calculateLease, validateLeaseInputs } from "../src/lib/shared/lease-calc";
import { calculateLeaseEmiFromB4, calculateCustomerFinancing } from "../src/lib/shared/bess-financing";

// Values extracted directly from "Loan vs lease_5Y.xlsx"
const EXCEL_DATA = {
  bestCase: {
    sheetName: "Best Case",
    invoiceValue: 13873125,
    baseCost: 11756885.59322034, // Formula: =B4/1.18
    gst: 2116239.40677966,        // Formula: =B4-B2
    quarters: 20,
    securityDepositRate: 0.1,
    securityDepositAmount: 1387312.5, // Formula: =B6*B4
    ptpq: 62,
    rentalRateQuarterly: 860133.75,   // Formula: =B7/1000*B4
    rentalRebateQuarterly: 105811.970338983, // Formula: =B3/B5
    buyoutRate: 0.1,
    buyoutAmount: 1387312.5,          // Formula: =B10*B4
    netCashflowQ1: -11731490.720338983, // Formula: =SUM(E4:I4) (-Invoice + Deposit + Rental - Rebate)
    netCashflowQ2toQ19: 754321.779661017, // Formula: =SUM(E5:I5) (Rental - Rebate)
    netCashflowQ20: 754321.779661017,    // Formula: =SUM(E23:I23) (-Deposit + Rental - Rebate + Buyout)
  },
  worstCase: {
    sheetName: "Worst Case",
    invoiceValue: 13873125,
    baseCost: 11756885.59322034, // Formula: =B4/1.18
    gst: 2116239.40677966,        // Formula: =B4-B2
    quarters: 20,
    securityDepositRate: 0.1,
    securityDepositAmount: 1387312.5, // Formula: =B6*B4
    ptpq: 67,
    rentalRateQuarterly: 929499.375,  // Formula: =B7/1000*B4
    rentalRebateQuarterly: 105811.970338983, // Formula: =B3/B5
    buyoutRate: 0.1,
    buyoutAmount: 1387312.5,          // Formula: =B10*B4
    netCashflowQ1: -11662125.095338983, // Formula: =SUM(E4:I4)
    netCashflowQ2toQ19: 823687.404661017, // Formula: =SUM(E5:I5)
    netCashflowQ20: 823687.404661017,    // Formula: =SUM(E23:I23)
  }
};

function runAudit() {
  console.log("===============================================================================");
  console.log("       LIVE AUDIT: 'Loan vs lease_5Y.xlsx' vs BESStimate Codebase Logic        ");
  console.log("===============================================================================\n");

  const results: any[] = [];

  for (const [key, expected] of Object.entries(EXCEL_DATA)) {
    console.log(`>>> Auditing Scenario: ${expected.sheetName} (PTPQ = ${expected.ptpq})`);
    
    // 1. Run calculateLease from src/lib/shared/lease-calc.ts
    const lease = calculateLease({
      invoiceValue: expected.invoiceValue,
      ptpq: expected.ptpq,
      gstRate: 0.18,
      termQuarters: expected.quarters,
      depositPct: expected.securityDepositRate,
      buyoutPct: expected.buyoutRate,
      rebateClaimable: true,
    });

    // 2. Run calculateLeaseEmiFromB4 from src/lib/shared/bess-financing.ts
    const breakdown = calculateLeaseEmiFromB4(expected.invoiceValue, 0.2516, expected.ptpq, 0.18);

    const checks = [
      {
        metric: "Base Cost (Ex-GST, B2)",
        excelFormula: "=B4/1.18",
        excelVal: expected.baseCost,
        codebaseVal: lease.baseCost,
        tolerance: 0.01,
      },
      {
        metric: "GST Amount (B3)",
        excelFormula: "=B4-B2",
        excelVal: expected.gst,
        codebaseVal: lease.gst,
        tolerance: 0.01,
      },
      {
        metric: "Gross Quarterly Rent (B8)",
        excelFormula: "=B7/1000*B4",
        excelVal: expected.rentalRateQuarterly,
        codebaseVal: lease.inGst.grossQuarterlyRent,
        tolerance: 0.01,
      },
      {
        metric: "Quarterly GST Rebate (B9)",
        excelFormula: "=B3/B5",
        excelVal: expected.rentalRebateQuarterly,
        codebaseVal: lease.inGst.rebatePerQuarter,
        tolerance: 0.01,
      },
      {
        metric: "Net Quarterly Cost (Cashflows!J5:J23)",
        excelFormula: "=Rental - Rebate (G4-H4)",
        excelVal: expected.netCashflowQ2toQ19,
        codebaseVal: lease.inGst.netQuarterlyCost,
        tolerance: 0.01,
      },
      {
        metric: "Security Deposit (Cashflows!F4)",
        excelFormula: "=B6*B4 (10%)",
        excelVal: expected.securityDepositAmount,
        codebaseVal: lease.inGst.deposit,
        tolerance: 0.01,
      },
      {
        metric: "Buyout Amount (Cashflows!I23)",
        excelFormula: "=B10*B4 (10%)",
        excelVal: expected.buyoutAmount,
        codebaseVal: lease.inGst.buyout,
        tolerance: 0.01,
      },
      {
        metric: "Q1 Net Cashflow (Lessor View)",
        excelFormula: "=-B4 + Deposit + Rental - Rebate",
        excelVal: expected.netCashflowQ1,
        codebaseVal: -expected.invoiceValue + lease.inGst.deposit + lease.inGst.grossQuarterlyRent - lease.inGst.rebatePerQuarter,
        tolerance: 0.01,
      },
      {
        metric: "Net Monthly Lease EMI (Codebase)",
        excelFormula: "Net Quarterly / 3 (Implicit)",
        excelVal: expected.netCashflowQ2toQ19 / 3,
        codebaseVal: lease.inGst.netMonthlyCost,
        tolerance: 0.01,
      },
    ];

    for (const c of checks) {
      const diff = Math.abs(c.excelVal - c.codebaseVal);
      const pass = diff <= c.tolerance;
      console.log(
        `  [${pass ? "PASS" : "FAIL"}] ${c.metric.padEnd(35)} | Excel: ${c.excelVal.toFixed(2).padStart(14)} | Code: ${c.codebaseVal.toFixed(2).padStart(14)} | Diff: ${diff.toExponential(2)}`
      );
      results.push({ scenario: expected.sheetName, ...c, pass, diff });
    }
    console.log("");
  }

  const allPassed = results.every(r => r.pass);
  console.log("===============================================================================");
  console.log(`AUDIT VERDICT: ${allPassed ? "ALL 18 CHECKS PASSED (100% MATHEMATICAL PARITY)" : "FAILURES DETECTED"}`);
  console.log("===============================================================================");
}

runAudit();
