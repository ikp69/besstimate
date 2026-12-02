# Enhanced Bill Analysis Components - Usage Guide

## Overview
I've created three new analytical components to transform your bill-analysis page into a comprehensive dashboard similar to the AIET Excel sheets you provided.

## New Components Created

### 1. **MonthlyInsightsTable** (`src/components/bill-analysis/MonthlyInsightsTable.tsx`)
- ✅ Month-on-month charges & consumption breakdown
- ✅ Calculated fields: Daily kWh, Daily kVAh, Effective ₹/kVAh, Approx PF
- ✅ Formula-linked totals and averages
- ✅ Matches your Excel "Month-on-Month Charges & Consumption" section

### 2. **LoadProfileTable** (`src/components/bill-analysis/LoadProfileTable.tsx`)
- ✅ Load profile by month analysis
- ✅ Average load (kW/kVA), Stable/base load, Daytime running load
- ✅ Peak demand tracking, Billed vs Sanctioned demand
- ✅ Unused demand capacity highlighting
- ✅ Summary statistics: Indicative building load, Peak demand, Load factor
- ✅ Matches your Excel "Load Profile by Month" section

### 3. **KeyObservations** (`src/components/bill-analysis/KeyObservations.tsx`)
- ✅ Demand charge analysis with monthly breakdown
- ✅ Cost of unused contracted demand calculation
- ✅ Power factor analysis (kWh ÷ kVAh)
- ✅ Excess kVAh vs target PF calculations
- ✅ Key consumption statistics cards
- ✅ Detailed notes and insights
- ✅ Matches your Excel "Key Observations & Estimates" section

## How to Add to Bill Analysis Page

### Step 1: Import the Components

Add these imports at the top of `src/app/survey/[id]/bill-analysis/page.tsx`:

```typescript
import {
  MonthlyInsightsTable,
  LoadProfileTable,
  KeyObservations,
} from "@/components/bill-analysis";
```

### Step 2: Add Components to the JSX

Find the section after the KPI cards (around line 650-700) and add:

```typescript
{/* NEW: Month-on-Month Insights */}
{analysis.billCount > 0 && bills.length > 0 && (
  <MonthlyInsightsTable 
    bills={bills} 
    contractDemandKva={contractDemand} 
  />
)}

{/* NEW: Load Profile Analysis */}
{analysis.billCount > 0 && bills.length > 0 && (
  <LoadProfileTable 
    bills={bills} 
    contractDemandKva={contractDemand} 
  />
)}

{/* NEW: Key Observations & Estimates */}
{analysis.billCount > 0 && bills.length > 0 && (
  <KeyObservations 
    bills={bills} 
    contractDemandKva={contractDemand}
    demandChargeRate={ratePerKva}
  />
)}
```

### Step 3: Exact Placement

Insert these components **AFTER** the 4 KPI cards section and **BEFORE** the "Indicative Sizing Envelope" section.

Look for this code:

```typescript
          {/* Analysis Results: 4 KPI Cards */}
          {analysis.billCount > 0 && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {/* KPI Cards... */}
              </div>

              {/* ADD NEW COMPONENTS HERE 👇 */}
              <MonthlyInsightsTable bills={bills} contractDemandKva={contractDemand} />
              <LoadProfileTable bills={bills} contractDemandKva={contractDemand} />
              <KeyObservations bills={bills} contractDemandKva={contractDemand} demandChargeRate={ratePerKva} />
              {/* END NEW COMPONENTS 👆 */}

              {/* Sizing Recommendations */}
              <div className="bg-gradient-to-br from-blue-50...">
```

## Features Included

### ✅ All Excel Sheet Features Replicated:
1. **Consumption month** vs **Bill month** (automatically calculated)
2. **Days**, **Billed units (kVAh)**, **Energy (kWh)**
3. **Avg daily** calculations (both kVAh and kWh)
4. **Current bill** amounts
5. **Effective ₹/kVAh** rate
6. **Approx PF** (kWh ÷ kVAh)
7. **Load profiles** with formulas
8. **Demand charge** waste analysis
9. **Power factor** penalty analysis
10. **Key statistics** with insights

### 📊 In-Browser Formulas:
- All calculations happen live in React components
- Formula-based averages, totals, and derived metrics
- Automatic color-coding for warnings (low PF, high unused demand)
- Responsive tables with hover effects

### 🎨 Professional Styling:
- Navy blue headers matching your Excel theme
- Color-coded cells (red for waste, green for good metrics, amber for warnings)
- Hover effects on table rows
- Clean, professional layout with proper spacing
- Mobile-responsive design

## Testing

After adding the components:

1. Navigate to: `http://localhost:3000/survey/srv-15332110202601/bill-analysis`
2. Click "Load AIET Sample" button
3. Scroll down to see the new detailed analysis sections
4. Verify all calculated fields are working correctly

## Customization

### Adjust Formulas:
- Edit calculation logic in each component file
- Change base load percentage (currently 60%)
- Modify daytime load multiplier (currently 1.4x)
- Adjust PF thresholds

### Styling:
- Modify Tailwind classes in each component
- Change color schemes
- Adjust table column widths
- Update font sizes

## Data Flow

```
bills (user input)
   ↓
MonthlyInsightsTable → Calculates daily metrics, PF, rates
LoadProfileTable → Calculates load profiles, demand usage
KeyObservations → Calculates waste, PF penalties, stats
   ↓
Rendered tables with live formulas
```

## Next Steps

After verifying these work:
1. Add Payment & Late Fees tracking (if needed)
2. Add chart visualizations using Recharts
3. Export to PDF functionality
4. Comparison with previous periods

---

Created by: Kiro AI Assistant
Date: 2026-10-21
Version: 1.0
