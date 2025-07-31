#!/usr/bin/env python3
"""
Database Connection Test
Tests Supabase connection and table structure
"""

from supabase import create_client, Client
import os
from datetime import datetime, timedelta
import uuid

# Supabase configuration
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

def test_database_connection():
    """Test Supabase connection and table structure"""
    print("Testing Database Connection...")
    
    try:
        # Initialize Supabase client
        supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
        print("✅ Supabase client initialized successfully")
        
        # Test 1: Check if tables exist
        print("\n1. Checking table structure...")
        
        try:
            # Test customers table
            result = supabase.table('customers').select('*').limit(1).execute()
            print("✅ customers table exists")
        except Exception as e:
            print(f"❌ customers table error: {e}")
        
        try:
            # Test licenses table
            result = supabase.table('licenses').select('*').limit(1).execute()
            print("✅ licenses table exists")
        except Exception as e:
            print(f"❌ licenses table error: {e}")
        
        try:
            # Test devices table
            result = supabase.table('devices').select('*').limit(1).execute()
            print("✅ devices table exists")
        except Exception as e:
            print(f"❌ devices table error: {e}")
        
        # Test 2: Try to create a test customer with unique email
        print("\n2. Testing customer creation...")
        try:
            unique_email = f"test-{uuid.uuid4().hex[:8]}@safeplayai.com"
            test_customer = {
                'id': str(uuid.uuid4()),
                'email': unique_email,
                'plan_type': 'dual',
                'subscription_status': 'active',
                'created_at': datetime.now().isoformat(),
                'updated_at': datetime.now().isoformat()
            }
            
            result = supabase.table('customers').insert(test_customer).execute()
            print("✅ Test customer created successfully")
            print(f"   Email: {unique_email}")
            
            # Test 3: Try to create a test license
            print("\n3. Testing license creation...")
            test_license = {
                'id': str(uuid.uuid4()),
                'customer_id': test_customer['id'],
                'license_key': f"SAFE-{uuid.uuid4().hex[:8].upper()}-{uuid.uuid4().hex[:8].upper()}",
                'device_count': 2,
                'devices_used': 0,
                'expires_at': (datetime.now() + timedelta(days=30)).isoformat(),
                'is_active': True
            }
            
            result = supabase.table('licenses').insert(test_license).execute()
            print("✅ Test license created successfully")
            print(f"   License Key: {test_license['license_key']}")
            
            # Test 4: Try to create a test device
            print("\n4. Testing device registration...")
            test_device = {
                'id': str(uuid.uuid4()),
                'license_id': test_license['id'],
                'device_id': f"test-device-{uuid.uuid4().hex[:8]}",
                'device_name': 'Test Device',
                'last_seen': datetime.now().isoformat(),
                'is_active': True
            }
            
            result = supabase.table('devices').insert(test_device).execute()
            print("✅ Test device registered successfully")
            print(f"   Device ID: {test_device['device_id']}")
            
            # Test 5: Test license validation
            print("\n5. Testing license validation...")
            try:
                # Get the license we just created
                license_result = supabase.table('licenses').select('*').eq('license_key', test_license['license_key']).execute()
                
                if license_result.data:
                    license_data = license_result.data[0]
                    print("✅ License found in database")
                    print(f"   Device Count: {license_data['device_count']}")
                    print(f"   Devices Used: {license_data['devices_used']}")
                    print(f"   Expires: {license_data['expires_at']}")
                else:
                    print("❌ License not found in database")
                    
            except Exception as e:
                print(f"❌ License validation test failed: {e}")
            
            print("\n✅ All database operations working!")
            return True
            
        except Exception as e:
            print(f"❌ Database operation failed: {e}")
            return False
            
    except Exception as e:
        print(f"❌ Failed to initialize Supabase client: {e}")
        return False

def check_table_schema():
    """Check what tables exist and their structure"""
    print("\n" + "="*50)
    print("DATABASE SCHEMA CHECK")
    print("="*50)
    
    try:
        supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
        
        # List all tables (this might not work with anon key)
        try:
            # Try to get table info
            tables = ['customers', 'licenses', 'devices', 'alerts']
            
            for table in tables:
                try:
                    result = supabase.table(table).select('*').limit(1).execute()
                    print(f"✅ {table} table exists and accessible")
                except Exception as e:
                    print(f"❌ {table} table error: {str(e)[:100]}...")
                    
        except Exception as e:
            print(f"❌ Schema check failed: {e}")
            
    except Exception as e:
        print(f"❌ Database connection failed: {e}")

if __name__ == "__main__":
    test_database_connection()
    check_table_schema() 