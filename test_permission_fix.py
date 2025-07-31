#!/usr/bin/env python3
"""
Test script to verify the permission fix for SafePlayAI OCR
"""

import os
import sys

def test_directory_creation():
    """Test if we can create directories in the user's home folder"""
    print("Testing directory creation...")
    
    # Test the new approach
    safeplyai_dir = os.path.join(os.path.expanduser("~"), "SafePlayAI")
    screenshots_dir = os.path.join(safeplyai_dir, "toxic_screenshots")
    
    try:
        # Create directories
        os.makedirs(safeplyai_dir, exist_ok=True)
        os.makedirs(screenshots_dir, exist_ok=True)
        
        print(f"✅ Successfully created: {safeplyai_dir}")
        print(f"✅ Successfully created: {screenshots_dir}")
        
        # Test writing a file
        test_file = os.path.join(safeplyai_dir, "test.txt")
        with open(test_file, 'w') as f:
            f.write("Test file created successfully")
        
        print(f"✅ Successfully wrote test file: {test_file}")
        
        # Clean up
        os.remove(test_file)
        print("✅ Test completed successfully!")
        
        return True
        
    except Exception as e:
        print(f"❌ Error: {e}")
        return False

def test_license_file():
    """Test license file creation"""
    print("\nTesting license file creation...")
    
    safeplyai_dir = os.path.join(os.path.expanduser("~"), "SafePlayAI")
    license_file = os.path.join(safeplyai_dir, "license.txt")
    
    try:
        # Create directory if it doesn't exist
        os.makedirs(safeplyai_dir, exist_ok=True)
        
        # Write test license
        with open(license_file, 'w') as f:
            f.write("TEST-LICENSE-KEY-123")
        
        print(f"✅ Successfully created license file: {license_file}")
        
        # Read it back
        with open(license_file, 'r') as f:
            content = f.read()
        
        print(f"✅ Successfully read license file: {content}")
        
        # Clean up
        os.remove(license_file)
        print("✅ License file test completed successfully!")
        
        return True
        
    except Exception as e:
        print(f"❌ Error: {e}")
        return False

def main():
    """Main test function"""
    print("🔧 Testing SafePlayAI Permission Fix")
    print("=" * 50)
    
    # Test directory creation
    dir_success = test_directory_creation()
    
    # Test license file
    license_success = test_license_file()
    
    print("\n" + "=" * 50)
    if dir_success and license_success:
        print("🎉 ALL TESTS PASSED!")
        print("✅ The permission fix should work for parents")
        print("✅ Executable can now create directories in user's home folder")
        print("✅ License files can be saved properly")
    else:
        print("❌ Some tests failed")
        print("❌ The permission fix may not work")

if __name__ == "__main__":
    main() 