#!/usr/bin/env python3
"""
Test Complete OCR Installation Flow
Tests the entire process from frontend to backend to installer download
"""

import requests
import json
import time
import os

def test_backend_health():
    """Test if backend is running"""
    try:
        response = requests.get('http://localhost:5001/health', timeout=5)
        if response.status_code == 200:
            print("✅ Backend is running")
            return True
        else:
            print(f"❌ Backend health check failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Backend not accessible: {e}")
        return False

def test_installer_download():
    """Test if installer files can be downloaded"""
    try:
        # Test Windows installer download
        response = requests.get('http://localhost:5001/downloads/SafePlayAI_Windows.exe', timeout=10)
        
        if response.status_code == 200:
            print("✅ Windows installer download successful")
            print(f"   File size: {len(response.content)} bytes")
            
            # Save a small sample to verify it's a real executable
            with open('test_installer_sample.exe', 'wb') as f:
                f.write(response.content[:1024])  # First 1KB
            
            print("✅ Sample installer file saved for verification")
            return True
        else:
            print(f"❌ Installer download failed: {response.status_code}")
            print(f"   Response: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ Installer download error: {e}")
        return False

def test_paypal_integration():
    """Test PayPal order creation"""
    try:
        order_data = {
            "planId": "single-device",
            "email": "test@example.com",
            "planName": "Single Device Protection",
            "amount": "4.99"
        }
        
        response = requests.post(
            'http://localhost:5001/api/paypal/create-order',
            json=order_data,
            timeout=10
        )
        
        if response.status_code == 200:
            result = response.json()
            print("✅ PayPal order creation successful")
            print(f"   Order ID: {result.get('order_id', 'N/A')}")
            return True
        else:
            print(f"❌ PayPal order creation failed: {response.status_code}")
            print(f"   Response: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ PayPal integration error: {e}")
        return False

def test_license_validation():
    """Test license key validation"""
    try:
        # Create a test license
        license_data = {
            "email": "test@example.com",
            "planType": "single-device"
        }
        
        response = requests.post(
            'http://localhost:5001/api/admin/create-license',
            json=license_data,
            timeout=10
        )
        
        if response.status_code == 200:
            result = response.json()
            license_key = result.get('license_key', '')
            print(f"✅ License created: {license_key}")
            
            # Test license validation
            validation_data = {
                "license_key": license_key,
                "device_id": "test_device_123"
            }
            
            response = requests.post(
                'http://localhost:5001/api/validate-license',
                json=validation_data,
                timeout=10
            )
            
            if response.status_code == 200:
                print("✅ License validation successful")
                return True
            else:
                print(f"❌ License validation failed: {response.status_code}")
                return False
        else:
            print(f"❌ License creation failed: {response.status_code}")
            return False
            
    except Exception as e:
        print(f"❌ License validation error: {e}")
        return False

def test_ocr_download_endpoint():
    """Test OCR download endpoint"""
    try:
        download_data = {
            "deviceId": "test_device_123",
            "deviceName": "Test PC",
            "deviceType": "pc",
            "operatingSystem": "Windows 11",
            "childName": "Test Child",
            "licenseKey": "SPAI-TEST-12345"
        }
        
        response = requests.post(
            'http://localhost:5001/api/download-ocr',
            json=download_data,
            timeout=10
        )
        
        if response.status_code == 200:
            result = response.json()
            print("✅ OCR download endpoint working")
            print(f"   Response: {result}")
            return True
        else:
            print(f"❌ OCR download endpoint failed: {response.status_code}")
            print(f"   Response: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ OCR download endpoint error: {e}")
        return False

def main():
    """Run all tests"""
    print("🚀 Testing Complete OCR Installation Flow")
    print("=" * 50)
    
    tests = [
        ("Backend Health Check", test_backend_health),
        ("Installer Download", test_installer_download),
        ("PayPal Integration", test_paypal_integration),
        ("License Validation", test_license_validation),
        ("OCR Download Endpoint", test_ocr_download_endpoint)
    ]
    
    passed = 0
    total = len(tests)
    
    for test_name, test_func in tests:
        print(f"\n📋 Testing: {test_name}")
        print("-" * 30)
        
        try:
            if test_func():
                passed += 1
                print(f"✅ {test_name} PASSED")
            else:
                print(f"❌ {test_name} FAILED")
        except Exception as e:
            print(f"❌ {test_name} ERROR: {e}")
    
    print("\n" + "=" * 50)
    print(f"📊 Test Results: {passed}/{total} tests passed")
    
    if passed == total:
        print("🎉 All tests passed! OCR installation flow is working correctly.")
        print("\n📝 Next steps:")
        print("1. Test the frontend OCR download functionality")
        print("2. Verify the installer runs correctly on a test machine")
        print("3. Deploy the backend with the installer files")
    else:
        print("⚠️ Some tests failed. Please check the issues above.")
    
    # Cleanup
    if os.path.exists('test_installer_sample.exe'):
        os.remove('test_installer_sample.exe')
        print("🧹 Cleaned up test files")

if __name__ == "__main__":
    main() 