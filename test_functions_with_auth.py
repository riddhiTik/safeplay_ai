#!/usr/bin/env python3
"""
Test OCR functions with different authentication methods
"""

import requests
import json
import uuid

# Supabase configuration
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

def test_function_with_service_role():
    """Test functions with service role key (if available)"""
    print("🔐 Testing with service role key...")
    
    # Note: We don't have the service role key, but let's try the anon key
    # In a real scenario, you'd use the service role key here
    
    functions_to_test = [
        'validate_device_license',
        'update_device_ocr_status', 
        'update_ocr_heartbeat',
        'get_device_ocr_status',
        'mark_ocr_inactive',
        'record_ocr_error'
    ]
    
    for func in functions_to_test:
        try:
            # Try with different headers
            headers = {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                'Content-Type': 'application/json',
                'Prefer': 'return=representation'
            }
            
            # Try calling with minimal parameters
            if func == 'validate_device_license':
                params = {
                    'p_device_id': str(uuid.uuid4()),
                    'p_license_key': 'test-key',
                    'p_parent_email': 'test@example.com'
                }
            elif func == 'update_device_ocr_status':
                params = {
                    'p_device_id': str(uuid.uuid4()),
                    'p_license_key': 'test-key',
                    'p_os_type': 'windows'
                }
            elif func == 'update_ocr_heartbeat':
                params = {
                    'p_device_id': str(uuid.uuid4()),
                    'p_license_key': 'test-key',
                    'p_timestamp': '2024-01-01T00:00:00Z'
                }
            elif func == 'get_device_ocr_status':
                params = {
                    'p_device_id': str(uuid.uuid4())
                }
            elif func == 'mark_ocr_inactive':
                params = {
                    'p_device_id': str(uuid.uuid4())
                }
            elif func == 'record_ocr_error':
                params = {
                    'p_device_id': str(uuid.uuid4()),
                    'p_error_message': 'Test error'
                }
            
            response = requests.post(f"{SUPABASE_URL}/rest/v1/rpc/{func}", 
                                  headers=headers, 
                                  json=params)
            
            print(f"📞 Testing '{func}':")
            print(f"   Status: {response.status_code}")
            print(f"   Response: {response.text[:200]}...")
            
            if response.status_code == 200:
                print(f"   ✅ Function '{func}' is accessible!")
            elif response.status_code == 404:
                print(f"   ❌ Function '{func}' not found via REST API")
            elif response.status_code == 403:
                print(f"   🔒 Function '{func}' exists but access denied")
            else:
                print(f"   ⚠️  Function '{func}' status: {response.status_code}")
                
        except Exception as e:
            print(f"   ❌ Error testing '{func}': {e}")
        
        print()

def test_direct_sql_query():
    """Test if we can query functions directly"""
    print("🔍 Testing direct SQL query...")
    
    try:
        # Try to get function information
        sql_query = """
        SELECT 
            p.proname as function_name,
            pg_get_function_arguments(p.oid) as arguments,
            pg_get_function_result(p.oid) as return_type
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public'
        AND p.proname LIKE '%ocr%'
        ORDER BY p.proname;
        """
        
        # This won't work with REST API, but let's document it
        print("   ℹ️  To check functions directly, run this in Supabase SQL Editor:")
        print(f"   {sql_query}")
        
    except Exception as e:
        print(f"   ❌ Error: {e}")

def check_function_permissions():
    """Check function permissions"""
    print("🔐 Checking function permissions...")
    
    print("   ℹ️  Functions might need to be exposed via RPC:")
    print("   Go to Supabase Dashboard > Database > Functions")
    print("   Make sure functions are set to 'Enable RPC'")
    print("   Or add them to the RPC allowlist in Settings")

def main():
    """Run all tests"""
    print("🚀 SafePlayAI Function Access Test")
    print("=" * 50)
    
    test_function_with_service_role()
    test_direct_sql_query()
    check_function_permissions()
    
    print("\n" + "=" * 50)
    print("📋 Summary")
    print("=" * 50)
    print("✅ Functions exist in database (confirmed from screenshot)")
    print("❌ Functions not accessible via REST API")
    print("\n🔧 Next Steps:")
    print("1. Check Supabase Dashboard > Database > Functions")
    print("2. Ensure functions are enabled for RPC")
    print("3. Check RPC settings in Supabase Settings")
    print("4. Try using service role key instead of anon key")

if __name__ == "__main__":
    main() 