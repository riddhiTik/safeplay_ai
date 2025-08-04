# SafePlayAI Supabase Schema Fix Guide

## 🔍 Issues Found After Reorganization

Based on the comprehensive system test, the following issues need to be fixed:

### ❌ Missing Tables (7 tables)
- `parents`
- `evidence` 
- `feedback`
- `subscriptions`
- `settings`
- `game_sessions`
- `ocr_status`

### ❌ Missing OCR Fields in devices table
- `ocr_installed`
- `ocr_license_key`
- `ocr_last_heartbeat`

### ❌ Missing OCR Functions (6 functions)
- `validate_device_license`
- `update_device_ocr_status`
- `update_ocr_heartbeat`
- `get_device_ocr_status`
- `mark_ocr_inactive`
- `record_ocr_error`

## 🎯 Solution Steps

### Step 1: Apply Database Migrations

The migration files exist but haven't been applied to the Supabase database. You need to apply them through the Supabase dashboard:

1. **Go to Supabase Dashboard**
   - URL: https://supabase.com/dashboard
   - Project: fkriutxzvkahljyrovvh

2. **Navigate to SQL Editor**
   - Click on "SQL Editor" in the left sidebar

3. **Apply Migrations in Order**
   - Copy and paste each migration file content into the SQL editor
   - Execute them in this order:

   **Migration 1: Device-Centric Schema**
   ```sql
   -- Copy content from: parent-app/supabase/migrations/20250801000000_device_centric_schema.sql
   ```

   **Migration 2: Add OCR Fields**
   ```sql
   -- Copy content from: parent-app/supabase/migrations/20250803000000_add_ocr_fields.sql
   ```

   **Migration 3: Create OCR Status Table**
   ```sql
   -- Copy content from: parent-app/supabase/migrations/20250803000001_create_ocr_status.sql
   ```

   **Migration 4: Create OCR Functions**
   ```sql
   -- Copy content from: parent-app/supabase/migrations/20250803000002_create_ocr_functions.sql
   ```

### Step 2: Verify Database Schema

After applying migrations, run the test script to verify everything is working:

```bash
python test_complete_system.py
```

### Step 3: Update Frontend Components

The database types have been updated to match the new schema. You may need to update some frontend components to work with the new structure:

1. **Check Parent Registration**
   - Update to include new fields: `country`, `country_code`, `emergency_contact_*`, etc.

2. **Check Device Management**
   - Update to include OCR fields and new device types

3. **Check Alert System**
   - Update to include new threat types and evidence

### Step 4: Test OCR Functionality

1. **Test OCR License Validation**
   ```bash
   python test_supabase_ocr.py
   ```

2. **Test Backend Integration**
   - Verify the backend can connect to the updated schema
   - Test device registration and monitoring

## 🔧 Alternative: Using Supabase CLI

If you have Supabase CLI installed:

```bash
# Install Supabase CLI
npm install -g supabase

# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref fkriutxzvkahljyrovvh

# Apply migrations
supabase db push
```

## 📊 Expected Results After Fix

After applying the migrations, you should see:

✅ **All 9 tables exist:**
- parents, devices, alerts, evidence, feedback, subscriptions, settings, game_sessions, ocr_status

✅ **All OCR fields in devices table:**
- ocr_installed, ocr_active, ocr_license_key, ocr_last_heartbeat

✅ **All 6 OCR functions exist:**
- validate_device_license, update_device_ocr_status, update_ocr_heartbeat, get_device_ocr_status, mark_ocr_inactive, record_ocr_error

✅ **Updated TypeScript types match schema**

## 🚀 Next Steps After Fix

1. **Test Frontend Application**
   - Start the parent app: `cd parent-app && npm run dev`
   - Test registration, device management, alerts

2. **Test OCR Application**
   - Test device registration and license validation
   - Test heartbeat and monitoring functionality

3. **Test Backend Integration**
   - Verify backend can connect to updated schema
   - Test incident reporting and alert generation

4. **Monitor for Issues**
   - Check for any TypeScript errors
   - Verify all components work with new schema

## 🆘 Troubleshooting

If you encounter issues:

1. **Check Supabase Dashboard**
   - Verify tables exist in Database > Tables
   - Check functions in Database > Functions

2. **Check RLS Policies**
   - Ensure Row Level Security is properly configured
   - Test with authenticated users

3. **Check TypeScript Errors**
   - Run `npm run build` in parent-app
   - Fix any type mismatches

4. **Test Database Connection**
   - Use the test scripts to verify connectivity
   - Check environment variables

## 📞 Support

If you need help with the migration process:

1. Check the Supabase documentation
2. Review the migration files for syntax
3. Test each migration step by step
4. Use the test scripts to verify results 