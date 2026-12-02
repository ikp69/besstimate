# BESStimate Pricing Implementation Guide

**Last Updated:** October 21, 2026  
**Version:** 2.0 (Updated with 125kW/261kWh Template)

---

## 📐 How the Pricing Template Works

### Base Template (Reference Unit)
```
Power:   125 kW  (PCS/Inverter)
Energy:  261 kWh (Battery Pack)
Price:   ₹38.50 lakhs (Ex-GST, excluding freight)
```

This is the **reference configuration**, not a fixed package. The system scales from this base using per-unit costs.

---

## 🔢 Scaling Logic

### Per-Unit Cost Structure

```typescript
// From: src/lib/assumptions.ts
installedCostPerKwh: 8851,   // Battery: ₹8,851/kWh Ex-GST
installedCostPerKw: 12320,    // PCS:     ₹12,320/kW Ex-GST
```

### Calculation Formula

For ANY configuration (P kW, E kWh):

```typescript
// Battery Cost
Battery_Cost_Ex_GST = energyKwh × 8,851
Battery_GST (18%)   = Battery_Cost_Ex_GST × 0.18
Battery_Cost_Total  = Battery_Cost_Ex_GST + Battery_GST

// PCS Cost
PCS_Cost_Ex_GST = powerKw × 12,320
PCS_GST (5%)    = PCS_Cost_Ex_GST × 0.05
PCS_Cost_Total  = PCS_Cost_Ex_GST + PCS_GST

// Total System Cost
Total_Ex_GST  = Battery_Cost_Ex_GST + PCS_Cost_Ex_GST
Total_Inc_GST = Battery_Cost_Total + PCS_Cost_Total
```

**Implementation:** `src/lib/shared/bess-financials.ts` → `calculateBessCapex()`

---

## 🎯 How Sizing Recommendations Work

### Step 1: Load Analysis

The system analyzes:
- **Peak Load:** Maximum power demand
- **Sanctioned Load:** Licensed connection capacity
- **Contract Demand:** Billing demand (kVA converted to kW)
- **Critical Loads:** Essential loads for backup
- **Backup Duration:** Required hours of autonomy

### Step 2: Three-Tier Sizing Options

BESStimate generates **3 packages** for every survey:

#### **Package A: Essential (Minimum)**
```
Power Sizing:
  MIN(Critical_Load_kW, Contract_Demand_kW, Peak_Load_kW)
  
Energy Sizing:
  Based on: 
  - Critical backup duration (e.g., 2 hours)
  - 0% reserve margin (exact requirement)
  - C-rate floor: Power_kW / 0.5C
  
Example: 50kW critical × 2h → 100kW / 200kWh BESS
  Cost: ₹30.02 lakhs Ex-GST
```

#### **Package B: Optimised (Recommended)**
```
Power Sizing:
  Contract Demand + margin for cycling/arbitrage
  
Energy Sizing:
  Based on:
  - Backup duration (e.g., 2-3 hours)
  - 10% engineering reserve margin
  - Multi-objective: backup + peak shaving + ToD arbitrage
  - Contract Demand + 2h + 20% extension
  
Example: 100kW critical × 2.5h + reserves → 125kW / 261kWh BESS
  Cost: ₹38.50 lakhs Ex-GST ← MATCHES TEMPLATE!
```

#### **Package C: Independence (Extended)**
```
Power Sizing:
  Recommended × 1.20 (20% growth margin)
  
Energy Sizing:
  Based on:
  - Extended backup duration (e.g., 4+ hours)
  - 20% growth margin over Recommended
  - Contract Demand + 4h + 20% extension
  
Example: 120kW critical × 4h + reserves → 150kW / 400kWh BESS
  Cost: ₹60.06 lakhs Ex-GST
```

### Step 3: Scaling Examples

#### Small Facility (50kW Contract Demand)
```
Essential:      50kW / 100kWh  = ₹14.70 lakhs
Optimised:      65kW / 150kWh  = ₹21.30 lakhs
Independence:   80kW / 200kWh  = ₹27.58 lakhs
```

#### Medium Facility (100kW Contract Demand)
```
Essential:     100kW / 200kWh  = ₹30.02 lakhs
Optimised:     125kW / 261kWh  = ₹38.50 lakhs  ← Template!
Independence:  150kW / 320kWh  = ₹46.11 lakhs
```

#### Large Facility (200kW Contract Demand)
```
Essential:     200kW / 400kWh  = ₹60.05 lakhs
Optimised:     250kW / 550kWh  = ₹79.60 lakhs
Independence:  300kW / 700kWh  = ₹99.16 lakhs
```

---

## 🔄 How Backup Duration Affects Sizing

### 2-Hour Backup Requirement
```
Critical Load: 100kW

Essential:     100kW / 200kWh  (exact 2h)
Optimised:     125kW / 261kWh  (2.1h + reserves)
Independence:  150kW / 350kWh  (2.3h + growth)
```

### 4-Hour Backup Requirement
```
Critical Load: 100kW

Essential:     100kW / 400kWh  (exact 4h)
Optimised:     125kW / 520kWh  (4.2h + reserves)
Independence:  150kW / 700kWh  (4.7h + growth)
```

