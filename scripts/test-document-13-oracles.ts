import assert from "node:assert";
import test from "node:test";
import {
  calculateClampedCommercialDischarge,
  calculateAutonomyAfterDischarge,
  simulateMultiDayOutageRecovery,
  computeOptionEnergyAccounting,
  calculateValueStreams,
} from "../src/lib/engine";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/assumptions";

test("Document 13: Closed-Form Test Oracles & Dynamic Dispatch Verification", async (t) => {
  // =========================================================================
  // Oracle Test 1: Auxiliary-Aware Dynamic Reserve Clamping
  // =========================================================================
  await t.test("Oracle 1: Auxiliary-aware 15-minute reserve clamping satisfies exact physical energy balance", () => {
    // Input conditions:
    // E_stored[0] = 270.000 kWh DC
    // E_reserve_floor = 269.000 kWh DC (1.000 kWh DC margin)
    // dt = 0.25 h (15 min)
    // P_aux,DC = 0.328 kW DC
    // eta_dis = sqrt(0.92) ≈ 0.9591663
    // Requested commercial shaving power = 100.0 kW AC
    const interval1 = calculateClampedCommercialDischarge({
      storedEnergyDcKwh: 270.000,
      reserveFloorDcKwh: 269.000,
      intervalHours: 0.25,
      auxPowerDcKw: 0.328,
      dischargeEfficiency: Math.sqrt(0.92),
      requestedPowerAcKw: 100.0,
      pcsRatedPowerAcKw: 100.0,
    });

    // Derivations:
    // Aux DC = 0.328 * 0.25 = 0.082 kWh DC
    // Available DC = 1.000 - 0.082 = 0.918 kWh DC
    // Max commercial AC power = (0.918 / 0.25) * sqrt(0.92) = 3.672 * 0.9591663 = 3.5220 kW AC
    assert.strictEqual(
      Number(interval1.allowedDischargeKw.toFixed(2)),
      3.52,
      `Clamped discharge power must be 3.52 kW AC, got ${interval1.allowedDischargeKw}`
    );
    assert.strictEqual(
      Number(interval1.auxConsumptionDcKwh.toFixed(3)),
      0.082,
      `Auxiliary consumption over 15 min must be 0.082 kWh DC`
    );
    assert.strictEqual(
      Number(interval1.commercialDrawnDcKwh.toFixed(3)),
      0.918,
      `Commercial DC draw must be 0.918 kWh DC`
    );
    assert.strictEqual(
      Number(interval1.totalDrawnDcKwh.toFixed(3)),
      1.000,
      `Total DC drawn must be 1.000 kWh DC (0.918 comm + 0.082 aux)`
    );
    assert.strictEqual(
      Number(interval1.endStoredDcKwh.toFixed(3)),
      269.000,
      `Ending stored DC energy must reach exact reserve floor of 269.000 kWh DC`
    );
    assert.strictEqual(
      interval1.isClampedByReserve,
      true,
      `Interval 1 must be flagged as clamped by reserve`
    );

    // Subsequent Interval (t = 2): Headroom is now 0.000 kWh DC
    const interval2 = calculateClampedCommercialDischarge({
      storedEnergyDcKwh: interval1.endStoredDcKwh,
      reserveFloorDcKwh: 269.000,
      intervalHours: 0.25,
      auxPowerDcKw: 0.328,
      dischargeEfficiency: Math.sqrt(0.92),
      requestedPowerAcKw: 100.0,
      pcsRatedPowerAcKw: 100.0,
    });

    assert.strictEqual(
      Number(interval2.allowedDischargeKw.toFixed(2)),
      0.00,
      `Interval 2 discharge must be completely clamped to 0.00 kW AC`
    );
    assert.strictEqual(
      interval2.isClampedByReserve,
      true,
      `Interval 2 must be flagged as clamped by reserve`
    );
  });

  // =========================================================================
  // Oracle Test 2: Consistent EOL Autonomy (Fixed Commercial Work)
  // =========================================================================
  await t.test("Oracle 2: EOL autonomy after fixed 177.40 kWh AC commercial work is 1.29h (installed) and 1.24h (target)", () => {
    // 2A: 418 kWh Installed Basis at Year 10 (SOH = 0.80, DoD = 0.90, RTE = 92%)
    // Deliverable AC = 418 * 0.90 * 0.80 * sqrt(0.92) = 288.67 kWh AC
    // Remaining AC = 288.67 - 177.40 = 111.27 kWh AC
    // Autonomy at 86 kW = 111.27 / 86 = 1.2938h ≈ 1.29 Hours
    const installedEol = calculateAutonomyAfterDischarge({
      nominalCapacityKwh: 418.0,
      dodPercent: 90,
      sohPercent: 80,
      roundTripEfficiencyPercent: 92,
      criticalLoadAcKw: 86.0,
      dischargedWorkAcKwh: 177.40,
    });

    assert.ok(
      Math.abs(installedEol.deliverableAcKwh - 288.67) <= 0.05,
      `Installed deliverable AC at EOL should be 288.67 kWh AC, got ${installedEol.deliverableAcKwh}`
    );
    assert.ok(
      Math.abs(installedEol.remainingAcKwh - 111.27) <= 0.05,
      `Remaining deliverable AC should be 111.27 kWh AC, got ${installedEol.remainingAcKwh}`
    );
    assert.strictEqual(
      installedEol.autonomyHours,
      1.29,
      `Installed basis EOL autonomy must be strictly 1.29 hours, got ${installedEol.autonomyHours}`
    );

    // 2B: 411 kWh Sizing Target Basis at Year 10 (SOH = 0.80, DoD = 0.90, RTE = 92%)
    // Deliverable AC = 411 * 0.90 * 0.80 * sqrt(0.92) = 283.84 kWh AC
    // Remaining AC = 283.84 - 177.40 = 106.44 kWh AC
    // Autonomy at 86 kW = 106.44 / 86 = 1.2377h ≈ 1.24 Hours
    const targetEol = calculateAutonomyAfterDischarge({
      nominalCapacityKwh: 411.0,
      dodPercent: 90,
      sohPercent: 80,
      roundTripEfficiencyPercent: 92,
      criticalLoadAcKw: 86.0,
      dischargedWorkAcKwh: 177.40,
    });

    assert.ok(
      Math.abs(targetEol.deliverableAcKwh - 283.84) <= 0.05,
      `Target deliverable AC at EOL should be 283.84 kWh AC, got ${targetEol.deliverableAcKwh}`
    );
    assert.ok(
      Math.abs(targetEol.remainingAcKwh - 106.44) <= 0.05,
      `Target remaining deliverable AC should be 106.44 kWh AC, got ${targetEol.remainingAcKwh}`
    );
    assert.strictEqual(
      targetEol.autonomyHours,
      1.24,
      `Target basis EOL autonomy must be strictly 1.24 hours, got ${targetEol.autonomyHours}`
    );
  });

  // =========================================================================
  // Oracle Test 3: Consistent BOL Autonomy (50% Installed Energy Discharge)
  // =========================================================================
  await t.test("Oracle 3: BOL autonomy after 50% energy discharge is strictly 2.10h (installed) and 2.06h (target)", () => {
    // 3A: 418 kWh Installed Basis at BOL (SOH = 1.00, DoD = 0.90, RTE = 92%)
    // Deliverable AC = 418 * 0.90 * sqrt(0.92) = 360.84 kWh AC
    // 50% Discharged = 180.42 kWh AC
    // Remaining = 180.42 kWh AC
    // Autonomy at 86 kW = 180.42 / 86 = 2.0979h ≈ 2.10 Hours (NOT 2.13 hours!)
    const installedBol = calculateAutonomyAfterDischarge({
      nominalCapacityKwh: 418.0,
      dodPercent: 90,
      sohPercent: 100,
      roundTripEfficiencyPercent: 92,
      criticalLoadAcKw: 86.0,
      dischargedEnergyFraction: 0.50,
    });

    assert.ok(
      Math.abs(installedBol.deliverableAcKwh - 360.84) <= 0.05,
      `Installed BOL deliverable AC should be 360.84 kWh AC, got ${installedBol.deliverableAcKwh}`
    );
    assert.ok(
      Math.abs(installedBol.remainingAcKwh - 180.42) <= 0.05,
      `Installed BOL remaining AC should be 180.42 kWh AC, got ${installedBol.remainingAcKwh}`
    );
    assert.strictEqual(
      installedBol.autonomyHours,
      2.10,
      `Installed basis BOL autonomy must be strictly 2.10 hours (Audit Correction: NOT 2.13h)`
    );

    // 3B: 411 kWh Target Basis at BOL (SOH = 1.00, DoD = 0.90, RTE = 92%)
    // Deliverable AC = 411 * 0.90 * sqrt(0.92) = 354.80 kWh AC
    // 50% Discharged = 177.40 kWh AC
    // Remaining = 177.40 kWh AC
    // Autonomy at 86 kW = 177.40 / 86 = 2.0628h ≈ 2.06 Hours
    const targetBol = calculateAutonomyAfterDischarge({
      nominalCapacityKwh: 411.0,
      dodPercent: 90,
      sohPercent: 100,
      roundTripEfficiencyPercent: 92,
      criticalLoadAcKw: 86.0,
      dischargedEnergyFraction: 0.50,
    });

    assert.ok(
      Math.abs(targetBol.deliverableAcKwh - 354.80) <= 0.05,
      `Target BOL deliverable AC should be 354.80 kWh AC, got ${targetBol.deliverableAcKwh}`
    );
    assert.ok(
      Math.abs(targetBol.remainingAcKwh - 177.40) <= 0.05,
      `Target BOL remaining AC should be 177.40 kWh AC, got ${targetBol.remainingAcKwh}`
    );
    assert.strictEqual(
      targetBol.autonomyHours,
      2.06,
      `Target basis BOL autonomy must be strictly 2.06 hours, got ${targetBol.autonomyHours}`
    );
  });

  // =========================================================================
  // Oracle Test 4: Physical Multi-Day Outage Recovery & Boundary-Separated Efficiency
  // =========================================================================
  await t.test("Oracle 4: Multi-day outage recovery correctly separates pure BESS RTE (92.000%) from station ratio (91.66%)", () => {
    // 418 kWh installed, 90% DoD, 2.5h blackout at 86 kW AC + 0.328 kW DC aux, 2 nights recharge at 25 kW AC
    const recovery = simulateMultiDayOutageRecovery({
      installedCapacityDcKwh: 418.00,
      dodPercent: 90,
      outageDurationHours: 2.5,
      criticalLoadAcKw: 86.0,
      auxPowerDcKw: 0.328,
      rechargeWindowHoursPerNight: 5.0,
      chargerPowerAcKw: 25.0,
      roundTripEfficiencyPercent: 92,
    });

    // Inviolable floor: 418 * 0.10 = 41.80 kWh DC
    assert.strictEqual(
      recovery.lowerCutoffLimitDcKwh,
      41.80,
      `Lower cutoff floor must be 41.80 kWh DC`
    );

    // Stored DC after outage: 418.000 - 224.972 = 193.028 kWh DC
    assert.ok(
      Math.abs(recovery.postOutageStoredDcKwh - 193.028) <= 0.05,
      `Post-outage stored DC energy must be ~193.028 kWh DC, got ${recovery.postOutageStoredDcKwh}`
    );
    assert.ok(
      recovery.postOutageStoredDcKwh > recovery.lowerCutoffLimitDcKwh,
      `Storage must remain strictly above lower cutoff limit`
    );
    assert.strictEqual(
      recovery.unservedEnergyAcKwh,
      0.00,
      `Unserved critical energy must be strictly 0.00 kWh AC`
    );

    // Night 1 storage: 193.028 + 119.896 = 312.924 kWh DC
    assert.ok(
      Math.abs(recovery.night1StoredDcKwh - 312.924) <= 0.05,
      `Night 1 stored DC energy must be ~312.924 kWh DC, got ${recovery.night1StoredDcKwh}`
    );

    // Night 2 recharge hours: 4.382 hours (4h 23m)
    assert.ok(
      Math.abs(recovery.night2RestorationHours - 4.382) <= 0.01,
      `Night 2 recharge duration must be 4.382 hours, got ${recovery.night2RestorationHours}`
    );

    // Total restoration hours: 5.0 + 4.382 = 9.382 hours
    assert.ok(
      Math.abs(recovery.totalRestorationHours - 9.382) <= 0.01,
      `Total restoration hours must be 9.382 hours, got ${recovery.totalRestorationHours}`
    );

    // Boundary A: Pure BESS Equipment Round Trip Efficiency = 92.000%
    assert.ok(
      Math.abs(recovery.pureBessRte - 0.9200) <= 0.0001,
      `Pure BESS RTE must be exactly 0.9200 (92.000%), got ${recovery.pureBessRte}`
    );

    // Boundary B: Station Utilization Ratio = 91.66%
    assert.ok(
      Math.abs(recovery.stationUtilizationRatio - 0.9166) <= 0.0002,
      `Station utilization ratio must be ~0.9166 (91.66%), got ${recovery.stationUtilizationRatio}`
    );
  });

  // =========================================================================
  // Oracle Test 5: Zero-Solar Monsoon Baseline & Dynamic Accounting Integration
  // =========================================================================
  await t.test("Oracle 5: Zero-solar monsoon baseline produces 0.00 kWh export/savings without 84.95 fallback", () => {
    // 5A: Dynamic energy accounting with 0 solar surplus
    const accounting = computeOptionEnergyAccounting(
      "recommended",
      87,
      411,
      410.947,
      258,
      0.90,
      Math.sqrt(0.92),
      0.80,
      1.0,
      10,
      {
        solarSurplusAcKwh: 0,
        auxiliaryStandbyKw: 0.328,
        importTariffRate: 8.20,
        annualOutageAcThroughputKwh: 0,
      }
    );

    assert.strictEqual(
      accounting.dailyDispatch?.solarSurplusAcKwh,
      0,
      `Solar surplus AC must be strictly 0.00 kWh, no 84.95 fallback`
    );
    assert.strictEqual(
      accounting.dailyDispatch?.solarStoredDcKwh,
      0,
      `Solar stored DC must be strictly 0.00 kWh`
    );
    assert.strictEqual(
      accounting.bolAutonomy50PctDischargeHours,
      2.10,
      `Accounting bolAutonomy50PctDischargeHours must be strictly 2.10h`
    );
    assert.strictEqual(
      accounting.eolAutonomyFixedWorkInstalledHours,
      1.29,
      `Accounting eolAutonomyFixedWorkInstalledHours must be strictly 1.29h`
    );
    assert.strictEqual(
      accounting.eolAutonomyFixedWorkTargetHours,
      1.24,
      `Accounting eolAutonomyFixedWorkTargetHours must be strictly 1.24h`
    );

    // 5B: Value streams with 0 solar array
    const valueStreams = calculateValueStreams(
      [],
      [],
      [],
      { energyChargePerKwh: 8.20 } as any,
      { kwpInstalled: 0 } as any,
      [],
      [{ objective: "solar_shift", priorityRank: 1 } as any],
      411,
      DEFAULT_ASSUMPTIONS
    );

    assert.strictEqual(
      valueStreams.solarShiftSavings,
      0,
      `Solar savings must be strictly ₹0 when no solar array is installed`
    );
  });
});
