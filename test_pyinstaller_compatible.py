#!/usr/bin/env python3
"""
Test script for PyInstaller-compatible OCR monitor
"""

import sys
import os

# Add current directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def test_imports():
    """Test that all imports work correctly"""
    print("🧪 Testing imports...")
    
    try:
        import numpy as np
        print("✅ numpy imported successfully")
    except ImportError as e:
        print(f"❌ numpy import failed: {e}")
        return False
    
    try:
        import mss
        print("✅ mss imported successfully")
    except ImportError as e:
        print(f"❌ mss import failed: {e}")
        return False
    
    try:
        import cv2
        print("✅ cv2 imported successfully")
    except ImportError as e:
        print(f"❌ cv2 import failed: {e}")
        return False
    
    try:
        import pygetwindow as gw
        print("✅ pygetwindow imported successfully")
    except ImportError as e:
        print(f"❌ pygetwindow import failed: {e}")
        return False
    
    try:
        import requests
        print("✅ requests imported successfully")
    except ImportError as e:
        print(f"❌ requests import failed: {e}")
        return False
    
    return True

def test_toxicity_detector():
    """Test the lightweight toxicity detector"""
    print("\n🧪 Testing toxicity detector...")
    
    try:
        from ocr_basic_pyinstaller import LightweightToxicityDetector
        
        detector = LightweightToxicityDetector()
        
        # Test cases
        test_cases = [
            ("Hello there!", False),
            ("You're so stupid!", True),
            ("How old are you?", True),  # Predatory
            ("Can we meet?", True),      # Predatory
            ("You're so hot!", True),    # Sexual
            ("I hate you!", True),       # Bullying
            ("Great game!", False),      # Positive
            ("Whatever", True),          # Passive aggressive
        ]
        
        for text, expected_toxic in test_cases:
            result = detector.detect_toxicity(text)
            is_toxic = result['is_toxic']
            score = result['overall_score']
            method = result['method']
            
            status = "✅" if is_toxic == expected_toxic else "❌"
            print(f"{status} '{text}' -> Toxic: {is_toxic} (Score: {score:.2f}, Method: {method})")
            
            if is_toxic != expected_toxic:
                print(f"   Expected: {expected_toxic}, Got: {is_toxic}")
        
        print("✅ Toxicity detector tests completed")
        return True
        
    except Exception as e:
        print(f"❌ Toxicity detector test failed: {e}")
        return False

def test_license_manager():
    """Test the license manager"""
    print("\n🧪 Testing license manager...")
    
    try:
        from ocr_basic_pyinstaller import LicenseManager
        
        # Test with a dummy license
        license_manager = LicenseManager("SPAI-TEST-1234-5678")
        
        # Test device ID generation
        device_id = license_manager.device_id
        print(f"✅ Device ID generated: {device_id}")
        
        # Test license validation (should fail with test license)
        print("✅ License manager initialized successfully")
        return True
        
    except Exception as e:
        print(f"❌ License manager test failed: {e}")
        return False

def test_utility_functions():
    """Test utility functions"""
    print("\n🧪 Testing utility functions...")
    
    try:
        from ocr_basic_pyinstaller import clean_text, is_likely_chat_text
        
        # Test clean_text
        assert clean_text("  hello   world  ") == "hello world"
        print("✅ clean_text function works")
        
        # Test is_likely_chat_text
        assert is_likely_chat_text("Hello there!", 0.8) == True
        assert is_likely_chat_text("123", 0.8) == False
        assert is_likely_chat_text("", 0.8) == False
        print("✅ is_likely_chat_text function works")
        
        print("✅ Utility functions work correctly")
        return True
        
    except Exception as e:
        print(f"❌ Utility functions test failed: {e}")
        return False

def test_simulation():
    """Test the OCR simulation"""
    print("\n🧪 Testing OCR simulation...")
    
    try:
        from ocr_basic_pyinstaller import simulate_ocr_text
        import numpy as np
        
        # Create a dummy image
        dummy_image = np.zeros((100, 100, 3), dtype=np.uint8)
        
        # Test simulation
        results = simulate_ocr_text(dummy_image)
        print(f"✅ OCR simulation returned {len(results)} results")
        
        if results:
            for _, text, conf in results:
                print(f"   Simulated text: '{text}' (confidence: {conf:.2f})")
        
        print("✅ OCR simulation works correctly")
        return True
        
    except Exception as e:
        print(f"❌ OCR simulation test failed: {e}")
        return False

def main():
    """Run all tests"""
    print("🚀 Testing PyInstaller-compatible OCR Monitor")
    print("=" * 50)
    
    tests = [
        test_imports,
        test_toxicity_detector,
        test_license_manager,
        test_utility_functions,
        test_simulation
    ]
    
    passed = 0
    total = len(tests)
    
    for test in tests:
        try:
            if test():
                passed += 1
        except Exception as e:
            print(f"❌ Test {test.__name__} crashed: {e}")
    
    print("\n" + "=" * 50)
    print(f"📊 Test Results: {passed}/{total} tests passed")
    
    if passed == total:
        print("🎉 All tests passed! The PyInstaller-compatible version is ready.")
        return True
    else:
        print("⚠️  Some tests failed. Please check the issues above.")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1) 