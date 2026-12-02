// ============================================================
// Unit Tests for Pure leaseCalc Engine
// Tests all specification test cases with ±1 rupee tolerance.
// ============================================================

import assert from "node:assert";
import { test, describe } from "node:test";
import { calculateLease, validateLeaseInputs } from "../lease-calc";

function isWithinTolerance(actual: number, expected: number, tolerance: number = 1): boolean {
  return Math.abs(Math.round(actual) - expected) <= tolerance;
}

describe("leaseCalc Engine - Authoritative Specifications", () => {
  describe("Test Case 1: Invoice ₹1,38,73,125 (Azad BESS + Solar baseline)", () => {
    const invoice = 13873125;
    const term = 20;
    const gstRate = 0.18;
    const depositPct = 0.10;
    const buyoutPct = 0.10;

    test("PTPQ 62 (Best Case)", () => {
      const res = calculateLease({
        invoiceValue: invoice,
        ptpq: 62,
        gstRate,
        termQuarters: term,
        depositPct,
        buyoutPct,
        rebateClaimable: true,
      });

      // Base Cost & GST
      assert.ok(isWithinTolerance(res.baseCost, 11756886), `Base cost expected 11756886, got ${Math.round(res.baseCost)}`);
      assert.ok(isWithinTolerance(res.gst, 2116239), `GST expected 2116239, got ${Math.round(res.gst)}`);

      // Ex-GST Metrics
      assert.ok(isWithinTolerance(res.exGst.grossQuarterlyRent, 728927), `Ex-GST quarterly rent expected 728927, got ${Math.round(res.exGst.grossQuarterlyRent)}`);
      assert.ok(isWithinTolerance(res.exGst.grossMonthlyRent, 242976), `Ex-GST monthly rent expected 242976, got ${Math.round(res.exGst.grossMonthlyRent)}`);
      assert.ok(isWithinTolerance(res.exGst.deposit, 1175689), `Ex-GST deposit expected 1175689, got ${Math.round(res.exGst.deposit)}`);
      assert.ok(isWithinTolerance(res.exGst.buyout, 1175689), `Ex-GST buyout expected 1175689, got ${Math.round(res.exGst.buyout)}`);

      // In-GST Metrics
      assert.ok(isWithinTolerance(res.inGst.grossQuarterlyRent, 860134), `In-GST gross quarterly rent expected 860134, got ${Math.round(res.inGst.grossQuarterlyRent)}`);
      assert.ok(isWithinTolerance(res.inGst.rebatePerQuarter, 105812), `Rebate per quarter expected 105812, got ${Math.round(res.inGst.rebatePerQuarter)}`);
      assert.ok(isWithinTolerance(res.inGst.netQuarterlyCost, 754322), `In-GST net quarterly cost expected 754322, got ${Math.round(res.inGst.netQuarterlyCost)}`);
      assert.ok(isWithinTolerance(res.inGst.netMonthlyCost, 251441), `In-GST net monthly cost expected 251441, got ${Math.round(res.inGst.netMonthlyCost)}`);
      assert.ok(isWithinTolerance(res.inGst.deposit, 1387312), `In-GST deposit expected 1387312, got ${Math.round(res.inGst.deposit)}`);
      assert.ok(isWithinTolerance(res.inGst.buyout, 1387312), `In-GST buyout expected 1387312, got ${Math.round(res.inGst.buyout)}`);

      // Difference
      assert.ok(isWithinTolerance(res.difference.netQuarterlyCost, 25394, 2), `Difference in net quarterly expected +25394, got ${Math.round(res.difference.netQuarterlyCost)}`);
      assert.strictEqual(res.breakEvenPtpq, 50, "Break-even PTPQ must equal 1000/20 = 50");
    });

    test("PTPQ 67 (Worst Case)", () => {
      const res = calculateLease({
        invoiceValue: invoice,
        ptpq: 67,
        gstRate,
        termQuarters: term,
        depositPct,
        buyoutPct,
        rebateClaimable: true,
      });

      // Ex-GST Metrics
      assert.ok(isWithinTolerance(res.exGst.grossQuarterlyRent, 787711), `Ex-GST quarterly rent expected 787711, got ${Math.round(res.exGst.grossQuarterlyRent)}`);
      assert.ok(isWithinTolerance(res.exGst.grossMonthlyRent, 262570), `Ex-GST monthly rent expected 262570, got ${Math.round(res.exGst.grossMonthlyRent)}`);

      // In-GST Metrics
      assert.ok(isWithinTolerance(res.inGst.grossQuarterlyRent, 929499), `In-GST gross quarterly rent expected 929499, got ${Math.round(res.inGst.grossQuarterlyRent)}`);
      assert.ok(isWithinTolerance(res.inGst.rebatePerQuarter, 105812), `Rebate per quarter expected 105812, got ${Math.round(res.inGst.rebatePerQuarter)}`);
      assert.ok(isWithinTolerance(res.inGst.netQuarterlyCost, 823687), `In-GST net quarterly cost expected 823687, got ${Math.round(res.inGst.netQuarterlyCost)}`);
      assert.ok(isWithinTolerance(res.inGst.netMonthlyCost, 274562), `In-GST net monthly cost expected 274562, got ${Math.round(res.inGst.netMonthlyCost)}`);

      // Difference
      assert.ok(isWithinTolerance(res.difference.netQuarterlyCost, 35976, 2), `Difference in net quarterly expected +35976, got ${Math.round(res.difference.netQuarterlyCost)}`);
    });
  });

  describe("Test Case 2: Invoice ₹1,54,66,125 (Azad BESS + Solar + Fixed EMS)", () => {
    test("PTPQ 62", () => {
      const res = calculateLease({
        invoiceValue: 15466125,
        ptpq: 62,
        gstRate: 0.18,
        termQuarters: 20,
        rebateClaimable: true,
      });

      assert.ok(isWithinTolerance(res.inGst.rebatePerQuarter, 117962), `Rebate expected 117962, got ${Math.round(res.inGst.rebatePerQuarter)}`);
      assert.ok(isWithinTolerance(res.inGst.grossQuarterlyRent, 958900), `Gross quarterly expected 958900, got ${Math.round(res.inGst.grossQuarterlyRent)}`);
      assert.ok(isWithinTolerance(res.inGst.netQuarterlyCost, 840938), `Net quarterly expected 840938, got ${Math.round(res.inGst.netQuarterlyCost)}`);
      assert.ok(isWithinTolerance(res.inGst.netMonthlyCost, 280313), `Net monthly expected 280313, got ${Math.round(res.inGst.netMonthlyCost)}`);
    });
  });

  describe("Test Case 3: Mathematical Break-Even at PTPQ 50", () => {
    test("PTPQ = 50, Term = 20 quarters with rebate claimable yields exactly 0 difference", () => {
      const res = calculateLease({
        invoiceValue: 10000000,
        ptpq: 50,
        termQuarters: 20,
        rebateClaimable: true,
      });

      // Difference in net quarterly cost must strictly be 0
      assert.ok(Math.abs(res.difference.netQuarterlyCost) < 0.0001, `Difference should be 0, got ${res.difference.netQuarterlyCost}`);
      assert.ok(Math.abs(res.difference.netMonthlyCost) < 0.0001, `Monthly difference should be 0, got ${res.difference.netMonthlyCost}`);
    });
  });

  describe("Validation & Constraints", () => {
    test("Throws error on invalid inputs", () => {
      assert.throws(() => calculateLease({ invoiceValue: 0, ptpq: 62 }), /greater than 0/);
      assert.throws(() => calculateLease({ invoiceValue: 1000, ptpq: -5 }), /non-negative/);
      assert.throws(() => calculateLease({ invoiceValue: 1000, ptpq: 62, termQuarters: 0 }), /integer >= 1/);
      assert.throws(() => calculateLease({ invoiceValue: 1000, ptpq: 62, termQuarters: 4.5 }), /integer >= 1/);
    });

    test("validateLeaseInputs returns clear error messages without throwing", () => {
      const errors = validateLeaseInputs({ invoiceValue: -100, ptpq: -10 });
      assert.strictEqual(errors.length, 2);
    });
  });
});
