#!/usr/bin/env python3
"""
Simple test to check if PyInstaller can build our OCR script
"""

import os
import sys
import subprocess
import tempfile
import shutil

def test_pyinstaller_installation():
    """Test if PyInstaller is installed"""
    print("🧪 Testing PyInstaller installation...")
    
    try:
        import PyInstaller
        print(f"✅ PyInstaller version: {PyInstaller.__version__}")
        return True
    except ImportError:
        print("❌ PyInstaller not installed")
        return False

def test_simple_build():
    """Test a simple PyInstaller build"""
    print("\n🧪 Testing simple PyInstaller build...")
    
    # Create a simple test script
    test_script = '''
import sys
print("Hello from PyInstaller test!")
print(f"Python version: {sys.version}")
print("Test successful!")
'''
    
    # Create temporary directory
    with tempfile.TemporaryDirectory() as temp_dir:
        test_file = os.path.join(temp_dir, 'test_script.py')
        
        # Write test script
        with open(test_file, 'w') as f:
            f.write(test_script)
        
        print(f"📝 Created test script: {test_file}")
        
        # Try PyInstaller build
        try:
            cmd = [
                sys.executable, '-m', 'PyInstaller',
                '--onefile',
                '--name=test_exe',
                '--distpath=dist',
                '--workpath=build',
                '--clean',
                test_file
            ]
            
            print(f"🔨 Running: {' '.join(cmd)}")
            result = subprocess.run(cmd, cwd=temp_dir, capture_output=True, text=True)
            
            if result.returncode == 0:
                print("✅ PyInstaller build successful!")
                
                # Check if executable was created
                exe_path = os.path.join(temp_dir, 'dist', 'test_exe.exe')
                if os.path.exists(exe_path):
                    print(f"✅ Executable created: {exe_path}")
                    return True
                else:
                    print("❌ Executable not found")
                    return False
            else:
                print(f"❌ PyInstaller build failed:")
                print(f"STDOUT: {result.stdout}")
                print(f"STDERR: {result.stderr}")
                return False
                
        except Exception as e:
            print(f"❌ Error running PyInstaller: {e}")
            return False

def test_ocr_script_build():
    """Test building our OCR script"""
    print("\n🧪 Testing OCR script build...")
    
    if not os.path.exists('ocr_basic_pyinstaller.py'):
        print("❌ ocr_basic_pyinstaller.py not found")
        return False
    
    # Create temporary directory
    with tempfile.TemporaryDirectory() as temp_dir:
        # Copy OCR script to temp directory
        ocr_file = os.path.join(temp_dir, 'ocr_basic_pyinstaller.py')
        shutil.copy2('ocr_basic_pyinstaller.py', ocr_file)
        
        print(f"📝 Copied OCR script to: {ocr_file}")
        
        # Try PyInstaller build
        try:
            cmd = [
                sys.executable, '-m', 'PyInstaller',
                '--onefile',
                '--name=SafePlayAI_Windows',
                '--hidden-import=requests',
                '--hidden-import=logging',
                '--distpath=dist',
                '--workpath=build',
                '--clean',
                ocr_file
            ]
            
            print(f"🔨 Running: {' '.join(cmd)}")
            result = subprocess.run(cmd, cwd=temp_dir, capture_output=True, text=True)
            
            if result.returncode == 0:
                print("✅ OCR script build successful!")
                
                # Check if executable was created
                exe_path = os.path.join(temp_dir, 'dist', 'SafePlayAI_Windows.exe')
                if os.path.exists(exe_path):
                    print(f"✅ OCR executable created: {exe_path}")
                    file_size = os.path.getsize(exe_path) / (1024 * 1024)  # MB
                    print(f"📦 File size: {file_size:.1f} MB")
                    return True
                else:
                    print("❌ OCR executable not found")
                    return False
            else:
                print(f"❌ OCR script build failed:")
                print(f"STDOUT: {result.stdout}")
                print(f"STDERR: {result.stderr}")
                return False
                
        except Exception as e:
            print(f"❌ Error building OCR script: {e}")
            return False

def main():
    """Run all tests"""
    print("🚀 PyInstaller Compatibility Test")
    print("=" * 50)
    
    tests = [
        test_pyinstaller_installation,
        test_simple_build,
        test_ocr_script_build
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
        print("🎉 All tests passed! PyInstaller is working correctly.")
        return True
    else:
        print("⚠️  Some tests failed. This explains the download error.")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1) 