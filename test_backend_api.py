#!/usr/bin/env python3
"""
Test script for SafePlayAI Backend API
Tests all OCR-related endpoints and functionality
"""

import os
import sys
import json
import requests
import time
from datetime import datetime

# Configuration
BASE_URL = os.getenv('BACKEND_URL', 'http://localhost:5000')
TEST_DEVICE_ID = 'test-device-123'
TEST_LICENSE_KEY = 'SPAI-TEST-1234-5678'
TEST_PARENT_EMAIL = 'test@safeplayai.org'

def test_health_check():
    """Test health check endpoint"""
    print("🧪 Testing health check...")
    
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

def test_license_validation():
    """Test license validation endpoint"""
    print("🧪 Testing license validation...")
    
    try:
        data = {
            'device_id': TEST_DEVICE_ID,
            'license_key': TEST_LICENSE_KEY,
            'parent_email': TEST_PARENT_EMAIL
        }
        
        response = requests.post(f"{BASE_URL}/api/ocr/validate", json=data)
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ License validation response: {result}")
            return True
        else:
            print(f"❌ License validation failed: {response.status_code}")
            print(f"Response: {response.text}")
            return False
    except Exception as e:
        print(f"❌ License validation error: {e}")
        return False

def test_package_generation():
    """Test OCR package generation"""
    print("🧪 Testing package generation...")
    
    try:
        data = {
            'device_id': TEST_DEVICE_ID,
            'license_key': TEST_LICENSE_KEY,
            'platform': 'windows',  # Test with Windows
            'parent_email': TEST_PARENT_EMAIL
        }
        
        response = requests.post(f"{BASE_URL}/api/ocr/generate", json=data)
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ Package generation successful: {result}")
            
            # Store package ID for download test
            if 'package_id' in result:
                return result['package_id']
            return None
        else:
            print(f"❌ Package generation failed: {response.status_code}")
            print(f"Response: {response.text}")
            return None
    except Exception as e:
        print(f"❌ Package generation error: {e}")
        return None

def test_package_download(package_id):
    """Test package download"""
    print(f"🧪 Testing package download for {package_id}...")
    
    try:
        response = requests.get(f"{BASE_URL}/api/ocr/download/{package_id}")
        
        if response.status_code == 200:
            # Check if it's a zip file
            content_type = response.headers.get('content-type', '')
            if 'application/zip' in content_type:
                print(f"✅ Package download successful ({len(response.content)} bytes)")
                return True
            else:
                print(f"❌ Unexpected content type: {content_type}")
                return False
        else:
            print(f"❌ Package download failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Package download error: {e}")
        return False

def test_ocr_status():
    """Test OCR status endpoint"""
    print("🧪 Testing OCR status...")
    
    try:
        response = requests.get(f"{BASE_URL}/api/ocr/status/{TEST_DEVICE_ID}")
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ OCR status response: {result}")
            return True
        else:
            print(f"❌ OCR status failed: {response.status_code}")
            print(f"Response: {response.text}")
            return False
    except Exception as e:
        print(f"❌ OCR status error: {e}")
        return False

def test_heartbeat():
    """Test OCR heartbeat endpoint"""
    print("🧪 Testing OCR heartbeat...")
    
    try:
        data = {
            'device_id': TEST_DEVICE_ID,
            'license_key': TEST_LICENSE_KEY,
            'timestamp': datetime.now().isoformat()
        }
        
        response = requests.post(f"{BASE_URL}/api/ocr/heartbeat", json=data)
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ Heartbeat successful: {result}")
            return True
        else:
            print(f"❌ Heartbeat failed: {response.status_code}")
            print(f"Response: {response.text}")
            return False
    except Exception as e:
        print(f"❌ Heartbeat error: {e}")
        return False

def test_incident_report():
    """Test incident reporting"""
    print("🧪 Testing incident reporting...")
    
    try:
        data = {
            'device_id': TEST_DEVICE_ID,
            'license_key': TEST_LICENSE_KEY,
            'parent_email': TEST_PARENT_EMAIL,
            'incident_data': {
                'type': 'toxic_chat',
                'severity': 'moderate',
                'text': 'Test toxic content',
                'timestamp': datetime.now().isoformat()
            }
        }
        
        response = requests.post(f"{BASE_URL}/api/ocr/report", json=data)
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ Incident report successful: {result}")
            return True
        else:
            print(f"❌ Incident report failed: {response.status_code}")
            print(f"Response: {response.text}")
            return False
    except Exception as e:
        print(f"❌ Incident report error: {e}")
        return False

def test_error_handling():
    """Test error handling"""
    print("🧪 Testing error handling...")
    
    # Test invalid endpoint
    try:
        response = requests.get(f"{BASE_URL}/api/invalid")
        if response.status_code == 404:
            print("✅ 404 error handling works")
        else:
            print(f"❌ Unexpected response for invalid endpoint: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Error handling test failed: {e}")
        return False
    
    # Test invalid data
    try:
        response = requests.post(f"{BASE_URL}/api/ocr/generate", json={})
        if response.status_code == 400:
            print("✅ 400 error handling works")
            return True
        else:
            print(f"❌ Unexpected response for invalid data: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Error handling test failed: {e}")
        return False

def test_api_documentation():
    """Test API documentation endpoints"""
    print("🧪 Testing API documentation...")
    
    # List all endpoints
    endpoints = [
        ('GET', '/api/health', 'Health check'),
        ('POST', '/api/ocr/validate', 'License validation'),
        ('POST', '/api/ocr/generate', 'Package generation'),
        ('GET', '/api/ocr/download/<package_id>', 'Package download'),
        ('GET', '/api/ocr/status/<device_id>', 'OCR status'),
        ('POST', '/api/ocr/heartbeat', 'OCR heartbeat'),
        ('POST', '/api/ocr/report', 'Incident reporting')
    ]
    
    print("📋 Available API endpoints:")
    for method, endpoint, description in endpoints:
        print(f"   {method} {endpoint} - {description}")
    
    return True

def main():
    """Run all API tests"""
    print("🚀 SafePlayAI Backend API Test")
    print("=" * 50)
    print(f"Testing against: {BASE_URL}")
    print()
    
    tests = [
        ("Health Check", test_health_check),
        ("License Validation", test_license_validation),
        ("Package Generation", test_package_generation),
        ("OCR Status", test_ocr_status),
        ("Heartbeat", test_heartbeat),
        ("Incident Reporting", test_incident_report),
        ("Error Handling", test_error_handling),
        ("API Documentation", test_api_documentation)
    ]
    
    passed = 0
    total = len(tests)
    package_id = None
    
    for test_name, test_func in tests:
        print(f"\n📋 Running {test_name} test...")
        if test_func():
            passed += 1
            # Store package ID for download test
            if test_name == "Package Generation":
                package_id = test_func()
        print()
    
    # Test package download if we have a package ID
    if package_id:
        print("📋 Running Package Download test...")
        if test_package_download(package_id):
            passed += 1
        total += 1
        print()
    
    print("=" * 50)
    print(f"📊 Test Results: {passed}/{total} tests passed")
    
    if passed == total:
        print("✅ All tests passed! Backend API is working correctly.")
        print("\n🎯 Next Steps:")
        print("   1. Deploy backend to production")
        print("   2. Update app to use real API")
        print("   3. Test complete end-to-end flow")
        print("   4. Set up monitoring and analytics")
    else:
        print("❌ Some tests failed. Please fix issues before proceeding.")
    
    return passed == total

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1) 