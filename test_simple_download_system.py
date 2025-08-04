#!/usr/bin/env python3
"""
Test script for the Simple Download System
"""

import requests
import json
import time

BASE_URL = "http://localhost:5000"

def test_health():
    """Test the health endpoint"""
    print("🧪 Testing health endpoint...")
    
    try:
        response = requests.get(f"{BASE_URL}/api/health")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Health check passed: {data}")
            return True
        else:
            print(f"❌ Health check failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Health check error: {e}")
        return False

def test_generate_license():
    """Test license generation"""
    print("\n🧪 Testing license generation...")
    
    try:
        data = {
            'device_id': 'test-device-123',
            'parent_email': 'test@example.com',
            'platform': 'windows'
        }
        
        response = requests.post(f"{BASE_URL}/api/ocr/generate-license", json=data)
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ License generated successfully:")
            print(f"   License Key: {result['license_key']}")
            print(f"   Download URL: {result['download_url']}")
            print(f"   Expires: {result['expires_at']}")
            return result['license_key']
        else:
            print(f"❌ License generation failed: {response.status_code}")
            print(f"   Response: {response.text}")
            return None
    except Exception as e:
        print(f"❌ License generation error: {e}")
        return None

def test_validate_license(license_key):
    """Test license validation"""
    print(f"\n🧪 Testing license validation for: {license_key}")
    
    try:
        data = {
            'license_key': license_key,
            'device_id': 'test-device-123'
        }
        
        response = requests.post(f"{BASE_URL}/api/ocr/validate-license", json=data)
        
        if response.status_code == 200:
            result = response.json()
            if result.get('valid'):
                print(f"✅ License validation successful")
                return True
            else:
                print(f"❌ License validation failed: {result.get('error')}")
                return False
        else:
            print(f"❌ License validation request failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ License validation error: {e}")
        return False

def test_download_with_license(license_key):
    """Test downloading with license"""
    print(f"\n🧪 Testing download with license: {license_key}")
    
    try:
        url = f"{BASE_URL}/api/ocr/download/windows?license={license_key}&device_id=test-device-123"
        response = requests.get(url)
        
        if response.status_code == 200:
            print(f"✅ Download successful")
            print(f"   Content-Type: {response.headers.get('Content-Type')}")
            print(f"   Content-Length: {response.headers.get('Content-Length')}")
            return True
        else:
            print(f"❌ Download failed: {response.status_code}")
            print(f"   Response: {response.text}")
            return False
    except Exception as e:
        print(f"❌ Download error: {e}")
        return False

def test_license_info(license_key):
    """Test getting license information"""
    print(f"\n🧪 Testing license info for: {license_key}")
    
    try:
        response = requests.get(f"{BASE_URL}/api/licenses/{license_key}")
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ License info retrieved:")
            print(f"   Device ID: {result['device_id']}")
            print(f"   Parent Email: {result['parent_email']}")
            print(f"   Created: {result['created_at']}")
            print(f"   Expires: {result['expires_at']}")
            print(f"   Used: {result['used']}")
            return True
        else:
            print(f"❌ License info failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ License info error: {e}")
        return False

def test_used_license_validation(license_key):
    """Test that a used license cannot be used again"""
    print(f"\n🧪 Testing used license validation: {license_key}")
    
    try:
        data = {
            'license_key': license_key,
            'device_id': 'test-device-123'
        }
        
        response = requests.post(f"{BASE_URL}/api/ocr/validate-license", json=data)
        
        if response.status_code == 200:
            result = response.json()
            if not result.get('valid') and 'already used' in result.get('error', ''):
                print(f"✅ Used license correctly rejected")
                return True
            else:
                print(f"❌ Used license should have been rejected")
                return False
        else:
            print(f"❌ Used license validation request failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Used license validation error: {e}")
        return False

def main():
    """Run all tests"""
    print("🚀 Testing Simple Download System")
    print("=" * 50)
    
    # Test health
    if not test_health():
        print("❌ Health check failed, stopping tests")
        return False
    
    # Test license generation
    license_key = test_generate_license()
    if not license_key:
        print("❌ License generation failed, stopping tests")
        return False
    
    # Test license info
    test_license_info(license_key)
    
    # Test license validation
    if not test_validate_license(license_key):
        print("❌ License validation failed")
        return False
    
    # Test download
    if not test_download_with_license(license_key):
        print("❌ Download failed")
        return False
    
    # Test that license is now used
    if not test_used_license_validation(license_key):
        print("❌ Used license validation failed")
        return False
    
    print("\n" + "=" * 50)
    print("🎉 All tests passed! Simple download system is working correctly.")
    return True

if __name__ == "__main__":
    success = main()
    exit(0 if success else 1) 