#!/usr/bin/env python3
"""
Test Supabase with real data
"""

import requests
import json
import uuid

# Supabase configuration
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

def get_real_data():
    """Get real data from Supabase"""
    print("🔍 Fetching real data from Supabase...")
    
    # Get parents
    try:
        response = requests.get(f"{SUPABASE_URL}/rest/v1/parents", headers={
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': f'Bearer {SUPABASE_ANON_KEY}'
        }, params={'select': 'id,email,first_name,last_name', 'limit': 5})
        
        if response.status_code == 200:
            parents = response.json()
            print(f"✅ Found {len(parents)} parents")
            for parent in parents:
                print(f"   - {parent.get('email', 'N/A')} ({parent.get('first_name', 'N/A')} {parent.get('last_name', 'N/A')})")
            return parents
        else:
            print(f"❌ Failed to get parents: {response.status_code}")
            return []
    except Exception as e:
        print(f"❌ Error getting parents: {e}")
        return []

def get_devices():
    """Get devices from Supabase"""
    try:
        response = requests.get(f"{SUPABASE_URL}/rest/v1/devices", headers={
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': f'Bearer {SUPABASE_ANON_KEY}'
        }, params={'select': 'id,name,parent_id,type,operating_system', 'limit': 10})
        
        if response.status_code == 200:
            devices = response.json()
            print(f"✅ Found {len(devices)} devices")
            for device in devices:
                print(f"   - {device.get('name', 'N/A')} ({device.get('type', 'N/A')})")
            return devices
        else:
            print(f"❌ Failed to get devices: {response.status_code}")
            return []
    except Exception as e:
        print(f"❌ Error getting devices: {e}")
        return []

def test_license_validation_with_real_data():
    """Test license validation with real data"""
    print("\n🧪 Testing license validation with real data...")
    
    parents = get_real_data()
    devices = get_devices()
    
    if not parents or not devices:
        print("❌ No real data available for testing")
        return
    
    # Use first parent and device
    parent = parents[0]
    device = devices[0]
    
    print(f"Testing with:")
    print(f"  Parent: {parent.get('email')}")
    print(f"  Device: {device.get('name')} ({device.get('id')})")
    
    # Test license validation
    test_data = {
        'p_device_id': device['id'],
        'p_license_key': 'TEST-LICENSE-123',
        'p_parent_email': parent['email']
    }
    
    try:
        response = requests.post(f"{SUPABASE_URL}/rest/v1/rpc/validate_device_license", headers={
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
            'Content-Type': 'application/json'
        }, json=test_data)
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ License validation result: {result}")
        else:
            print(f"⚠️  License validation status: {response.status_code}")
            print(f"Response: {response.text}")
    except Exception as e:
        print(f"❌ Error testing license validation: {e}")

def test_backend_with_real_data():
    """Test backend API with real data"""
    print("\n🧪 Testing backend API with real data...")
    
    parents = get_real_data()
    devices = get_devices()
    
    if not parents or not devices:
        print("❌ No real data available for testing")
        return
    
    parent = parents[0]
    device = devices[0]
    
    # Test backend license validation
    test_data = {
        'device_id': device['id'],
        'license_key': 'TEST-LICENSE-123',
        'parent_email': parent['email']
    }
    
    try:
        response = requests.post('http://localhost:5000/api/ocr/validate', headers={
            'Content-Type': 'application/json'
        }, json=test_data)
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ Backend license validation: {result}")
        else:
            print(f"⚠️  Backend license validation status: {response.status_code}")
            print(f"Response: {response.text}")
    except Exception as e:
        print(f"❌ Error testing backend: {e}")

def main():
    """Run all tests"""
    print("🚀 Real Data Supabase Test")
    print("=" * 50)
    
    # Get real data
    parents = get_real_data()
    devices = get_devices()
    
    if parents and devices:
        # Test with real data
        test_license_validation_with_real_data()
        test_backend_with_real_data()
    else:
        print("❌ No real data found. You may need to:")
        print("   1. Create test users in the app")
        print("   2. Register some devices")
        print("   3. Set up subscriptions")
    
    print("\n" + "=" * 50)
    print("📊 Test completed!")

if __name__ == "__main__":
    main() 