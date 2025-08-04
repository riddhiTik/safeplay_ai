#!/usr/bin/env python3
"""
Quick test to verify the API is working
"""

import requests
import json

def test_api():
    print("🧪 Testing API endpoints...")
    
    # Test health endpoint
    try:
        response = requests.get("http://localhost:5000/api/health")
        print(f"✅ Health check: {response.status_code}")
        if response.status_code == 200:
            print(f"   Response: {response.json()}")
    except Exception as e:
        print(f"❌ Health check failed: {e}")
        return False
    
    # Test license generation
    try:
        data = {
            'device_id': 'test-device-123',
            'parent_email': 'test@example.com',
            'platform': 'windows'
        }
        
        response = requests.post("http://localhost:5000/api/ocr/generate-license", json=data)
        print(f"✅ License generation: {response.status_code}")
        
        if response.status_code == 200:
            result = response.json()
            print(f"   License key: {result.get('license_key')}")
            print(f"   Download URL: {result.get('download_url')}")
            return True
        else:
            print(f"   Error: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ License generation failed: {e}")
        return False

if __name__ == "__main__":
    success = test_api()
    if success:
        print("\n🎉 API is working correctly!")
    else:
        print("\n❌ API has issues!") 