# BESStimate Formula Quick Reference

**For:** Developers implementing calculations  
**Version:** 3.0  
**Date:** October 20, 2026

---

## 🚨 Critical Rules — READ FIRST

### 1. **ALWAYS validate physics before calculation**

```typescript
import { validatePhysicalAssumptions } from '@/lib/engine';

// At the start of ANY calculation function:
validatePhysicalAssumptions(assumptions);
```

### 2. **NEVER use negative fallbacks silently**

```typescript
// ❌ WRONG — Silent negative
const dodDecimal = assumptions.dodPercent / 100;

// ✅ CORRECT — Floor with explicit fallback
const dodDecimal = Math.max(0.01, assumptions.dodPercent / 100);
```

### 3. **ALWAYS use unrounded values in financial calculations**

```typescript
// ❌ WRONG — Rounding too early
const deltaKva = Number((sBefore - sAfter).toFixed(2));
const savings = deltaKva * demandRate * 12;

// ✅ CORRECT — Keep precision, round only for display
const deltaKvaRaw = Math.max(0, sBefore - sAfter);
const savings = deltaKvaRaw * demandRate * 12; // Use unrounded
const deltaKvaDisplay = Number(deltaKvaRaw.toFixed(2)); // For UI only
```

### 4. **ALWAYS separate AC and DC energy**

```typescript
// ❌ WRONG — Ambiguous energy
const usableEnergy = nominalKwh * dod;

// ✅ CORRECT — Explicit boundaries
const usableDcBol = nominalKwh * dodDecimal;
const usableDcEol = nominalKwh * dodDecimal * eolSoHDecimal;
const deliverableAcEol = nominalKwh * dodDecimal * dischargeEff * eolSoHDecimal;
```

---

## ⚡ Quick Formula Lookup

### Energy Capacity

```typescript
// Derating factor (composite)
const k_derate = dodDecimal * dischargeEfficiency * eolSoHDecimal;
// Default: 0.90 × 0.9592 × 0.80 = 0.6906

// Required nominal capacity for target duration
const E_nom = Math.ceil((P_critical * T_target) / k_derate);

// Usable energy boundaries
const E_usable_DC_BOL = E_nom * dodDecimal;
const E_usable_DC_EOL = E_nom * dodDecimal * eolSoHDecimal;
const E_deliverable_AC_EOL = E_nom * dodDecimal * dischargeEff * eolSoHDecimal;
```

### Power & Discharge

```typescript
// DC discharge rate with auxiliary
const P_DC_draw = (P_critical_AC / dischargeEff) + P_aux_DC;
// Example: (86 / 0.9592) + 0.328 = 89.99 kW

// C-rate constraint (dual: energy + power)
const E_nom_energy = (P_DC_draw * T_target) / (dodDecimal * eolSoHDecimal);
const E_nom_Crate = P_DC_draw / maxCRate;
const E_nom_required = Math.max(E_nom_energy, E_nom_Crate);
```

### Autonomy

```typescript
// Remaining autonomy after discharge
const T_autonomy = (E_stored_DC_end - E_reserve_floor_DC) / P_DC_draw;

// EOL compliance check
const isCompliant = T_autonomy_EOL >= (T_target - 0.02); // 1.2 min tolerance
```

### Value Streams

```typescript
// DG fuel (proportional — known limitation)
const R_displacement = Math.min(1.0, E_BESS_displaced / E_DG_baseline);
const L_saved_daily = L_baseline_daily * R_displacement;

// Peak shaving (P-Q decomposition)
const P_before = S_before * sitePf;
const Q_before = Math.sqrt(Math.max(0, S_before**2 - P_before**2));
const P_after = Math.max(0, P_before - P_shave);
const Q_after = Q_before; // Unity PF PCS
const S_after = Math.sqrt(P_after**2 + Q_after**2);
const deltaKvaRaw = Math.max(0, S_before - S_after); // UNROUNDED

// ToD arbitrage
const cost_charge = tariff_offpeak / rteDecimal;
const spread_net = tariff_peak - cost_charge;
const savings_annual = E_usable_AC * spread_net * days * cycles;

// Solar shifting
const benefit_net = (import_rate * rteDecimal) - export_rate;
const savings_annual = E_solar_stored_daily * benefit_net * 365;
```

### Financial

```typescript
// CAPEX (decoupled battery & PCS)
const storage_ex = E_nom * cost_per_kWh;
const pcs_ex = P_rated * cost_per_kW;
const storage_gst = storage_ex * 0.18;
const pcs_gst = pcs_ex * 0.18;
const total_inc_gst = storage_ex + pcs_ex + storage_gst + pcs_gst;

// DCF Year t
const depreciation_t = WDV_{t-1} * 0.40;
const WDV_t = Math.max(0, WDV_{t-1} - depreciation_t);
const tax_shield_t = depreciation_t * corporate_tax_rate;
const CF_t = (savings_t - om_t) * (1 - corporate_tax_rate) + tax_shield_t;
```

---

## 🛡️ Error Validation Checklist

### Before Calculation

```typescript
// 1. Validate physics
validatePhysicalAssumptions(assumptions);

// 2. Check inputs are non-negative
if (loadKw <= 0 || durationHours <= 0) {
  return 0; // or throw validation error
}

// 3. Floor critical values
const dodDecimal = Math.max(0.01, dodPct / 100);
const rteDecimal = Math.max(0.01, rtePct / 100);
const eolSoHDecimal = Math.max(0.01, eolPct / 100);

// 4. Prevent division by zero
const intervalHours = Math.max(0.0001, input.intervalHours);
const maxCRate = Math.max(0.1, assumptions.maxCRate ?? 0.5);
```

