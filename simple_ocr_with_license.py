#!/usr/bin/env python3
"""
Simple OCR Monitor with License Validation
Works with the simple download system
"""

import os
import sys
import time
import json
import requests
import hashlib
import platform
from datetime import datetime

# Configuration
BACKEND_URL = "http://localhost:5000"
LICENSE_FILE = os.path.join(os.path.expanduser("~"), "SafePlayAI", "license.txt")

class SimpleLicenseManager:
    def __init__(self):
        self.license_key = None
        self.device_id = self.generate_device_id()
        self.backend_url = BACKEND_URL
        
    def generate_device_id(self):
        """Generate a unique device ID"""
        try:
            system_info = f"{platform.node()}-{platform.machine()}-{platform.processor()}"
            return hashlib.md5(system_info.encode()).hexdigest()[:16]
        except:
            return hashlib.md5(str(time.time()).encode()).hexdigest()[:16]
    
    def get_license_key(self):
        """Get license key from user input or stored file"""
        # Create SafePlayAI directory
        safeplyai_dir = os.path.join(os.path.expanduser("~"), "SafePlayAI")
        os.makedirs(safeplyai_dir, exist_ok=True)
        
        # Check if license key is stored
        if os.path.exists(LICENSE_FILE):
            with open(LICENSE_FILE, 'r') as f:
                stored_key = f.read().strip()
                if stored_key:
                    print(f"Found stored license key: {stored_key[:8]}...")
                    return stored_key
        
        # Get license key from user
        print("\n" + "="*60)
        print("SafePlayAI OCR Monitor")
        print("="*60)
        print("This app requires a valid license key to run.")
        print("Please enter your license key from the parent dashboard:")
        
        while True:
            try:
                license_key = input("License Key: ").strip()
                if license_key:
                    # Validate the license
                    if self.validate_license(license_key):
                        # Save license key for future use
                        with open(LICENSE_FILE, 'w') as f:
                            f.write(license_key)
                        print("License key saved for future use")
                        return license_key
                    else:
                        print("Invalid license key. Please try again.")
                else:
                    print("Please enter a valid license key.")
            except (EOFError, KeyboardInterrupt):
                print("\nLicense key input cancelled.")
                sys.exit(1)
    
    def validate_license(self, license_key):
        """Validate license with backend"""
        try:
            response = requests.post(f"{self.backend_url}/api/ocr/validate-license", json={
                'license_key': license_key,
                'device_id': self.device_id
            })
            
            if response.status_code == 200:
                result = response.json()
                if result.get('valid'):
                    print(f"✅ License validated successfully")
                    print(f"  Device ID: {self.device_id}")
                    return True
                else:
                    print(f"❌ License validation failed: {result.get('error', 'Unknown error')}")
                    return False
            else:
                print(f"❌ Failed to validate license: {response.status_code}")
                return False
        except Exception as e:
            print(f"❌ Error validating license: {e}")
            return False

class SimpleToxicityDetector:
    """Simple keyword-based toxicity detector"""
    
    def __init__(self):
        self.toxicity_patterns = {
            'predatory': [
                'phone number', 'where do you live', 'what\'s your address', 'how old are you',
                'what\'s your age', 'are you alone', 'are your parents home', 'can i meet you',
                'can we meet', 'give me your number', 'send me your number',
                'where are you from', 'what city do you live', 'which school do you go'
            ],
            'sexual': [
                'sexy', 'hot', 'beautiful', 'cute', 'baby', 'honey', 'sweetie',
                'kiss', 'hug', 'love you', 'relationship', 'boyfriend', 'girlfriend'
            ],
            'threatening': [
                'kill', 'die', 'hurt', 'harm', 'attack', 'fight', 'suicide',
                'kill yourself', 'i will hurt you', 'i will kill you'
            ],
            'bullying': [
                'stupid', 'idiot', 'dumb', 'worthless', 'useless', 'pathetic', 'loser',
                'noob', 'trash', 'garbage', 'uninstall', 'delete', 'quit'
            ]
        }
    
    def detect_toxicity(self, text):
        """Detect toxicity using keyword patterns"""
        text_lower = text.lower()
        categories = {}
        max_score = 0.0
        
        for category, patterns in self.toxicity_patterns.items():
            score = 0.0
            for pattern in patterns:
                if pattern in text_lower:
                    score += 0.3
            if score > 0.0:
                categories[category] = min(score, 1.0)
                max_score = max(max_score, score)
        
        return {
            'is_toxic': max_score > 0.3,
            'overall_score': max_score,
            'categories': categories,
            'method': 'keyword',
            'sentiment': 'negative' if max_score > 0.5 else 'neutral',
            'confidence': max_score
        }

def send_report(message, categories, window_title, confidence, method):
    """Send a toxic message report to the parent backend server"""
    data = {
        "type": "toxic",
        "text": message,
        "categories": categories,
        "window_title": window_title,
        "confidence": confidence,
        "method": method,
        "timestamp": datetime.now().isoformat(),
        "source": "game_app",
        "game_title": window_title,
        "severity": "high" if confidence > 0.8 else "medium"
    }
    
    try:
        response = requests.post(f"{BACKEND_URL}/api/ocr/report", json=data)
        if response.status_code == 200:
            result = response.json()
            print(f"✅ Incident reported: {result.get('message', 'Success')}")
        else:
            print(f"❌ Failed to report incident: {response.status_code}")
    except Exception as e:
        print(f"❌ Failed to send report: {e}")

def simulate_monitoring():
    """Simulate OCR monitoring for demo purposes"""
    print("🔍 Starting OCR monitoring simulation...")
    print("📸 This is a demo version - simulating text detection")
    
    # Simulate some toxic messages
    test_messages = [
        "You're so stupid!",
        "How old are you?",
        "Can we meet?",
        "You're so hot!",
        "Great game!",
        "Hello there!",
        "I hate you!",
        "Send me your number!"
    ]
    
    toxicity_detector = SimpleToxicityDetector()
    
    for i, message in enumerate(test_messages, 1):
        print(f"\n--- Message {i} ---")
        print(f"Detected text: '{message}'")
        
        # Detect toxicity
        result = toxicity_detector.detect_toxicity(message)
        
        if result['is_toxic']:
            print(f"🚨 TOXIC CONTENT DETECTED!")
            print(f"   Score: {result['overall_score']:.2f}")
            print(f"   Categories: {list(result['categories'].keys())}")
            print(f"   Method: {result['method']}")
            
            # Send report
            send_report(
                message=message,
                categories=result['categories'],
                window_title="Demo Game Window",
                confidence=result['confidence'],
                method=result['method']
            )
        else:
            print(f"✅ No toxicity detected")
        
        time.sleep(2)  # Simulate processing time
    
    print("\n🎉 Monitoring simulation complete!")

def main():
    """Main function"""
    print("🚀 SafePlayAI OCR Monitor")
    print("=" * 50)
    
    # Initialize license manager
    license_manager = SimpleLicenseManager()
    
    # Get and validate license
    license_key = license_manager.get_license_key()
    if not license_key:
        print("❌ No valid license key provided")
        sys.exit(1)
    
    print(f"\n✅ License validated: {license_key}")
    print(f"🖥️  Device ID: {license_manager.device_id}")
    print(f"🕐 Started at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("\n" + "=" * 50)
    
    # Start monitoring
    try:
        simulate_monitoring()
    except KeyboardInterrupt:
        print("\n\n⏹️  Monitoring stopped by user")
    except Exception as e:
        print(f"\n❌ Error during monitoring: {e}")
    
    print("\n👋 SafePlayAI OCR Monitor stopped")

if __name__ == "__main__":
    main() 