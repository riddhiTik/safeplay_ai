#!/usr/bin/env python3
"""
Test script for OCR executable build process
Verifies that all components are created correctly
"""

import os
import sys
import subprocess
import json
from pathlib import Path

def test_dependencies():
    """Test if all required dependencies are available"""
    print("🧪 Testing dependencies...")
    
    required_files = [
        'ocr_basic.py',
        'ai_toxicity_detector.py'
    ]
    
    missing_files = []
    for file in required_files:
        if not os.path.exists(file):
            missing_files.append(file)
    
    if missing_files:
        print(f"❌ Missing required files: {missing_files}")
        return False
    else:
        print("✅ All required files found")
        return True

def test_pyinstaller():
    """Test if PyInstaller is available"""
    print("🧪 Testing PyInstaller...")
    
    try:
        import PyInstaller
        print("✅ PyInstaller is available")
        return True
    except ImportError:
        print("❌ PyInstaller not installed")
        return False

def test_build_process():
    """Test the complete build process"""
    print("🧪 Testing build process...")
    
    try:
        # Run the build script
        result = subprocess.run([sys.executable, 'build_ocr_executables.py'], 
                              capture_output=True, text=True)
        
        if result.returncode == 0:
            print("✅ Build process completed successfully")
            return True
        else:
            print(f"❌ Build process failed: {result.stderr}")
            return False
    except Exception as e:
        print(f"❌ Build process error: {e}")
        return False

def test_output_files():
    """Test if expected output files were created"""
    print("🧪 Testing output files...")
    
    expected_files = [
        'dist/SafePlayAI_Windows.exe',
        'dist/SafePlayAI_macOS',
        'dist/SafePlayAI_Linux',
        'dist/install_windows.bat',
        'dist/install_macos.sh',
        'dist/install_linux.sh',
        'dist/README.md',
        'dist/checksums.json'
    ]
    
    missing_files = []
    for file in expected_files:
        if not os.path.exists(file):
            missing_files.append(file)
    
    if missing_files:
        print(f"❌ Missing output files: {missing_files}")
        return False
    else:
        print("✅ All expected output files created")
        return True

def test_file_sizes():
    """Test that executables have reasonable file sizes"""
    print("🧪 Testing file sizes...")
    
    executable_files = [
        'dist/SafePlayAI_Windows.exe',
        'dist/SafePlayAI_macOS',
        'dist/SafePlayAI_Linux'
    ]
    
    for file in executable_files:
        if os.path.exists(file):
            size_mb = os.path.getsize(file) / (1024 * 1024)
            if size_mb < 10:  # Should be at least 10MB for a complete executable
                print(f"⚠️  Warning: {file} is very small ({size_mb:.1f} MB)")
            elif size_mb > 500:  # Should not be larger than 500MB
                print(f"⚠️  Warning: {file} is very large ({size_mb:.1f} MB)")
            else:
                print(f"✅ {file} has reasonable size ({size_mb:.1f} MB)")
    
    return True

def test_checksums():
    """Test that checksums file is valid JSON"""
    print("🧪 Testing checksums...")
    
    checksums_file = 'dist/checksums.json'
    if os.path.exists(checksums_file):
        try:
            with open(checksums_file, 'r') as f:
                checksums = json.load(f)
            
            if isinstance(checksums, dict) and len(checksums) > 0:
                print("✅ Checksums file is valid")
                return True
            else:
                print("❌ Checksums file is empty or invalid")
                return False
        except json.JSONDecodeError:
            print("❌ Checksums file is not valid JSON")
            return False
    else:
        print("❌ Checksums file not found")
        return False

def test_distributable_script():
    """Test that the distributable script was created"""
    print("🧪 Testing distributable script...")
    
    if os.path.exists('ocr_distributable.py'):
        # Check if it contains the expected content
        with open('ocr_distributable.py', 'r') as f:
            content = f.read()
        
        expected_imports = [
            'import argparse',
            'import sys',
            'import os'
        ]
        
        missing_imports = []
        for import_line in expected_imports:
            if import_line not in content:
                missing_imports.append(import_line)
        
        if missing_imports:
            print(f"❌ Distributable script missing imports: {missing_imports}")
            return False
        else:
            print("✅ Distributable script created correctly")
            return True
    else:
        print("❌ Distributable script not found")
        return False

def main():
    """Run all tests"""
    print("🚀 SafePlayAI Build Process Test")
    print("=" * 50)
    
    tests = [
        ("Dependencies", test_dependencies),
        ("PyInstaller", test_pyinstaller),
        ("Distributable Script", test_distributable_script),
        ("Build Process", test_build_process),
        ("Output Files", test_output_files),
        ("File Sizes", test_file_sizes),
        ("Checksums", test_checksums)
    ]
    
    passed = 0
    total = len(tests)
    
    for test_name, test_func in tests:
        print(f"\n📋 Running {test_name} test...")
        if test_func():
            passed += 1
        print()
    
    print("=" * 50)
    print(f"📊 Test Results: {passed}/{total} tests passed")
    
    if passed == total:
        print("✅ All tests passed! Build process is working correctly.")
        print("\n🎯 Next Steps:")
        print("   1. Test executables on target platforms")
        print("   2. Create backend API for package generation")
        print("   3. Update app to use real downloads")
        print("   4. Deploy to production")
    else:
        print("❌ Some tests failed. Please fix issues before proceeding.")
    
    return passed == total

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1) 