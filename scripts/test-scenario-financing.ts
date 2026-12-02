import test from "node:test";
import assert from "node:assert/strict";
import { calculateCustomerFinancing } from "../src/lib/shared/bess-financing";
import { evaluateAllScenarios } from "../src/lib/engine/scenarios";

test("Financing calculation scales dynamically with Scenario Sizing", () => {
  const dummySurvey: any = {
    electrical: { sanctionedLoadKw: 200, contractDemandKva: 250, transformerKva: 500, powerFactor: 0.95 },
    dgSets: [{ kvaRating: 250, powerFactor: 0.8, litresPerHour: 40, avgRunHoursDay: 2, dieselCostPerLitre: 96 }],
    solar: { kwpInstalled: 0, proposedKwp: 200 },
    bills: [{ billAmount: 280000, unitsKwh: 35000 }],
    tariff: { energyChargePerKwh: 8.5, demandChargePerKvaMonth: 400 },
    loads: [{ name: "Main Campus", peakKw: 180, avgKw: 120, dailyHours: 12 }],
    criticalLoads: [{ name: "Critical Labs", peakKw: 45, avgKw: 35, dailyHours: 24, priority: "critical" }],
  };

  const scenarios = evaluateAllScenarios(dummySurvey);
  const sc01 = scenarios.find((s) => s.id === "SC-01"); // 60 kWh
  const sc09 = scenarios.find((s) => s.id === "SC-09"); // 1440 kWh or 960 kWh

  assert.ok(sc01, "SC-01 must exist");
  assert.ok(sc09, "SC-09 must exist");

  // Baseline energy bills
  const elec = 280000;
  const diesel = 40 * 2 * 96 * 30; // 2,30,400 => total = 5,10,400

  // 1. SC-01 (Small Outage Backup, no solar)
  const sc01Financing = calculateCustomerFinancing({
    bessKwh: sc01.energyKwh,
    solarKwp: 0,
    currentMonthlyElectricityBill: elec,
    currentMonthlyDieselSpend: diesel,
    bessCostPerKwhOverride: 18000,
  });

  // 2. SC-09 (Campus Strategic Energy, includes solar)
  const sc09Financing = calculateCustomerFinancing({
    bessKwh: sc09.energyKwh,
    solarKwp: 200,
    currentMonthlyElectricityBill: elec,
    currentMonthlyDieselSpend: diesel,
    bessCostPerKwhOverride: 18000,
  });

  // Check SC-01 vs SC-09 values differ monotonically (bessCost includes 18% GST)
  assert.equal(sc01Financing.bessCost, Math.round(sc01.energyKwh * 18000 * 1.18));
  assert.equal(sc09Financing.bessCost, Math.round(sc09.energyKwh * 18000 * 1.18));
  assert.ok(sc09Financing.totalProjectCost > sc01Financing.totalProjectCost);
  assert.ok(sc09Financing.monthlyEmi > sc01Financing.monthlyEmi);

  // SC-01 must be affordable (EMI is small)
  assert.equal(sc01Financing.testA.isAffordable, true);

  console.log(`SC-01 (${sc01.energyKwh} kWh) Project Cost: ₹${sc01Financing.totalProjectCostLakhs}L, EMI: ₹${sc01Financing.monthlyEmi.toLocaleString("en-IN")}, Affordable: ${sc01Financing.testA.isAffordable}`);
  console.log(`SC-09 (${sc09.energyKwh} kWh) Project Cost: ₹${sc09Financing.totalProjectCostLakhs}L, EMI: ₹${sc09Financing.monthlyEmi.toLocaleString("en-IN")}, Affordable: ${sc09Financing.testA.isAffordable}`);
});
