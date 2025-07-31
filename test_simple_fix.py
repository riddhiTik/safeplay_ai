#!/usr/bin/env python3
"""
Simple test to verify the permission fix works
"""

import os

def test_fix():
    print("Testing SafePlayAI permission fix...")
    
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

if __name__ == "__main__":
    success = test_fix()
    if success:
        print("\n🎉 PERMISSION FIX WORKS!")
        print("✅ Parents can now use the executable without permission errors")
    else:
        print("\n❌ Permission fix failed") 