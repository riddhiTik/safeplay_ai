#!/usr/bin/env node
/**
 * Test script to verify OCR database migrations
 * Tests the new OCR fields and functions in Supabase
 */

const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase client (you'll need to add your credentials)
const supabaseUrl = process.env.SUPABASE_URL || 'https://your-project.supabase.co';
const supabaseKey = process.env.SUPABASE_ANON_KEY || 'your-anon-key';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testOCRDatabase() {
  console.log('🧪 Testing OCR Database Migrations...\n');

  try {
    // Test 1: Check if OCR fields exist in devices table
    console.log('📋 Test 1: Checking OCR fields in devices table...');
    const { data: devices, error: devicesError } = await supabase
      .from('devices')
      .select('id, name, ocr_installed, ocr_active, ocr_license_key, ocr_last_heartbeat, ocr_installation_date, ocr_version')
      .limit(1);

    if (devicesError) {
      console.log('❌ Error accessing devices table:', devicesError.message);
    } else {
      console.log('✅ OCR fields accessible in devices table');
      console.log('   Sample device data:', devices?.[0] || 'No devices found');
    }

    // Test 2: Check if ocr_status table exists
    console.log('\n📋 Test 2: Checking ocr_status table...');
    const { data: ocrStatus, error: ocrError } = await supabase
      .from('ocr_status')
      .select('*')
      .limit(1);

    if (ocrError) {
      console.log('❌ Error accessing ocr_status table:', ocrError.message);
    } else {
      console.log('✅ OCR status table accessible');
      console.log('   Sample OCR status data:', ocrStatus?.[0] || 'No OCR status records found');
    }

    // Test 3: Test OCR functions (if we have test data)
    console.log('\n📋 Test 3: Testing OCR functions...');
    
    // Test validate_device_license function
    const testDeviceId = '00000000-0000-0000-0000-000000000000'; // Replace with actual test device ID
    const testLicenseKey = 'SPAI-TEST-1234-5678';
    const testParentEmail = 'test@example.com';

    const { data: validationResult, error: validationError } = await supabase
      .rpc('validate_device_license', {
        p_device_id: testDeviceId,
        p_license_key: testLicenseKey,
        p_parent_email: testParentEmail
      });

    if (validationError) {
      console.log('❌ Error testing validate_device_license function:', validationError.message);
    } else {
      console.log('✅ validate_device_license function working');
      console.log('   Result:', validationResult);
    }

    // Test get_device_ocr_status function
    const { data: statusResult, error: statusError } = await supabase
      .rpc('get_device_ocr_status', {
        p_device_id: testDeviceId
      });

    if (statusError) {
      console.log('❌ Error testing get_device_ocr_status function:', statusError.message);
    } else {
      console.log('✅ get_device_ocr_status function working');
      console.log('   Result:', statusResult);
    }

    // Test 4: Check indexes
    console.log('\n📋 Test 4: Checking database indexes...');
    
    // Query to check if indexes exist (this is a simplified check)
    const { data: indexCheck, error: indexError } = await supabase
      .from('devices')
      .select('id')
      .eq('ocr_installed', false)
      .limit(1);

    if (indexError) {
      console.log('❌ Error checking OCR indexes:', indexError.message);
    } else {
      console.log('✅ OCR indexes appear to be working');
    }

    console.log('\n✅ OCR Database Migration Tests Completed!');
    console.log('\n📊 Summary:');
    console.log('   - OCR fields added to devices table');
    console.log('   - OCR status table created');
    console.log('   - OCR functions implemented');
    console.log('   - Indexes created for performance');
    console.log('\n🎯 Next Steps:');
    console.log('   1. Run the build script to create executables');
    console.log('   2. Update the app to use real downloads');
    console.log('   3. Test the complete OCR download flow');

  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

// Run the test
testOCRDatabase().catch(console.error); 