#!/usr/bin/env python3
"""
SafePlayAI OCR Demo Installer
Installs required packages and runs the demo
"""

import subprocess
import sys
import os

def install_packages():
    """Install required packages"""
    print("📦 Installing required packages...")
    
    packages = [
        "opencv-python",
        "pytesseract", 
        "numpy",
        "requests"
    ]
    
    for package in packages:
        print(f"Installing {package}...")
        try:
            subprocess.check_call([sys.executable, "-m", "pip", "install", package])
            print(f"✅ {package} installed successfully")
        except subprocess.CalledProcessError:
            print(f"❌ Failed to install {package}")
            return False
    
    return True

def check_tesseract():
    """Check if Tesseract is installed"""
    try:
        import pytesseract
        pytesseract.get_tesseract_version()
        print("✅ Tesseract OCR is available")
        return True
    except Exception as e:
        print("❌ Tesseract OCR not found")
        print("Please install Tesseract OCR:")
        print("Windows: Download from https://github.com/UB-Mannheim/tesseract/wiki")
        print("macOS: brew install tesseract")
        print("Linux: sudo apt-get install tesseract-ocr")
        return False

def run_demo():
    """Run the OCR demo"""
    print("🚀 Starting SafePlayAI OCR Demo...")
    print("=" * 50)
    
    try:
        # Import and run the demo
        from demo_ocr_monitor import main
        main()
    except ImportError as e:
        print(f"❌ Error importing demo: {e}")
        print("Make sure demo_ocr_monitor.py is in the same directory")
    except Exception as e:
        print(f"❌ Error running demo: {e}")

def main():
    """Main installation process"""
    print("🛡️ SafePlayAI OCR Demo Installer")
    print("=" * 50)
    
    # Install packages
    if not install_packages():
        print("❌ Failed to install packages")
        return
    
    # Check Tesseract
    if not check_tesseract():
        print("❌ Tesseract OCR not available")
        print("Please install Tesseract OCR and try again")
        return
    
    print("✅ All dependencies installed successfully!")
    print("🎮 Ready to run OCR demo...")
    print()
    
    # Run the demo
    run_demo()

if __name__ == "__main__":
    main() 