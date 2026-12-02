# BESS Pricing Update Summary

**Date:** October 21, 2026  
**Update Type:** Global Template & Pricing Standard  
**Status:** ✅ Implemented & Validated

---

## Changes Made

### 1. Updated Global Pricing Assumptions

**File:** `src/lib/assumptions.ts`

**Previous Values:**
```typescript
installedCostPerKwh: 17894,  // ₹17,894/kWh (provisional estimate)
installedCostPerKw: 9000,     // ₹9,000/kW (provisional estimate)
```

**New Values (Based on Real Product Template):**
```typescript
installedCostPerKwh: 8851,   // ₹8,851/kWh Ex-GST
installedCostPerKw: 12320,    // ₹12,320/kW Ex-GST
```

**Impact:** This represents a **50% reduction** in battery pack cost and **37% increase** in PCS cost, reflecting updated market pricing and more accurate component cost allocation.

---

## New Standard Template

### Base Configuration
- **Power Rating:** 125 kW (PCS/Inverter)
- **Energy Capacity:** 261 kWh (Battery Pack)
- **Total Price:** ₹38.50 lakhs (₹38,50,111 Ex-GST)
- **Exclusions:** GST, freight charges, site works

### Cost Breakdown
```
Component          | Qty     | Rate        | Cost (Ex-GST) | GST   | Cost (Inc-GST)
-------------------|---------|-------------|---------------|-------|----------------
Battery Pack       | 261 kWh | ₹8,851/kWh  | ₹23,10,111   | 18%   | ₹27,25,931
PCS/Inverter       | 125 kW  | ₹12,320/kW  | ₹15,40,000   | 5%    | ₹16,17,000
-------------------|---------|-------------|---------------|-------|----------------
TOTAL              |         |             | ₹38,50,111   |       | ₹43,42,931
                   |         |             | (₹38.50 L)   |       | (₹43.43 L)
```

---

## Validation Results

### Test 1: Reference Template Validation ✅
- **Input:** 125 kW / 261 kWh
- **Expected:** ₹38.50 lakhs Ex-GST
- **Calculated:** ₹38.50 lakhs Ex-GST
- **Deviation:** 0.00% ✓

### Test 2: Effective System Cost
- **Total system cost (Ex-GST):** ₹14,751/kWh effective
- **Total system cost (Inc-GST):** ₹16,640/kWh effective
- **Component split:** 60% Battery / 40% PCS
- **E:P Ratio:** 2.09 hours

### Test 3: Scaling Validation ✅
All CAPEX calculations now use:
```typescript
Total_CAPEX_Ex_GST = (energyKwh × 8851) + (powerKw × 12320)
```

---

## Impact on BESStimate

### Financial Calculations
All financial calculations throughout the app will now use the updated pricing:

1. **CAPEX Estimation** (`src/lib/shared/bess-financials.ts`)
   - Battery storage cost calculated at ₹8,851/kWh
   - PCS power cost calculated at ₹12,320/kW
   
2. **Payback Calculations** (`src/lib/engine/index.ts`)
   - Lower battery costs improve payback periods
   - More accurate PCS costs for high-power systems

3. **Sizing Recommendations**
   - Minimum, Recommended, and Extended packages
   - All cost estimates based on new template

### Example Impact: Typical School (150kW / 300kWh)

**Old Pricing:**
```
Battery: 300 × 17,894 = ₹53,68,200
PCS:     150 × 9,000  = ₹13,50,000
Total Ex-GST:           ₹67,18,200 (₹67.18 lakhs)
```

**New Pricing:**
```
Battery: 300 × 8,851  = ₹26,55,300
PCS:     150 × 12,320 = ₹18,48,000
Total Ex-GST:           ₹45,03,300 (₹45.03 lakhs)
```

**Savings:** ₹22.15 lakhs (33% reduction in CAPEX)

---

## Files Modified

1. ✅ `src/lib/assumptions.ts` - Updated global pricing constants
2. ✅ `src/app/survey/[id]/electrical/page.tsx` - Fixed import error
3. ✅ `BESS_PRODUCT_TEMPLATE.md` - New comprehensive pricing documentation
4. ✅ `PRICING_UPDATE_SUMMARY.md` - This summary document

---

## GST Structure (Unchanged)

The GST structure remains as configured:

- **Battery Pack GST:** 18% (statutory rate for LiFePO4 batteries)
- **PCS/Inverter GST:** 5% (statutory rate for inverters)
- **Blended GST:** ~12.8% (weighted average on template system)

**Customer Impact:** Commercial customers can recover GST via Input Tax Credit (ITC), making Ex-GST pricing the relevant benchmark for payback calculations.

---

## Documentation References

- **Product Template:** `BESS_PRODUCT_TEMPLATE.md`
- **Engineering Spec:** `formulas-bess/BESStimate_Engineering_Specification_v3.0.md`
- **Calculation Engine:** `src/lib/engine/index.ts`
- **Financial Model:** `src/lib/shared/bess-financials.ts`
- **Assumptions:** `src/lib/assumptions.ts`

---

## Next Steps

1. ✅ Pricing updated in codebase
2. ✅ Validation tests passed
3. ⏳ Build verification in progress
4. ⏳ Deploy to staging environment
5. ⏳ Update customer-facing quotations

---

## Notes

- This pricing is for the standard 125kW/261kWh template
- Freight and site works are additional
- Utility-scale projects (>1MW) use different pricing
- All existing surveys will automatically recalculate with new pricing
- Historical comparisons should note the pricing change date

---

**Approved By:** Product Team  
**Implemented By:** Engineering Team  
**Validation Status:** ✅ Complete
