#!/usr/bin/env python3
"""
Devices Table Test
Finds the correct column names for the devices table
"""

from supabase import create_client, Client
import os
from datetime import datetime, timedelta
import uuid

# Supabase configuration
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

def test_devices_table():
    """Test different column names for the devices table"""
    print("Testing Devices Table Schema...")
    
    try:
        # Initialize Supabase client
        supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
        print("✅ Supabase client initialized successfully")
        
        # Get a license ID to use for testing
        license_result = supabase.table('licenses').select('id').limit(1).execute()
        if not license_result.data:
            print("❌ No licenses found in database")
            return
        
        license_id = license_result.data[0]['id']
        print(f"Using license ID: {license_id}")
        
        # Test different possible column combinations
        test_configs = [
            {
                'name': 'Minimal columns',
                'data': {
                    'id': str(uuid.uuid4()),
                    'license_id': license_id,
                    'last_seen': datetime.now().isoformat(),
                    'is_active': True
                }
            },
            {
                'name': 'With device_id',
                'data': {
                    'id': str(uuid.uuid4()),
                    'license_id': license_id,
                    'device_id': 'test-device-123',
                    'last_seen': datetime.now().isoformat(),
                    'is_active': True
                }
            },
            {
                'name': 'With device_identifier',
                'data': {
                    'id': str(uuid.uuid4()),
                    'license_id': license_id,
                    'device_identifier': 'test-device-123',
                    'last_seen': datetime.now().isoformat(),
                    'is_active': True
                }
            },
            {
                'name': 'With machine_id',
                'data': {
                    'id': str(uuid.uuid4()),
                    'license_id': license_id,
                    'machine_id': 'test-device-123',
                    'last_seen': datetime.now().isoformat(),
                    'is_active': True
                }
            },
            {
                'name': 'With hardware_id',
                'data': {
                    'id': str(uuid.uuid4()),
                    'license_id': license_id,
                    'hardware_id': 'test-device-123',
                    'last_seen': datetime.now().isoformat(),
                    'is_active': True
                }
            }
        ]
        
        for config in test_configs:
            print(f"\nTesting: {config['name']}")
            try:
                result = supabase.table('devices').insert(config['data']).execute()
                print(f"✅ Success with columns: {list(config['data'].keys())}")
                
                # Clean up - delete the test record
                supabase.table('devices').delete().eq('id', config['data']['id']).execute()
                print("   Test record cleaned up")
                break
                
            except Exception as e:
                print(f"❌ Failed: {str(e)[:100]}...")
        
        print("\n✅ Devices table test completed!")
        
    except Exception as e:
        print(f"❌ Test failed: {e}")

if __name__ == "__main__":
    test_devices_table() 