### During Calculation

```typescript
// 1. Floor negative energy/power
const headroom = Math.max(0, stored - reserve);
const available = Math.max(0, headroom - auxiliary);

// 2. Cap ratios at 1.0
const displacementRatio = Math.min(1.0, displaced / baseline);

// 3. Prevent negative sqrt
const Q = Math.sqrt(Math.max(0, S**2 - P**2));

// 4. Handle zero denominator
const autonomy = dcDrawRate > 0 ? stored / dcDrawRate : 0;
```

### After Calculation

```typescript
// 1. Round to precision standard
const energyKwh = Number(rawEnergy.toFixed(2));
const powerKw = Number(rawPower.toFixed(2));
const efficiencyDecimal = Number(rawEff.toFixed(4));
const currencyRupees = Math.round(rawAmount);

// 2. Validate result ranges
if (energyKwh < 0 || energyKwh > 10000) {
  console.error('Energy out of expected range:', energyKwh);
}

// 3. Check EOL compliance
const isCompliant = autonomyEol >= (targetHours - 0.02);
if (!isCompliant) {
  console.warn(`EOL shortfall: ${targetHours - autonomyEol} hours`);
}
```

---

## 📏 Precision Standards

| Type | Decimals | Method | Example |
|------|----------|--------|---------|
| Energy (kWh) | 2 | `.toFixed(2)` → `Number()` | 369.90 |
| Power (kW) | 2 | `.toFixed(2)` → `Number()` | 86.33 |
| Efficiency | 4 | `.toFixed(4)` | 0.9592 |
| DC Rate | 6 | `.toFixed(6)` | 89.989198 |
| Currency (₹) | 0 | `Math.round()` | 81,37,434 |
| Percentage | 1 | `.toFixed(1)` | 25.1% |
| Hours | 2 | `.toFixed(2)` | 3.02 |
| EFC | 3 | `.toFixed(3)` | 0.469 |

---

## 🧪 Testing Template

```typescript
import { describe, it, expect } from 'vitest';

describe('YourCalculationFunction', () => {
  it('should handle zero inputs gracefully', () => {
    const result = yourFunction({ loadKw: 0, durationHours: 0 });
    expect(result).toBe(0);
  });

  it('should handle negative inputs with floor', () => {
    const result = yourFunction({ loadKw: -10, durationHours: 3 });
    expect(result).toBe(0);
  });

  it('should calculate correctly with typical inputs', () => {
    const result = yourFunction({ loadKw: 86, durationHours: 3 });
    expect(result).toBeCloseTo(374, 0); // ±1 kWh tolerance
  });

  it('should respect C-rate constraint', () => {
    const result = yourFunction({ 
      loadKw: 200, 
      durationHours: 1, 
      maxCRate: 0.5 
    });
    const minByEnergy = (200 * 1) / 0.6906; // 290 kWh
    const minByCRate = 200 / 0.5; // 400 kWh
    expect(result).toBeGreaterThanOrEqual(400);
  });

  it('should throw on invalid physics assumptions', () => {
    expect(() => {
      yourFunction({ 
        loadKw: 86, 
        durationHours: 3,
        assumptions: { roundTripEfficiency: 0 } 
      });
    }).toThrow('violates thermodynamics');
  });
});
```

---

## 🔍 Common Mistakes to Avoid

### ❌ Mistake 1: Using AC energy in DC calculation

```typescript
// ❌ WRONG
const required_DC = (AC_delivered * hours) / (dod * soh);

// ✅ CORRECT
const required_DC_withdrawal = AC_delivered / discharge_eff;
const required_nominal = required_DC_withdrawal / (dod * soh);
```

### ❌ Mistake 2: Forgetting auxiliary loads

```typescript
// ❌ WRONG
const discharge_rate = critical_kW / discharge_eff;

// ✅ CORRECT
const discharge_rate = (critical_kW / discharge_eff) + aux_kW;
```

### ❌ Mistake 3: Rounding too early in financial calculations

```typescript
// ❌ WRONG
const deltaKva = Number((sBefore - sAfter).toFixed(2));
const annualSavings = deltaKva * demandRate * 12;

// ✅ CORRECT
const deltaKvaRaw = Math.max(0, sBefore - sAfter);
const annualSavings = deltaKvaRaw * demandRate * 12;
const deltaKvaForDisplay = Number(deltaKvaRaw.toFixed(2));
```

### ❌ Mistake 4: Not checking for zero denominator

```typescript
// ❌ WRONG
const autonomy = stored / dcDrawRate;

// ✅ CORRECT
const autonomy = dcDrawRate > 0 ? stored / dcDrawRate : 0;
```

### ❌ Mistake 5: Silent negative values

```typescript
// ❌ WRONG
const headroom = stored - reserve;

// ✅ CORRECT
const headroom = Math.max(0, stored - reserve);
```

---

## 📚 Where to Find More

- **Full Specification:** `BESStimate_Engineering_Specification_v3.0.md`
- **Source Code:** `src/lib/engine/index.ts`, `src/lib/shared/bess-physics.ts`
- **Validation Report:** `CALCULATION_ENGINE_VALIDATION.md`
- **Test Data:** `BESStimate_Synthetic_University_Test_Data.json`

---

## 🆘 When in Doubt

1. **Check the error handling matrix** (Section 8 of v3.0 spec)
2. **Trace to source code** (line references in v3.0 spec)
3. **Run validation tests** (test coverage matrix in Section 9)
4. **Floor negative values** (`Math.max(0, ...)` or `Math.max(0.01, ...)`)
5. **Ask:** "What happens if this input is zero?"

---

**Last Updated:** October 20, 2026  
**Quick Ref Version:** 1.0

