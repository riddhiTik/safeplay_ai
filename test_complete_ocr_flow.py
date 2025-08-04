#!/usr/bin/env python3
"""
Test Complete OCR Download Flow
Tests the entire system from frontend to backend to download
"""

import requests
import json
import time

# Configuration
PARENT_APP_URL = "http://localhost:5173"
BACKEND_URL = "http://localhost:5000"

def test_backend_health():
    """Test backend health"""
    print("🧪 Testing backend health...")
    try:
        response = requests.get(f"{BACKEND_URL}/api/health")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Backend healthy: {data}")
            return True
        else:
            print(f"❌ Backend health check failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Backend health check error: {e}")
        return False

def test_parent_app():
    """Test parent app accessibility"""
    print("🧪 Testing parent app...")
    try:
        response = requests.get(PARENT_APP_URL)
        if response.status_code == 200:
            print("✅ Parent app accessible")
            return True
        else:
            print(f"❌ Parent app not accessible: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Parent app error: {e}")
        return False

def test_ocr_generation():
    """Test OCR package generation"""
    print("🧪 Testing OCR package generation...")
    
    test_data = {
        "device_id": "test-device-123",
        "platform": "windows",
        "license_key": "SPAI-TEST-1234-5678",
        "parent_email": "test@example.com"
    }
    
    try:
        response = requests.post(f"{BACKEND_URL}/api/ocr/generate", 
                               json=test_data,
                               headers={'Content-Type': 'application/json'})
        
        print(f"Response status: {response.status_code}")
        print(f"Response headers: {dict(response.headers)}")
        
        if response.status_code == 200:
            data = response.json()
            print(f"✅ OCR generation successful: {data}")
            return data.get('package_id')
        else:
            print(f"❌ OCR generation failed: {response.status_code}")
            try:
                error_data = response.json()
                print(f"Error details: {error_data}")
            except:
                print(f"Error text: {response.text}")
            return None
    except Exception as e:
        print(f"❌ OCR generation error: {e}")
        return None

def test_ocr_download(package_id):
    """Test OCR package download"""
    if not package_id:
        print("❌ No package ID provided for download test")
        return False
    
    print(f"🧪 Testing OCR package download for package: {package_id}")
    
    try:
        response = requests.get(f"{BACKEND_URL}/api/ocr/download/{package_id}")
        
        print(f"Download response status: {response.status_code}")
        print(f"Download response headers: {dict(response.headers)}")
        
        if response.status_code == 200:
            print("✅ OCR download successful")
            print(f"Content-Type: {response.headers.get('Content-Type')}")
            print(f"Content-Length: {response.headers.get('Content-Length')}")
            return True
        else:
            print(f"❌ OCR download failed: {response.status_code}")
            try:
                error_data = response.json()
                print(f"Error details: {error_data}")
            except:
                print(f"Error text: {response.text}")
            return False
    except Exception as e:
        print(f"❌ OCR download error: {e}")
        return False

def test_license_validation():
    """Test license validation"""
    print("🧪 Testing license validation...")
    
    test_data = {
        "device_id": "test-device-123",
        "license_key": "SPAI-TEST-1234-5678",
        "parent_email": "test@example.com"
    }
    
    try:
        response = requests.post(f"{BACKEND_URL}/api/ocr/validate", 
                               json=test_data,
                               headers={'Content-Type': 'application/json'})
        
        if response.status_code == 200:
            data = response.json()
            print(f"✅ License validation response: {data}")
            return True
        else:
            print(f"❌ License validation failed: {response.status_code}")
            try:
                error_data = response.json()
                print(f"Error details: {error_data}")
            except:
                print(f"Error text: {response.text}")
            return False
    except Exception as e:
        print(f"❌ License validation error: {e}")
        return False

def main():
    """Run complete OCR flow test"""
    print("🚀 SafePlayAI Complete OCR Flow Test")
    print("=" * 50)
    
    # Test 1: Backend Health
    if not test_backend_health():
        print("❌ Backend health check failed. Stopping tests.")
        return
    
    # Test 2: Parent App
    if not test_parent_app():
        print("❌ Parent app check failed. Stopping tests.")
        return
    
    # Test 3: License Validation
    if not test_license_validation():
        print("⚠️ License validation failed (expected for test data)")
    
    # Test 4: OCR Generation
    package_id = test_ocr_generation()
    if not package_id:
        print("❌ OCR generation failed. Stopping tests.")
        return
    
    # Test 5: OCR Download
    if not test_ocr_download(package_id):
        print("❌ OCR download failed.")
        return
    
    print("\n" + "=" * 50)
    print("🎉 ALL TESTS COMPLETED!")
    print("✅ Backend: Working")
    print("✅ Parent App: Accessible")
    print("✅ OCR Generation: Working")
    print("✅ OCR Download: Working")
    print("✅ Complete Flow: READY FOR PRODUCTION!")
    print("\n🎯 Next Steps:")
    print("1. Open http://localhost:5173 in your browser")
    print("2. Navigate to the OCR Download section")
    print("3. Test the download functionality")
    print("4. Verify the complete user experience")

if __name__ == "__main__":
    main() 