### 8-Hour Backup Requirement
```
Critical Load: 100kW

Essential:     100kW / 800kWh  (exact 8h)
Optimised:     125kW / 1040kWh (8.3h + reserves)
Independence:  150kW / 1400kWh (9.3h + growth)
```

**Key Point:** Energy (kWh) scales with duration; Power (kW) remains relatively stable based on load, not duration.

---

## 💰 Where Pricing Appears in BESStimate

### 1. Survey Flow
- **Electrical Step** (`/survey/[id]/electrical`) - Shows auto-populated fields
- **Backup Requirements** (`/survey/[id]/backup`) - Duration affects energy sizing
- **Results Preview** - Quick CAPEX estimates

### 2. Review Pages
- **Viability Review** (`/review/survey/[id]/viability`) - Financial summary
- **Assumptions Review** (`/review/survey/[id]/assumptions`) - Shows unit costs

### 3. Report Pages (Client-Facing)
- **Sizing Report** (`/report/survey/[id]/sizing`) - Three package cards with CAPEX
- **Financial Report** (`/report/survey/[id]/financial`) - Payback calculations
- **Main Report** (`/report/survey/[id]`) - Executive summary with costs

### 4. Engineer Dashboard
- **BOM Generation** - Detailed equipment pricing
- **Assumptions Management** - Global pricing configuration

---

## 🧮 Financial Calculations Using This Pricing

### Simple Payback (Ex-GST Basis)
```typescript
// Commercial customers recover GST via ITC
CAPEX_Relevant = Total_Ex_GST
Annual_Savings = Demand_Savings + ToD_Arbitrage + DG_Displacement

Simple_Payback = CAPEX_Relevant / Annual_Savings
```

### 15-Year DCF Model
```typescript
// Includes depreciation tax shields, tariff escalation, degradation
NPV = -CAPEX + Σ(Annual_CF / (1 + WACC)^t)
IRR = rate where NPV = 0
```

**Implementation:** `src/lib/shared/bess-financials.ts` → `calculate15YearDcf()`

---

## ⚙️ Configuration & Overrides

### Global Defaults
```typescript
// File: src/lib/assumptions.ts
export const DEFAULT_ASSUMPTIONS = {
  installedCostPerKwh: 8851,
  installedCostPerKw: 12320,
  batteryGstRatePercent: 18,
  pcsGstRatePercent: 5,
  // ... other parameters
};
```

### Survey-Level Overrides
Engineers can override pricing on a per-survey basis:
```typescript
// File: Survey assumptions record
{
  surveyId: "srv-123",
  assumptions: {
    installedCostPerKwh: 9000,  // Custom pricing for special project
    installedCostPerKw: 13000,
  }
}
```

### BOM-Level Adjustments
For custom quotations, pricing can be adjusted in BOM generation.

---

## 📊 Validation & Testing

### Reference Validation
```bash
# Template system (125kW / 261kWh)
Battery: 261 × 8,851  = ₹23,10,111
PCS:     125 × 12,320 = ₹15,40,000
                       ───────────
Total Ex-GST:          ₹38,50,111 ✓ (₹38.50L)
```

### Scaling Validation
Any system should calculate as:
```
(energyKwh × 8851) + (powerKw × 12320) = Total Ex-GST
```

### Test Files
- `test-new-pricing.js` - Pricing validation script
- `scripts/test-contract-demand-sizing.ts` - Sizing logic tests
- `scripts/validate-engine.ts` - Full engine validation

---

## 🔐 Where NOT to Change Pricing

### ❌ Hard-Coded Values
Never hard-code prices in UI components:
```typescript
// ❌ WRONG
const batteryCost = energyKwh * 17894;

// ✅ CORRECT
const capex = calculateBessCapex({ 
  energyKwh, 
  powerKw, 
  assumptions 
});
```

### ❌ Multiple Sources of Truth
Always use `assumptions.ts` as SSOT:
```typescript
// ❌ WRONG
const costPerKwh = 8851;

// ✅ CORRECT
const costPerKwh = assumptions.installedCostPerKwh 
  ?? DEFAULT_ASSUMPTIONS.installedCostPerKwh;
```

---

## 📝 Summary

### How It Works
1. ✅ **Base Template:** 125kW/261kWh @ ₹38.50L is the reference
2. ✅ **Per-Unit Costs:** ₹8,851/kWh + ₹12,320/kW
3. ✅ **Scaling:** All sizes calculated from these unit costs
4. ✅ **Three Tiers:** Essential, Optimised, Independence
5. ✅ **Duration Scaling:** Energy scales with backup hours
6. ✅ **Load Scaling:** Power scales with facility demand

### Key Points
- Template is a **reference**, not a fixed package
- System **auto-scales** based on survey inputs
- Pricing is **centralized** in `assumptions.ts`
- All UI pages **automatically use** updated pricing
- Engineers can **override** for special projects

### Files to Remember
```
src/lib/assumptions.ts              ← Global pricing config
src/lib/shared/bess-financials.ts  ← CAPEX calculation
src/lib/engine/index.ts             ← Sizing logic
BESS_PRODUCT_TEMPLATE.md            ← Reference specs
```

---

**Questions?** Check the updated documentation in:
- `BESS_PRODUCT_TEMPLATE.md` - Product specifications
- `PRICING_UPDATE_SUMMARY.md` - Implementation details
- `QUICK_REFERENCE_PRICING.md` - Quick calculations
