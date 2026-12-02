# BESS Product Template & Pricing

**Last Updated:** October 21, 2026  
**Status:** Active Global Standard

---

## Current Product Template

### Standard Configuration

| Component | Rating | Unit Cost (Ex-GST) | GST Rate |
|-----------|--------|-------------------|----------|
| **Battery Pack** | 261 kWh | ₹8,851/kWh | 18% |
| **PCS (Inverter)** | 125 kW | ₹12,320/kW | 5% |
| **Total System** | 125kW/261kWh | **₹38.50 lakhs** | Blended |

### Detailed Breakdown

```
Battery Pack Cost: 261 kWh × ₹8,851/kWh = ₹23,10,111
PCS Cost:          125 kW × ₹12,320/kW  = ₹15,40,000
                                          ──────────
Total Ex-GST:                             ₹38,50,111 (₹38.50 lakhs)

Battery GST (18%): ₹23,10,111 × 0.18   = ₹4,15,820
PCS GST (5%):      ₹15,40,000 × 0.05   = ₹77,000
Total GST:                                ₹4,92,820
                                          ──────────
Total Inc-GST:                            ₹43,42,931 (₹43.43 lakhs)
```

---

## Key Specifications

### Technical Parameters
- **Energy Capacity:** 261 kWh nominal
- **Power Rating:** 125 kW continuous
- **E:P Ratio:** 2.088 hours (261 ÷ 125)
- **Chemistry:** LiFePO4 (Lithium Iron Phosphate)
- **Topology:** Containerized / Cabinet BESS

### Performance Characteristics
- **Round-Trip Efficiency:** 92% (default)
- **Depth of Discharge:** 90% (default)
- **Max C-Rate:** 0.5C continuous (2-hour discharge)
- **Cycle Life:** 6,000+ cycles @ 90% DoD

### Usable Energy
```
Nominal Capacity:    261 kWh
× DoD (90%):         × 0.90
× RTE (92%):         × 0.92
× EOL SoH (80%):     × 0.80
                     ────────
Delivered Energy:    173.2 kWh AC (minimum warranty)
```

---

## Pricing Exclusions

The quoted price of **₹38.50 lakhs (Ex-GST)** does NOT include:

1. **Freight & Transportation**
2. **Site Civil Works** (foundation, cable trenching)
3. **Electrical Integration** (breakers, cables beyond 25m)
4. **Commissioning & Training** (may be included separately)
5. **Project Management Fees**
6. **Extended Warranty** (beyond standard)

Standard quotations should explicitly list these as separate line items.

---

## Calculation Integration

This pricing template is integrated into BESStimate via `src/lib/assumptions.ts`:

```typescript
export const DEFAULT_ASSUMPTIONS: Assumptions = {
  // ... other parameters
  installedCostPerKwh: 8851,  // ₹/kWh Ex-GST
  installedCostPerKw: 12320,   // ₹/kW Ex-GST
  batteryGstRatePercent: 18,   // Battery Pack GST
  pcsGstRatePercent: 5,        // PCS/Inverter GST
  // ...
};
```

### CAPEX Calculation Formula

```typescript
// For any BESS sizing recommendation:
Battery_Cost_Ex_GST = energyKwh × 8851
PCS_Cost_Ex_GST     = powerKw × 12320
Total_CAPEX_Ex_GST  = Battery_Cost_Ex_GST + PCS_Cost_Ex_GST

Battery_GST = Battery_Cost_Ex_GST × 0.18
PCS_GST     = PCS_Cost_Ex_GST × 0.05
Total_GST   = Battery_GST + PCS_GST

Total_CAPEX_Inc_GST = Total_CAPEX_Ex_GST + Total_GST
```

---

## Scaling Examples

### Example 1: Smaller System (100kW / 200kWh)
```
Battery: 200 kWh × ₹8,851  = ₹17,70,200
PCS:     100 kW × ₹12,320  = ₹12,32,000
                             ──────────
Total Ex-GST:                ₹30,02,200 (₹30.02 lakhs)

With GST:                    ₹34,76,836 (₹34.77 lakhs)
```

### Example 2: Larger System (250kW / 500kWh)
```
Battery: 500 kWh × ₹8,851  = ₹44,25,500
PCS:     250 kW × ₹12,320  = ₹30,80,000
                             ──────────
Total Ex-GST:                ₹75,05,500 (₹75.06 lakhs)

With GST:                    ₹87,01,890 (₹87.02 lakhs)
```

### Example 3: Reference Template Validation
```
Battery: 261 kWh × ₹8,851  = ₹23,10,111
PCS:     125 kW × ₹12,320  = ₹15,40,000
                             ──────────
Total Ex-GST:                ₹38,50,111 (₹38.50 lakhs) ✓
```

---

## Cost Structure Notes

### Component Split (by value)
- **Battery Pack:** ~60% of total (₹23.1L of ₹38.5L)
- **PCS/Inverter:** ~40% of total (₹15.4L of ₹38.5L)

This split reflects:
- Advanced LFP cell costs
- Integrated BMS and thermal management
- High-power bidirectional inverter with grid-forming capability
- Containerized housing and fire suppression
- Factory testing and certification

### Regional Considerations
- Base pricing assumes Delhi/NCR logistics hub
- Add 2-5% for remote locations (>500km)
- Add 5-8% for Northeast/Island territories
- GST input tax credit (ITC) typically recoverable by commercial customers

---

## Version History

| Date | Version | Change | Updated By |
|------|---------|--------|------------|
| Oct 21, 2026 | 1.0 | Initial template - 125kW/261kWh @ ₹38.50L | Product Team |

---

## References

- **Calculation Engine:** `src/lib/engine/index.ts`
- **Financial Model:** `src/lib/shared/bess-financials.ts`
- **Assumptions File:** `src/lib/assumptions.ts`
- **Product Catalogue:** `public/LITH-ON-PRODUCT-CATALOGUE/`
- **Engineering Spec:** `formulas-bess/BESStimate_Engineering_Specification_v3.0.md`

---

**Note:** This is a reference template for commercial C&I applications. Utility-scale projects (>1MW) follow different pricing structures. For project-specific quotations, contact the sales team with actual site requirements.
