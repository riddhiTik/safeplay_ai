#!/usr/bin/env python3
"""
Setup Script for SafePlayAI Supabase Integration
This script helps you set up and test the complete Supabase integration
"""

import os
import sys
from supabase import create_client, Client

def print_header(title):
    """Print a formatted header"""
    print("\n" + "=" * 60)
    print(f"🚀 {title}")
    print("=" * 60)

def print_step(step_num, description):
    """Print a formatted step"""
    print(f"\n📋 Step {step_num}: {description}")
    print("-" * 40)

def check_environment():
    """Check if environment variables are set"""
    print_step(1, "Checking Environment Variables")
    
    supabase_url = os.getenv('SUPABASE_URL')
    supabase_key = os.getenv('SUPABASE_ANON_KEY')
    
    if not supabase_url or supabase_url == 'https://your-project.supabase.co':
        print("❌ SUPABASE_URL not set or using default value")
        print("   Please set your Supabase URL in environment variables")
        return False
    
    if not supabase_key or supabase_key == 'your-anon-key':
        print("❌ SUPABASE_ANON_KEY not set or using default value")
        print("   Please set your Supabase anon key in environment variables")
        return False
    
    print("✅ Environment variables are properly configured")
    print(f"   URL: {supabase_url}")
    print(f"   Key: {supabase_key[:10]}...")
    return True

def test_supabase_connection():
    """Test the Supabase connection"""
    print_step(2, "Testing Supabase Connection")
    
    try:
        supabase_url = os.getenv('SUPABASE_URL')
        supabase_key = os.getenv('SUPABASE_ANON_KEY')
        supabase: Client = create_client(supabase_url, supabase_key)
        
        # Test basic connection
        print("🔍 Testing connection...")
        
        # Test if we can access the database
        result = supabase.table('parents').select('count').limit(1).execute()
        print("✅ Successfully connected to Supabase")
        
        return True, supabase
        
    except Exception as e:
        print(f"❌ Failed to connect to Supabase: {e}")
        return False, None

def check_migration_status(supabase):
    """Check if the license system migration has been applied"""
    print_step(3, "Checking Migration Status")
    
    try:
        # Check if licenses table exists
        result = supabase.table('licenses').select('count').limit(1).execute()
        print("✅ Licenses table exists")
        
        # Check if license functions exist
        try:
            result = supabase.rpc('generate_license_key').execute()
            print("✅ generate_license_key function exists")
        except Exception as e:
            print("❌ generate_license_key function not found")
            print("   Please apply the migration: parent-app/supabase/migrations/20250806000000_add_license_system.sql")
            return False
        
        try:
            result = supabase.rpc('validate_license', {
                'p_license_key': 'TEST',
                'p_device_name': 'TEST',
                'p_parent_email': 'test@example.com'
            }).execute()
            print("✅ validate_license function exists")
        except Exception as e:
            print("❌ validate_license function not found")
            print("   Please apply the migration: parent-app/supabase/migrations/20250806000000_add_license_system.sql")
            return False
        
        return True
        
    except Exception as e:
        print(f"❌ Error checking migration status: {e}")
        print("   Please apply the migration: parent-app/supabase/migrations/20250806000000_add_license_system.sql")
        return False

def create_test_data(supabase):
    """Create test parent and device for testing"""
    print_step(4, "Creating Test Data")
    
    try:
        # Check if test parent exists
        parent_result = supabase.table('parents').select('id').eq('email', 'test@safeplayai.com').execute()
        
        if parent_result.data:
            print("✅ Test parent already exists")
            parent_id = parent_result.data[0]['id']
        else:
            print("📝 Creating test parent...")
            parent_data = {
                'parent_id': '123456789',
                'email': 'test@safeplayai.com',
                'first_name': 'Test',
                'last_name': 'Parent',
                'phone_number': '+1234567890'
            }
            result = supabase.table('parents').insert(parent_data).execute()
            parent_id = result.data[0]['id']
            print("✅ Test parent created")
        
        # Check if test device exists
        device_result = supabase.table('devices').select('id').eq('name', 'Test Gaming PC').eq('parent_id', parent_id).execute()
        
        if device_result.data:
            print("✅ Test device already exists")
            device_id = device_result.data[0]['id']
        else:
            print("📝 Creating test device...")
            device_data = {
                'parent_id': parent_id,
                'name': 'Test Gaming PC',
                'type': 'pc',
                'operating_system': 'Windows 11'
            }
            result = supabase.table('devices').insert(device_data).execute()
            device_id = result.data[0]['id']
            print("✅ Test device created")
        
        return True, parent_id, device_id
        
    except Exception as e:
        print(f"❌ Error creating test data: {e}")
        return False, None, None

