# BESStimate Pricing FAQ

**Last Updated:** October 21, 2026

---

## ❓ Common Questions

### Q1: Is 125kW/261kWh the only size BESStimate recommends?

**A:** No! The 125kW/261kWh is the **pricing reference template**, not a fixed package. BESStimate automatically scales to any size based on:
- Your facility's peak load
- Contract demand
- Critical loads
- Backup duration requirements

**Example:**
- Small school (50kW) → 65kW/150kWh Optimised
- Medium college (100kW) → 125kW/261kWh Optimised ✓ Template
- Large university (200kW) → 250kW/550kWh Optimised

---

### Q2: How does the system calculate different sizes?

**A:** Every BESS is priced using **per-unit costs**:

```
Battery Cost = Energy_kWh × ₹8,851/kWh
PCS Cost     = Power_kW × ₹12,320/kW
Total CAPEX  = Battery Cost + PCS Cost
```

**No matter the size**, it always uses these rates. The 125kW/261kWh template proves the math:
```
261 × 8,851 + 125 × 12,320 = ₹38.50 lakhs ✓
```

---

### Q3: If I need 4 hours of backup instead of 2, does the price double?

**A:** The **energy (kWh) scales** with duration, but **power (kW) stays similar** (based on load).

**Example: 100kW critical load**

| Backup Duration | Power | Energy | Ex-GST Cost | Cost Increase |
|----------------|-------|--------|-------------|---------------|
| 2 hours | 125 kW | 261 kWh | ₹38.50L | Baseline |
| 4 hours | 125 kW | 520 kWh | ₹61.70L | +60% |
| 8 hours | 125 kW | 1040 kWh | ₹107.90L | +180% |

**Why not 2x?** The power rating (kW) doesn't double—only the battery pack (kWh) increases.

---

### Q4: Why are there 3 different packages for the same facility?

**A:** BESStimate offers choice based on **priorities**:

#### 🔵 **Essential (Minimum)**
- **Goal:** Cover critical loads only
- **Reserve:** 0% (exact requirement)
- **Duration:** Base requirement (e.g., 2h)
- **Best for:** Budget-conscious, backup-only focus
- **Price:** Lowest

#### ⭐ **Optimised (Recommended)** ← Most Popular
- **Goal:** Backup + peak shaving + ToD arbitrage
- **Reserve:** 10% engineering margin
- **Duration:** Base + reserves (e.g., 2.5h)
- **Best for:** Maximum ROI, multi-use
- **Price:** Mid-range

#### 🌱 **Independence (Extended)**
- **Goal:** High autonomy + future growth
- **Reserve:** 30% growth margin
- **Duration:** Extended (e.g., 4h+)
- **Best for:** Critical facilities, expansion plans
- **Price:** Highest

---

### Q5: If my peak load is 80kW but contract demand is 150kVA, which matters?

**A:** BESStimate uses **contract demand as the floor** for power sizing because:

1. It's your maximum licensed capacity
2. You pay demand charges on it
3. BESS can help optimize unused demand

**Result:**
- Your 80kW peak → suggests ~100kW BESS
- Your 150kVA contract (≈135kW @ 0.9 PF) → BESS sized minimum 135kW
- **Final Recommendation:** 135-150kW range

This ensures the BESS matches your actual grid connection capacity.

---

### Q6: Does the pricing include installation and commissioning?

**A:** The ₹38.50 lakhs (Ex-GST) includes:

✅ **Included:**
- LiFePO4 Battery Pack
- Bi-directional PCS/Inverter
- Battery Management System (BMS)
- Thermal management
- Fire suppression system
- Containerized/Cabinet housing
- Factory testing & certification

❌ **NOT Included (Quoted Separately):**
- GST (18% battery, 5% PCS)
- Freight & transportation
- Site civil works (foundation, trenching)
- Electrical integration beyond 25m
- Commissioning & training
- Project management fees
- Extended warranty

**Typical Total Project Cost:** CAPEX + 8-12% for installation & commissioning

---

### Q7: Can I get a custom size not shown in the three packages?

**A:** Yes! Engineers can:

1. **Adjust assumptions** in the survey
2. **Override sizing** in the BOM
3. **Create custom configurations** with specific kW/kWh

The pricing automatically calculates for **any configuration** using the per-unit rates.

---

### Q8: Why did the pricing change from the old estimates?

