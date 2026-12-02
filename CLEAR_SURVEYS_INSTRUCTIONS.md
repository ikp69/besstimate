# How to Delete All Surveys

**Purpose:** Clear all existing survey data before creating new surveys with updated pricing.

---

## 🚀 Quick Method (Browser Console)

### Step 1: Open Browser Console

Press `F12` or `Ctrl + Shift + I` (Windows/Linux) or `Cmd + Option + I` (Mac)

Click on the **"Console"** tab

### Step 2: Paste This Code

```javascript
// Delete all surveys from localStorage and database
(async function() {
  console.log('🗑️ Deleting all surveys...');
  
  // Clear localStorage
  localStorage.removeItem('besstimate_surveys_v2');
  console.log('✅ localStorage cleared');
  
  // Delete from database
  try {
    const res = await fetch('/api/surveys');
    const data = await res.json();
    const surveys = data.surveys || [];
    
    for (const survey of surveys) {
      await fetch(`/api/surveys/${survey.id}`, { method: 'DELETE' });
      console.log(`✅ Deleted: ${survey.id}`);
    }
    
    console.log(`✅ Deleted ${surveys.length} surveys from database`);
  } catch (e) {
    console.error('⚠️ Database deletion failed:', e);
  }
  
  console.log('✅ Done! Refresh the page.');
})();
```

### Step 3: Press Enter

Wait for confirmation messages.

### Step 4: Refresh Page

Press `Ctrl + R` or `F5`

---

## 🔧 Alternative Method (Admin UI)

If you have access to the Admin panel:

1. Navigate to: `http://localhost:3000/admin`
2. Login as admin
3. You'll see all surveys listed
4. Click the delete button (🗑️) on each survey
5. Confirm deletion

**Note:** This method requires clicking each survey individually.

---

## 🛠️ Manual Method (Direct File Edit)

If the above methods don't work, you can manually clear the data:

### For localStorage:

1. Open DevTools: `F12`
2. Go to **Application** tab (Chrome) or **Storage** tab (Firefox)
3. Expand **Local Storage** → `http://localhost:3000`
4. Find key: `besstimate_surveys_v2`
5. Right-click → **Delete**

### For Database:

The database likely uses Supabase or similar. You would need to:
1. Access your database admin panel
2. Navigate to the `surveys` table
3. Delete all rows

---

## ✅ Verification

After deletion, verify:

1. Go to `http://localhost:3000`
2. The homepage should show:
   - **Total Surveys: 0**
   - **Pending Review: 0**
   - Empty list of surveys

---

## 🎯 Why Delete Old Surveys?

Old surveys were created with:
- ❌ Old pricing: ₹17,894/kWh, ₹9,000/kW
- ❌ Old calculations
- ❌ Inconsistent data

New surveys will use:
- ✅ New pricing: ₹8,851/kWh, ₹12,320/kW
- ✅ Template: 125kW/261kWh = ₹38.50L
- ✅ Consistent calculations
- ✅ Proper multiplier-based sizing

---

## 📝 After Deletion

When you create a new survey:

1. Click "Start New Survey" on homepage
2. It will use **new pricing** automatically
3. All calculations will be correct
4. No old cached data

---

## ⚠️ Important Notes

- This action **CANNOT be undone**
- All survey data will be permanently deleted
- Make sure you don't need any existing surveys
- Consider exporting important surveys before deletion

---

## 🔒 Safety Check

Before running the deletion script, make sure:

- [ ] You've backed up any important survey data
- [ ] You understand this is permanent
- [ ] You're ready to start fresh with new surveys

---

## 📞 If Something Goes Wrong

If the deletion fails:

1. **Check browser console** for error messages
2. **Try clearing cache**: `Ctrl + Shift + Delete`
3. **Restart dev server**: Stop (`Ctrl+C`) and run `npm run dev`
4. **Check database access**: Ensure you have permission to delete

---

## ✅ Expected Result

After successful deletion:

```
📊 Total Surveys: 0
⏳ Pending Review: 0

📋 No surveys found
Create a new survey to get started
```

---

**Ready to delete?** Use the Quick Method above! 🚀
