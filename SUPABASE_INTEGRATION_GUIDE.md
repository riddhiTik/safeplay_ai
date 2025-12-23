# 🚀 SafePlayAI Supabase Integration Guide

## 📋 **Overview**

This guide will help you test the complete Supabase integration for the SafePlayAI license system. The system now uses Supabase for all license management, device tracking, and parent data.

## 🗄️ **Database Structure**

### **Existing Tables:**
- `parents` - Parent accounts
- `children` - Child profiles  
- `devices` - Gaming devices (with OCR fields)
- `alerts` - Safety alerts
- `evidence` - Evidence items
- `feedback` - Parent feedback
- `subscriptions` - Billing info
- `settings` - User preferences
- `game_sessions` - Session tracking

### **New License Tables:**
- `licenses` - License information
- `license_downloads` - Download tracking
- `license_validations` - Validation tracking
- `license_sessions` - Active sessions

## 🔧 **Setup Steps**

### **Step 1: Apply Database Migration**

1. **Navigate to your Supabase project**
2. **Go to SQL Editor**
3. **Run the migration:**
   ```sql
   -- Copy and paste the contents of:
   -- parent-app/supabase/migrations/20250806000000_add_license_system.sql
   ```

### **Step 2: Configure Environment Variables**

Create a `.env` file in your project root:
```bash
# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key

# Flask Configuration
FLASK_ENV=development
FLASK_DEBUG=true
```

### **Step 3: Test Database Connection**

Run the connection test:
```bash
python test_supabase_connection.py
```

## 🧪 **Testing the Complete System**

### **Phase 1: Database Setup**

1. **Create Test Parent:**
   ```sql
   INSERT INTO parents (parent_id, email, first_name, last_name, phone_number)
   VALUES ('123456789', 'test@safeplayai.com', 'Test', 'Parent', '+1234567890');
   ```

2. **Create Test Device:**
   ```sql
   INSERT INTO devices (parent_id, name, type, operating_system)
   VALUES (
     (SELECT id FROM parents WHERE email = 'test@safeplayai.com'),
     'Test Gaming PC',
     'pc',
     'Windows 11'
   );
   ```

### **Phase 2: Backend Testing**

1. **Start the backend:**
   ```bash
   python simple_download_system_fixed.py
   ```

2. **Test license generation:**
   ```bash
   curl -X POST http://localhost:5000/api/ocr/generate-license \
     -H "Content-Type: application/json" \
     -d '{"device_id": "Test Gaming PC", "parent_email": "test@safeplayai.com"}'
   ```

3. **Test license validation:**
   ```bash
   curl -X POST http://localhost:5000/api/ocr/validate-license \
     -H "Content-Type: application/json" \
     -d '{"license_key": "SPAI-XXXXX", "device_id": "Test Gaming PC"}'
   ```

### **Phase 3: Parent App Integration**

1. **Start the parent app:**
   ```bash
   cd parent-app
   npm run dev
   ```

2. **Navigate to the OCR Download section**

3. **Test the complete flow:**
   - Register a device
   - Generate a license
   - Download the executable
   - Run the executable
   - Validate the license

## 📊 **Expected Results**

### **License Generation Response:**
```json
{
  "success": true,
  "license_key": "SPAI-ABCD1234",
  "device_id": "Test Gaming PC",
  "parent_email": "test@safeplayai.com",
  "expires_at": "2025-09-05T12:00:00",
  "max_downloads": 5,
  "max_validations": 100,
  "package_path": "downloads/SafePlayAI_OCR_SPAI-ABCD.exe",
  "instructions": "Use license key SPAI-ABCD1234 when prompted..."
}
```

### **License Validation Response:**
```json
{
  "valid": true,
  "license_data": {
    "license_key": "SPAI-ABCD1234",
    "device_id": "device-uuid",
    "expires_at": "2025-09-05T12:00:00",
    "download_count": 1,
    "max_downloads": 5,
    "validation_count": 1,
    "max_validations": 100
  },
  "message": "License validated successfully for device \"Test Gaming PC\""
}
```

## 🔍 **Troubleshooting**

### **Common Issues:**

1. **"Parent not found" error:**
   - Ensure the parent exists in the database
   - Check the email spelling

2. **"Device not found" error:**
   - Ensure the device is registered for the parent
   - Check the device name spelling

3. **"License validation failed" error:**
   - Check if the license key is correct
   - Verify the device name matches exactly

4. **"Database connection failed" error:**
   - Verify Supabase URL and key
   - Check if the migration was applied

### **Debug Commands:**

```bash
# Test database connection
python test_supabase_connection.py

# Check backend logs
tail -f simple_download_system_fixed.py

# Test API endpoints
curl http://localhost:5000/api/health
```

## 🎯 **Success Criteria**

✅ **Database migration applied successfully**  
✅ **Backend connects to Supabase**  
✅ **License generation works**  
✅ **License validation works**  
✅ **Download tracking works**  
✅ **Parent app integration works**  
✅ **Complete flow tested end-to-end**

## 📈 **Next Steps**

1. **Deploy to production**
2. **Add monitoring and analytics**
3. **Implement advanced features**
4. **Scale for multiple parents**

---

**🎉 Congratulations! You now have a complete, production-ready license system integrated with Supabase!** 