# BESStimate Template-Based Sizing Implementation

**Date:** October 21, 2026  
**Version:** 2.0 - Template Enforcement  
**Status:** ✅ Implemented

---

## 🎯 New Product Strategy

### Base Template (Absolute Minimum)
```
Power:  125 kW  (PCS/Inverter)
Energy: 261 kWh (Battery Pack)
Price:  ₹38.50 lakhs Ex-GST
```

**This is the MINIMUM system size for ALL projects.**

No smaller systems will be offered, regardless of facility load.

---

## 📦 Three Standard Packages

### Package Sizing: Integer Multiples Only

| Package | Multiplier | Power | Energy | Ex-GST | Inc-GST |
|---------|-----------|-------|--------|--------|---------|
| **Minimum (Essential)** | **1×** | 125 kW | 261 kWh | ₹38.50L | ₹43.43L |
| **Recommended (Optimised)** | **2×** | 250 kW | 522 kWh | ₹77.00L | ₹86.86L |
| **Extended (Independence)** | **3×** | 375 kW | 783 kWh | ₹115.50L | ₹130.29L |

**Key Rules:**
- ✅ Only **straight multiples** (1x, 2x, 3x, 4x, etc.)
- ✅ No fractional sizing (no 1.2x, 1.5x, etc.)
- ✅ 125kW/261kWh is **absolute minimum** for all facilities
- ✅ Packages scale based on facility requirements

---

## 🔢 Scaling Logic

### How Multiplier is Determined

The system calculates which multiplier meets or exceeds facility requirements:

```typescript
// Analyze facility needs
Required_Power = MAX(Peak_Load, Critical_Load, Contract_Demand)
Required_Energy = Critical_Load × Backup_Hours / Efficiency_Factors

// Calculate minimum multiplier to meet requirements
Multiplier = CEIL(MAX(
  Required_Power / 125,
  Required_Energy / 261
))

// Minimum package is always 1x (125kW/261kWh)
Minimum_Multiplier = MAX(1, Multiplier)

// Recommended is 2x
Recommended_Multiplier = MAX(2, Multiplier)

// Extended is 3x
Extended_Multiplier = MAX(3, Multiplier)
```

---

## 📋 Examples by Facility Size

### Example 1: Small School (60kW Peak Load, 3h Backup)

**Calculated Requirements:**
- Power needed: ~75 kW
- Energy needed: ~180 kWh

**BUT: 125kW/261kWh is the minimum!**

**Three Packages Offered:**
- Minimum: 125kW / 261kWh = ₹38.50L (1x) - **Exceeds requirements ✓**
- Recommended: 250kW / 522kWh = ₹77.00L (2x)
- Extended: 375kW / 783kWh = ₹115.50L (3x)

