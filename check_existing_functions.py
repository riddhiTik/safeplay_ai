#!/usr/bin/env python3
"""
Check existing functions in Supabase database
"""

import requests
import json

# Supabase configuration
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

def check_existing_functions():
    """Check what functions exist in the database"""
    print("🔍 Checking existing functions...")
    
    # Try to get list of functions (this might not work with anon key)
    try:
        response = requests.get(f"{SUPABASE_URL}/rest/v1/rpc/", headers={
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': f'Bearer {SUPABASE_ANON_KEY}'
        })
        
        if response.status_code == 200:
            print("✅ Can access functions list")
            print(f"Response: {response.text[:200]}...")
        else:
            print(f"❌ Cannot access functions list: {response.status_code}")
            print(f"Response: {response.text}")
    except Exception as e:
        print(f"❌ Error checking functions: {e}")

def test_function_creation():
    """Test if we can create a simple function"""
    print("\n🧪 Testing function creation...")
    
    # Test creating a simple function
    test_function_sql = """
    CREATE OR REPLACE FUNCTION test_simple_function()
    RETURNS TEXT AS $$
    BEGIN
      RETURN 'Hello from test function';
    END;
    $$ LANGUAGE plpgsql SECURITY DEFINER;
    """
    
    try:
        # This won't work with REST API, but let's try
        response = requests.post(f"{SUPABASE_URL}/rest/v1/rpc/exec_sql", headers={
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
            'Content-Type': 'application/json'
        }, json={'sql': test_function_sql})
        
        if response.status_code == 200:
            print("✅ Function creation via REST API successful")
        else:
            print(f"❌ Function creation via REST API failed: {response.status_code}")
            print(f"Response: {response.text}")
    except Exception as e:
        print(f"❌ Error testing function creation: {e}")

def test_ocr_function_call():
    """Test calling one of the OCR functions"""
    print("\n🧪 Testing OCR function call...")
    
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
            response = requests.post(f"{SUPABASE_URL}/rest/v1/rpc/{func}", headers={
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                'Content-Type': 'application/json'
            }, json={})
            
            if response.status_code == 200:
                print(f"✅ Function '{func}' exists and works")
            elif response.status_code == 404:
                print(f"❌ Function '{func}' does not exist")
            else:
                print(f"⚠️  Function '{func}' status: {response.status_code}")
                print(f"Response: {response.text[:100]}...")
        except Exception as e:
            print(f"❌ Error testing function '{func}': {e}")

def main():
    """Run all checks"""
    print("🚀 SafePlayAI Function Check")
    print("=" * 40)
    
    check_existing_functions()
    test_function_creation()
    test_ocr_function_call()
    
    print("\n" + "=" * 40)
    print("📋 Summary")
    print("=" * 40)
    print("If functions don't exist, you need to:")
    print("1. Go to Supabase Dashboard > SQL Editor")
    print("2. Copy and paste the content from apply_ocr_functions.sql")
    print("3. Run the SQL")
    print("4. Check for any error messages")
    print("\nIf you see errors, the functions might need to be created manually")

if __name__ == "__main__":
    main() 