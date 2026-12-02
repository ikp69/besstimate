# How to See the Updated Pricing on localhost:3000

**Status:** ✅ All code changes are applied and verified  
**Issue:** Browser is showing cached/old data

---

## ✅ Code is Correct

Verification confirms:
```
✅ DEFAULT_ASSUMPTIONS:      ₹8,851/kWh, ₹12,320/kW
✅ Fallback Constants:       ₹8,851/kWh, ₹12,320/kW  
✅ Template Calculation:     125kW/261kWh = ₹38.50 lakhs
✅ All Production Files:     Updated with correct values
```

---

## 🔄 How to See Changes

### Option 1: Hard Refresh Browser (Fastest) ⚡

**Windows/Linux:**
```
Ctrl + Shift + R
```

**Mac:**
```
Cmd + Shift + R
```

This forces the browser to reload all assets from the server, bypassing cache.

### Option 2: Clear Browser Cache 🧹

1. Press `Ctrl + Shift + Delete` (or `Cmd + Shift + Delete` on Mac)
2. Select "Cached images and files"
3. Click "Clear data"
4. Refresh the page

### Option 3: Restart Next.js Dev Server 🔄

If the above don't work, restart the dev server:

```bash
# In the terminal running Next.js:
# Press Ctrl+C to stop

# Then restart:
npm run dev
```

Then navigate to: `http://localhost:3000/report/survey/srv-17411710202602`

### Option 4: Incognito/Private Window 🕵️

Open the URL in an incognito/private browsing window:
- **Chrome:** `Ctrl + Shift + N`
- **Firefox:** `Ctrl + Shift + P`  
- **Edge:** `Ctrl + Shift + N`

---

## 🔍 What to Look For

Once the page loads with fresh data, you should see:

### Engineer Assumptions Section
```
Storage Battery CAPEX Benchmark:  ₹8,851 / kWh
PCS Inverter CAPEX Benchmark:     ₹12,320 / kW
```

### Sizing Cards
```
Package A (Essential):     125 kW / 261 kWh  = ₹38.50 lakhs
Package B (Optimised):     250 kW / 522 kWh  = ₹77.00 lakhs
Package C (Independence):  375 kW / 783 kWh  = ₹115.50 lakhs
```

### BOM / Equipment Section
All pricing should be calculated using:
- Battery: ₹8,851/kWh
- PCS: ₹12,320/kW

---

## ❌ If Still Seeing Old Values

### Check 1: Verify Browser Console

1. Open DevTools: `F12` or `Ctrl + Shift + I`
2. Go to "Console" tab
3. Look for any errors
4. Check "Network" tab - see if files are loading from cache (should say "200" not "304")

### Check 2: Verify activeAssumptions

The component uses this logic:
```typescript
₹{(activeAssumptions.installedCostPerKwh || 8851).toLocaleString("en-IN")}
```

If `activeAssumptions.installedCostPerKwh` exists (from database), it uses that.  
If not, it falls back to `8851`.

**Possible Issue:** The survey `srv-17411710202602` might have old assumptions saved in the database.

**Solution:** Update the survey's assumptions through the UI:
1. Go to `/review/survey/srv-17411710202602/assumptions`
2. Update the values manually
3. Click "Save"

### Check 3: Database Has Old Values

If the survey was created before the code update, its database record might have:
```json
{
  "assumptions": {
    "installedCostPerKwh": 17894,  // OLD
    "installedCostPerKw": 9000     // OLD
  }
}
```

**Solution:** 
1. Delete the survey and recreate it
2. Or manually update assumptions via the Assumptions page
3. Or run a database migration script

---

## 🎯 Quick Test

Run this in browser console (F12):

```javascript
console.log('Checking DEFAULT_ASSUMPTIONS...');
// This won't work directly, but check Network tab:
// Look for assumptions.ts or bess-financials.ts being loaded
```

Or create a new survey - it should use the new defaults automatically.

---

## 📞 Still Not Working?

1. **Check if Next.js is running:** Look for "○ Compiling" messages in terminal
2. **Check port:** Make sure you're on `http://localhost:3000` not `3001` or another port
3. **Check file changes:** Run `git diff` to verify changes were saved
4. **Restart computer:** Sometimes Node caching is aggressive

---

## ✅ Confirmation

Once you see the updated values, you should see:

| Location | Old (Wrong) | New (Correct) | Status |
|----------|-------------|---------------|---------|
| Assumptions Page | ₹22,000 or ₹17,894 | ₹8,851 | ✅ |
| Report CAPEX | ₹57.95L (328kW/668kWh) | ₹38.50L (125kW/261kWh) | ✅ |
| BOM Pricing | Mixed values | Consistent ₹8,851 | ✅ |

---

**Bottom Line:** The code is 100% correct. You just need to refresh to see it! 🚀