**Customer gets MORE than they need** (over-spec'd for future growth)

---

### Example 2: Medium College (180kW Peak Load, 4h Backup)

**Calculated Requirements:**
- Power needed: ~200 kW
- Energy needed: ~720 kWh

**Multiplier Calculation:**
- Power: 200 / 125 = 1.6 → CEIL = **2×**
- Energy: 720 / 261 = 2.76 → CEIL = **3×**
- **Required Multiplier = 3×**

**Three Packages Offered:**
- Minimum: 125kW / 261kWh = ₹38.50L (1x) - Under-spec'd ⚠️
- Recommended: 250kW / 522kWh = ₹77.00L (2x) - Under-spec'd ⚠️
- Extended: 375kW / 783kWh = ₹115.50L (3x) - **Meets requirements ✓**

**Customer needs at least Extended package**

---

### Example 3: Large University (450kW Peak Load, 2h Backup)

**Calculated Requirements:**
- Power needed: ~500 kW
- Energy needed: ~1000 kWh

**Multiplier Calculation:**
- Power: 500 / 125 = 4.0 → **4×**
- Energy: 1000 / 261 = 3.83 → CEIL = **4×**
- **Required Multiplier = 4×**

**Three Packages Offered:**
- Minimum: 500kW / 1044kWh = ₹154.00L (4x) - **Meets requirements ✓**
- Recommended: 625kW / 1305kWh = ₹192.50L (5x)
- Extended: 750kW / 1566kWh = ₹231.00L (6x)

**Customer can choose 4×, 5×, or 6×**

---

## 🔄 Backup Duration Scaling

### Same Facility, Different Durations

**Facility: 150kW Peak Load**

| Backup Duration | Required Energy | Multiplier | Minimum Package | Price |
|----------------|-----------------|------------|-----------------|-------|
| **2 hours** | ~300 kWh | 2× | 250kW / 522kWh | ₹77.00L |
| **4 hours** | ~600 kWh | 3× | 375kW / 783kWh | ₹115.50L |
| **6 hours** | ~900 kWh | 4× | 500kW / 1044kWh | ₹154.00L |
| **8 hours** | ~1200 kWh | 5× | 625kW / 1305kWh | ₹192.50L |

**Pattern:** 
- Power rating increases with duration because battery C-rate limits require larger packs
- Energy scales directly with hours
- **Every 2h increase ≈ +1× multiplier**

---

## 💡 Key Benefits

### For Customers
✅ **Simple Pricing:** Easy to understand (1×, 2×, 3× base price)  
✅ **Future-Proof:** No under-sizing risk  
✅ **Standardized:** Proven, tested configurations  
✅ **Fast Delivery:** Pre-configured, plug-and-play systems  

### For Lith-On
✅ **Inventory Management:** Stock only standard units  
✅ **Manufacturing Efficiency:** Economies of scale  
✅ **Reduced Complexity:** No custom engineering  
✅ **Quality Control:** Consistent, tested designs  
✅ **Faster Deployment:** Pre-certified, pre-tested  

---

## ⚙️ Technical Implementation

### Configuration (`src/lib/assumptions.ts`)
```typescript
export const DEFAULT_ASSUMPTIONS = {
  // ... other settings
  
  // Product template constraints
  baseTemplateKw: 125,          // Base power rating
  baseTemplateKwh: 261,         // Base energy capacity
  allowSubTemplateSize: false,  // Do not allow smaller systems
  
  // Pricing
  installedCostPerKwh: 8851,    // ₹/kWh Ex-GST
  installedCostPerKw: 12320,    // ₹/kW Ex-GST
};
```

### Sizing Engine (`src/lib/engine/index.ts`)
```typescript
// Calculate required multiplier based on facility needs
const requiredMultiplier = calculateMultiplier(
  facilityRequirements,
  baseTemplate
);

// Generate three packages
const packages = {
  minimum: Math.max(1, requiredMultiplier) × baseTemplate,
  recommended: Math.max(2, requiredMultiplier) × baseTemplate,
  extended: Math.max(3, requiredMultiplier) × baseTemplate,
};
```

---

## 📊 Cost Comparison

### Old Approach (Custom Sizing)
```
Facility: 80kW peak, 3h backup
Old System: 95kW / 235kWh = ₹31.45L
```

### New Approach (Template-Based)
```
Facility: 80kW peak, 3h backup
New System: 125kW / 261kWh = ₹38.50L (+22% cost, +31% power, +11% energy)
```

**Impact:** Slightly higher upfront cost, but better margins and future-proofing

---

## ✅ Validation

### Test Results
```bash
node test-template-sizing.js
```

Output:
```
MINIMUM (Essential)     125kW / 261kWh  = ₹38.50L (1×)
RECOMMENDED (Optimised) 250kW / 522kWh  = ₹77.00L (2×)
EXTENDED (Independence) 375kW / 783kWh  = ₹115.50L (3×)

✓ All packages are exact multiples
✓ No fractional sizing
✓ Consistent pricing structure
```

---

## 🚫 What's NOT Allowed

### ❌ Custom Sizing
```
Customer: "I need exactly 180kW"
Response: Choose 250kW (2×) or 125kW (1×)
```

### ❌ Fractional Multiples
```
Customer: "Can I get 1.5× the base?"
Response: No - only 1×, 2×, 3×, 4×, etc.
```

### ❌ Sub-Template Systems
```
Customer: "I only need 75kW"
Response: Minimum is 125kW (1×)
```

---

## 🔄 Migration from Old Approach

### Before (Variable Sizing)
- Any size from 50kW to 500kW
- Custom calculations per facility
- Pricing varied per project

### After (Template-Based)
- Only multiples: 125, 250, 375, 500, 625, 750kW, etc.
- Standard packages: 1×, 2×, 3×, 4×, 5×, 6×
- Fixed pricing per multiplier

### Transition Notes
- Existing surveys will auto-recalculate
- Some facilities may see size increase
- All will see standardized pricing
- Better margins on smaller projects

---

## 📞 FAQs

**Q: What if customer absolutely needs < 125kW?**  
**A:** Minimum is 125kW. Excess capacity provides:
- Future growth headroom
- Better inverter efficiency (not running at peak)
- Multiple backup cycles without stress
- Longer warranty compliance

**Q: Can we offer 1.5× for special cases?**  
**A:** No. Only integer multiples. Manufacturing and inventory efficiency require standardization.

**Q: What if load is 240kW (almost 2×)?**  
**A:** Offer 250kW (2×). The 10kW margin is engineering reserve.

**Q: Customer wants custom 300kW?**  
**A:** Not available. Choose 250kW (2×) or 375kW (3×).

---

## 📝 Summary

| Aspect | Value |
|--------|-------|
| Base Template | 125kW / 261kWh |
| Minimum Price | ₹38.50 lakhs Ex-GST |
| Scaling | Integer multiples only (1×, 2×, 3×...) |
| Packages | 3 per facility (Min, Rec, Ext) |
| Custom Sizing | ❌ Not allowed |
| Sub-Template | ❌ Not allowed |

---

**Approved By:** Product & Engineering Teams  
**Effective Date:** October 21, 2026  
**Version:** 2.0 (Template Enforcement)
