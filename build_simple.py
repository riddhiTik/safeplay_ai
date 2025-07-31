8#!/usr/bin/env python3
"""
Simple build script for SafePlayAI OCR executable
"""

import os
import sys
import subprocess
import shutil

def build_executable():
    """Build the OCR executable"""
    print("🔨 Building SafePlayAI OCR executable...")
    
    # Clean previous builds
    for dir_name in ["build", "dist"]:
        if os.path.exists(dir_name):
            shutil.rmtree(dir_name)
            print(f"✅ Cleaned {dir_name}")
    
    # Create installers directory
    if not os.path.exists("installers"):
        os.makedirs("installers")
        print("✅ Created installers directory")
    
    # Build command
    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--onefile",
        "--windowed",
        "--name=SafePlayAI_OCR",
        "--exclude-module=matplotlib",
        "--exclude-module=tkinter",
        "--exclude-module=PIL",
        "ocr_basic.py"
    ]
    
    print(f"Running: {' '.join(cmd)}")
    
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
        
        if result.returncode == 0:
            print("✅ Build successful!")
            
            # Copy to installers directory
            if os.path.exists("dist/SafePlayAI_OCR.exe"):
                shutil.copy("dist/SafePlayAI_OCR.exe", "installers/SafePlayAI_OCR.exe")
                print("✅ Copied to installers/SafePlayAI_OCR.exe")
                
                # Show file size
                size = os.path.getsize("installers/SafePlayAI_OCR.exe") / (1024 * 1024)
                print(f"📁 Executable size: {size:.1f} MB")
                
                return True
            else:
                print("❌ Executable not found in dist directory")
                return False
        else:
            print(f"❌ Build failed: {result.stderr}")
            return False
            
    except Exception as e:
        print(f"❌ Error during build: {e}")
        return False

def main():
    """Main function"""
    print("🚀 SafePlayAI - Simple Build Script")
    print("=" * 40)
    
    if build_executable():
        print("\n🎉 Build completed successfully!")
        print("📁 Check the 'installers' directory for your executable")
    else:
        print("\n❌ Build failed!")
        sys.exit(1)

if __name__ == "__main__":
    main() 