def test_license_generation(supabase, parent_id, device_id):
    """Test license generation"""
    print_step(5, "Testing License Generation")
    
    try:
        result = supabase.rpc('generate_device_license', {
            'p_parent_id': parent_id,
            'p_device_id': device_id,
            'p_platform': 'windows',
            'p_parent_email': 'test@safeplayai.com'
        }).execute()
        
        if result.data and result.data.get('success'):
            print("✅ License generation works!")
            print(f"   License Key: {result.data['license_key']}")
            print(f"   Device: {result.data['device_id']}")
            print(f"   Expires: {result.data['expires_at']}")
            return True, result.data['license_key']
        else:
            print(f"❌ License generation failed: {result.data}")
            return False, None
            
    except Exception as e:
        print(f"❌ Error testing license generation: {e}")
        return False, None

def test_license_validation(supabase, license_key):
    """Test license validation"""
    print_step(6, "Testing License Validation")
    
    try:
        result = supabase.rpc('validate_license', {
            'p_license_key': license_key,
            'p_device_name': 'Test Gaming PC',
            'p_parent_email': 'test@safeplayai.com'
        }).execute()
        
        if result.data and result.data.get('valid'):
            print("✅ License validation works!")
            print(f"   Message: {result.data['message']}")
            return True
        else:
            print(f"❌ License validation failed: {result.data}")
            return False
            
    except Exception as e:
        print(f"❌ Error testing license validation: {e}")
        return False

def main():
    """Main setup function"""
    print_header("SafePlayAI Supabase Integration Setup")
    
    # Step 1: Check environment
    if not check_environment():
        print("\n❌ Please set up your environment variables first:")
        print("   SUPABASE_URL=https://your-project.supabase.co")
        print("   SUPABASE_ANON_KEY=your-anon-key")
        return
    
    # Step 2: Test connection
    connection_ok, supabase = test_supabase_connection()
    if not connection_ok:
        print("\n❌ Cannot proceed without Supabase connection")
        return
    
    # Step 3: Check migration
    migration_ok = check_migration_status(supabase)
    if not migration_ok:
        print("\n❌ Please apply the migration first")
        print("   Go to your Supabase project → SQL Editor")
        print("   Run the migration: parent-app/supabase/migrations/20250806000000_add_license_system.sql")
        return
    
    # Step 4: Create test data
    data_ok, parent_id, device_id = create_test_data(supabase)
    if not data_ok:
        print("\n❌ Cannot proceed without test data")
        return
    
    # Step 5: Test license generation
    gen_ok, license_key = test_license_generation(supabase, parent_id, device_id)
    if not gen_ok:
        print("\n❌ License generation test failed")
        return
    
    # Step 6: Test license validation
    val_ok = test_license_validation(supabase, license_key)
    if not val_ok:
        print("\n❌ License validation test failed")
        return
    
    # Success!
    print_header("🎉 Setup Complete!")
    print("✅ Supabase integration is working correctly")
    print("✅ License system is ready for testing")
    print("✅ You can now test the complete flow through the parent app")
    
    print("\n📋 Next Steps:")
    print("1. Start the backend: python simple_download_system_fixed.py")
    print("2. Start the parent app: cd parent-app && npm run dev")
    print("3. Test the complete flow through the parent app")

if __name__ == "__main__":
    main() 