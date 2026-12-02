# Delete All Surveys - Complete Guide

## ⚠️ WARNING
This will **PERMANENTLY DELETE** all 51 surveys and their related data from the MySQL database. This action cannot be undone.

---

## Why Delete All Surveys?

All existing surveys contain **old pricing assumptions** (₹17,894/kWh or ₹22,000/kWh) which are incorrect. The new template pricing is:
- **Battery Cost**: ₹8,851/kWh
- **PCS Cost**: ₹12,320/kW
- **Base Template**: 125kW/261kWh = ₹38.50 lakhs

---

## Method 1: Node.js Script (Recommended)

### Step 1: Run the deletion script
```bash
node delete-all-surveys-db.js
```

### Step 2: Confirmation prompt
```
⚠️  Are you sure you want to DELETE ALL surveys? Type "DELETE ALL" to confirm:
```
Type exactly: `DELETE ALL` and press Enter

### Step 3: Verify output
The script will show:
```
📊 BEFORE DELETION - Current Counts:
   Surveys: 51
   Engineering Reviews: X
   Survey Assignments: X
   ...

🗑️  Starting deletion...
   ✓ Deleted X calculation runs
   ✓ Deleted X report snapshots
   ✓ Deleted X engineering reviews
   ✓ Deleted X survey assignments
   ✓ Deleted X audit log entries
   ✓ Deleted 51 surveys

✅ Transaction committed successfully

📊 AFTER DELETION - Verification Counts:
   Surveys: 0
   Engineering Reviews: 0
   Survey Assignments: 0
   ...

✅ ALL SURVEYS DELETED SUCCESSFULLY
```

---

## Method 2: Direct SQL Execution

### Option A: MySQL Command Line
```bash
mysql -u root -p besstimate < delete-all-surveys-db.sql
```
Enter password: `Lithon@123`

### Option B: MySQL Workbench
1. Open MySQL Workbench
2. Connect to: `localhost:3306` (user: `root`, password: `Lithon@123`)
3. Select database: `besstimate`
4. Open file: `delete-all-surveys-db.sql`
5. Execute the script (click ⚡ Execute button)
6. Review the output counts

---

## What Gets Deleted?

The deletion script removes data from these tables in order:

1. **calculation_runs** - All calculation history for surveys
2. **report_snapshots** - All saved report versions
3. **engineering_reviews** - All engineering review decisions
4. **survey_assignments** - All engineer assignments
5. **audit_logs** - All survey-related audit entries (optional)
6. **surveys** - All survey records

---

## Database Connection Details

From `.env.local`:
```
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=Lithon@123
DB_NAME=besstimate
```

---

## After Deletion - Browser Cleanup

### Step 1: Clear localStorage
Open browser console (F12) and run:
```javascript
localStorage.removeItem('besstimate_surveys_v2');
console.log('✅ localStorage cleared');
```

### Step 2: Hard refresh browser
Press: `Ctrl + Shift + R` (Windows) or `Cmd + Shift + R` (Mac)

### Step 3: Verify deletion
- Navigate to: `http://localhost:3000`
- Homepage should show: **0 surveys**
- No survey cards should be visible

---

## Creating New Surveys

After deletion, all new surveys will use the correct pricing:

### Minimum Package (1x Template)
- **Size**: 125kW / 261kWh
- **Price**: ₹38.50 lakhs Ex-GST
- **Use**: Minimum viable system for all projects

### Recommended Package (2x Template)
- **Size**: 250kW / 522kWh  
- **Price**: ₹77.00 lakhs Ex-GST
- **Use**: Standard recommendation

### Extended Package (3x Template)
- **Size**: 375kW / 783kWh
- **Price**: ₹115.50 lakhs Ex-GST
- **Use**: High-capacity needs

### Custom Sizing
For non-standard configurations like 250kW/1044kWh:
1. Click "Custom Sizing" button on report page
2. Adjust PCS multiplier and Battery Pack multiplier independently
3. Review pricing calculation
4. Double-click "Confirm Custom Size" to apply

---

## Verification Queries

After deletion, run these to verify:

```sql
-- Should return 0
SELECT COUNT(*) FROM surveys;

-- Should return 0 (all survey-related)
SELECT COUNT(*) FROM calculation_runs WHERE survey_id IS NOT NULL;
SELECT COUNT(*) FROM report_snapshots WHERE survey_id IS NOT NULL;
SELECT COUNT(*) FROM engineering_reviews WHERE survey_id IS NOT NULL;
SELECT COUNT(*) FROM survey_assignments WHERE survey_id IS NOT NULL;
```

---

## Rollback (NOT POSSIBLE)

⚠️ **There is NO rollback** for this operation. The deletion is permanent.

If you need to preserve data:
1. **DO NOT run the deletion script**
2. Create a database backup first:
   ```bash
   mysqldump -u root -p besstimate > besstimate_backup_$(date +%Y%m%d).sql
   ```
3. Then run the deletion if needed

---

## Troubleshooting

### Error: "Cannot delete or update a parent row"
- The script disables FK checks before deletion
- If error persists, check for additional FK constraints

### Error: "Access denied for user 'root'"
- Verify password in `.env.local`: `Lithon@123`
- Check MySQL server is running: `mysql -u root -p`

### Script hangs at confirmation
- Type exactly: `DELETE ALL` (case-sensitive)
- Press Enter

### Surveys still showing after deletion
1. Check database: `SELECT COUNT(*) FROM surveys;`
2. If 0, clear browser localStorage
3. Hard refresh browser: `Ctrl+Shift+R`

---

## Summary

**Before running deletion:**
- ✅ Backup database (optional but recommended)
- ✅ Confirm you want to delete ALL 51 surveys
- ✅ Understand this cannot be undone

**Run deletion:**
```bash
node delete-all-surveys-db.js
```

**After deletion:**
```javascript
// In browser console
localStorage.removeItem('besstimate_surveys_v2');
```
Then: `Ctrl+Shift+R` to refresh

**Result:**
- 0 surveys in database
- Clean slate for new surveys with correct ₹38.50L template pricing
- All new surveys will use 125kW/261kWh as minimum

---

## Files Created

1. **delete-all-surveys-db.sql** - SQL script for direct execution
2. **delete-all-surveys-db.js** - Node.js script with confirmation and verification
3. **DELETE_ALL_SURVEYS_GUIDE.md** - This comprehensive guide

Choose the method you're most comfortable with and execute carefully.