**A:** **Previous (Provisional):**
- Battery: ₹17,894/kWh (engineering estimate)
- PCS: ₹9,000/kW (engineering estimate)

**Current (Real Product):**
- Battery: ₹8,851/kWh (actual product pricing)
- PCS: ₹12,320/kW (actual product pricing)

**Impact:** 
- Battery costs are **50% lower** (better cell prices)
- PCS costs are **37% higher** (higher-power inverters)
- **Net result:** 25-35% reduction in total system cost for most configurations

---

### Q9: How does BESStimate handle GST?

**A:** Two GST rates apply:

- **Battery Pack:** 18% GST
- **PCS/Inverter:** 5% GST

**For Commercial Customers:**
- GST is **recoverable via Input Tax Credit (ITC)**
- Payback calculations use **Ex-GST pricing** (₹38.50L, not ₹43.43L)
- This reflects the customer's true economic cost

**For Non-ITC Entities:**
- Must pay GST upfront
- Cannot recover via ITC
- Payback calculations use **Inc-GST pricing**
- Results in longer payback periods

---

### Q10: Where can I see the pricing in the app?

**A:** Pricing appears in:

1. **Survey Results** (`/survey/[id]/results`) - Quick estimate
2. **Viability Review** (`/review/survey/[id]/viability`) - Summary
3. **Sizing Report** (`/report/survey/[id]/sizing`) - Three package cards ← Main page
4. **Financial Report** (`/report/survey/[id]/financial`) - Detailed payback
5. **Main Report** (`/report/survey/[id]`) - Executive summary
6. **BOM Export** - Itemized equipment list with costs

All pages **automatically use** the updated pricing—no manual updates needed.

---

### Q11: Can pricing be customized for special projects?

**A:** Yes, engineers can:

#### Global Level (All Surveys)
```typescript
// Edit: src/lib/assumptions.ts
installedCostPerKwh: 8851,  // Change this
installedCostPerKw: 12320,  // Change this
```

#### Survey Level (One Project)
```
Assumptions Management → Override pricing for specific survey
```

#### BOM Level (Final Quotation)
```
BOM Generator → Adjust line items → Export custom quote
```

---

### Q12: How accurate are these pricing estimates?

**A:** BESStimate pricing is:

- ✅ **Based on actual product template** (125kW/261kWh @ ₹38.50L)
- ✅ **Excludes freight & site works** (quoted separately)
- ✅ **Reflects current market rates** (updated Oct 2026)
- ⚠️ **Preliminary/provisional** until formal quotation
- ⚠️ **May vary by location** (remote areas +5-8%)
- ⚠️ **Subject to project specifics** (access, permits, etc.)

**Use Case:**
- ✅ Feasibility screening
- ✅ Budget planning
- ✅ ROI analysis
- ✅ Board presentations
- ❌ Final procurement (get formal quote)

---

### Q13: What if my facility needs a much larger system (>500kW)?

**A:** The per-unit pricing applies to **C&I scale** (50-500kW).

For **utility-scale** (>1MW):
- Different product lines
- Different pricing structure
- Bulk procurement discounts
- Contact sales team directly

**C&I Range (This Pricing):**
- 50-500 kW power
- 100-2000 kWh energy
- Schools, colleges, hospitals, factories

**Utility Scale (Different Pricing):**
- 1-50 MW power
- 2-200 MWh energy
- Solar farms, microgrids, substations

---

## 📞 Still Have Questions?

### For Technical Questions:
- Check: `PRICING_IMPLEMENTATION_GUIDE.md`
- Check: `BESS_PRODUCT_TEMPLATE.md`

### For Custom Projects:
- Contact: Engineering Team
- Email: engineering@lithon.energy

### For Pricing Negotiations:
- Contact: Sales Team
- Email: sales@lithon.energy

---

## 🔑 Key Takeaways

1. ✅ **125kW/261kWh is the reference**, not the only size
2. ✅ **Every size auto-calculates** from per-unit costs
3. ✅ **Three packages** offer choice for every facility
4. ✅ **Duration scales energy**, not power
5. ✅ **Pricing is centralized** and auto-applied everywhere
6. ✅ **All costs are Ex-GST** (commercial ITC recovery)
7. ✅ **Installation is separate** from equipment CAPEX

---

**Last Updated:** October 21, 2026  
**Pricing Valid Through:** December 31, 2026 (subject to review)
