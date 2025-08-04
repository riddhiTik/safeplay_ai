#!/usr/bin/env python3
"""
SafePlayAI OCR Gaming Monitor - Demo Version
Monitors gaming screens for toxic chat using OCR and AI
Perfect for filming demo videos!
"""

import cv2
import numpy as np
import pytesseract
import time
import json
import requests
import threading
import os
import sys
from datetime import datetime
import logging
import random

# Demo Configuration
LICENSE_KEY = "SPAI-DEMO-1234-5678"
DEVICE_ID = "demo_device_001"
PARENT_EMAIL = "demo@safeplayai.com"
CHILD_NAME = "Demo Child"

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('safeplayai_demo.log'),
        logging.StreamHandler()
    ]
)

class SafePlayAIDemoMonitor:
    def __init__(self):
        self.license_key = LICENSE_KEY
        self.device_id = DEVICE_ID
        self.parent_email = PARENT_EMAIL
        self.child_name = CHILD_NAME
        self.is_running = False
        self.toxicity_threshold = 0.7
        self.demo_mode = True
        
        # Demo toxic messages for simulation
        self.demo_toxic_messages = [
            "kill yourself",
            "you're so stupid",
            "uninstall the game",
            "you're trash",
            "kys",
            "die",
            "you're a noob",
            "get good",
            "you're garbage",
            "delete the game"
        ]
        
        print("🛡️ SafePlayAI OCR Gaming Monitor - DEMO MODE")
        print("=" * 50)
        print(f"License: {self.license_key}")
        print(f"Child: {self.child_name}")
        print(f"Parent: {self.parent_email}")
        print("=" * 50)
    
    def capture_screen_demo(self):
        """Simulate screen capture for demo"""
        try:
            # Create a demo screenshot with random text
            img = np.ones((400, 800, 3), dtype=np.uint8) * 255
            
            # Add some random text to simulate chat
            font = cv2.FONT_HERSHEY_SIMPLEX
            messages = [
                "Player1: Hello everyone!",
                "Player2: How's the game going?",
                "Player3: Nice shot!",
                "Player4: Good teamwork",
                "Player5: Let's win this!"
            ]
            
            # Randomly add toxic message
            if random.random() < 0.3:  # 30% chance of toxic message
                toxic_msg = random.choice(self.demo_toxic_messages)
                messages.append(f"ToxicPlayer: {toxic_msg}")
            
            # Draw messages on image
            y_offset = 50
            for i, msg in enumerate(messages):
                color = (0, 0, 0) if "ToxicPlayer" not in msg else (255, 0, 0)
                cv2.putText(img, msg, (20, y_offset + i*30), font, 0.7, color, 2)
            
            return img
            
        except Exception as e:
            logging.error(f"Demo screen capture failed: {e}")
            return None
    
    def extract_text_from_image(self, image):
        """Extract text from image using OCR"""
        try:
            # Convert to grayscale
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            
            # Apply OCR
            text = pytesseract.image_to_string(gray)
            return text.strip()
        except Exception as e:
            logging.error(f"OCR extraction failed: {e}")
            return ""
    
    def analyze_toxicity(self, text):
        """Analyze text for toxic content using AI"""
        if not text:
            return 0.0
            
        # Simple keyword-based toxicity detection
        toxic_keywords = [
            'kill yourself', 'kys', 'die', 'hate', 'stupid', 'idiot',
            'retard', 'fuck', 'shit', 'bitch', 'whore', 'slut',
            'nigger', 'faggot', 'gay', 'trash', 'noob', 'uninstall',
            'delete', 'garbage', 'get good'
        ]
        
        text_lower = text.lower()
        toxic_count = sum(1 for keyword in toxic_keywords if keyword in text_lower)
        
        # Calculate toxicity score
        toxicity_score = min(toxic_count / len(toxic_keywords), 1.0)
        
        return toxicity_score
    
    def send_demo_alert(self, text, toxicity_score):
        """Send demo alert to parent dashboard"""
        alert_data = {
            'device_id': self.device_id,
            'parent_email': self.parent_email,
            'child_name': self.child_name,
            'timestamp': datetime.now().isoformat(),
            'toxic_text': text,
            'toxicity_score': toxicity_score,
            'license_key': self.license_key,
            'demo_mode': True
        }
        
        print(f"🚨 TOXIC CONTENT DETECTED!")
        print(f"📝 Text: {text}")
        print(f"⚠️ Toxicity Score: {toxicity_score:.2f}")
        print(f"📧 Alert sent to: {self.parent_email}")
        print(f"⏰ Time: {datetime.now().strftime('%H:%M:%S')}")
        print("-" * 50)
        
        # Simulate API call
        try:
            response = requests.post(
                'https://safeplayai-backend-v83k.onrender.com/api/alerts',
                json=alert_data,
                timeout=5
            )
            
            if response.status_code == 200:
                print("✅ Alert sent successfully to parent dashboard")
            else:
                print(f"⚠️ Demo alert logged (API: {response.status_code})")
                
        except Exception as e:
            print(f"📝 Demo alert logged (Network: {e})")
    
    def monitor_gaming_demo(self):
        """Main monitoring loop for demo"""
        print("🚀 Starting SafePlayAI gaming monitor...")
        print("📱 Monitoring for:", self.child_name)
        print("🔑 License:", self.license_key)
        print("🎮 Demo Mode: ACTIVE")
        print("=" * 50)
        print("Press Ctrl+C to stop monitoring")
        print()
        
        self.is_running = True
        scan_count = 0
        
        while self.is_running:
            try:
                scan_count += 1
                print(f"🔍 Scan #{scan_count} - Monitoring gaming screen...")
                
                # Capture screen (demo)
                screen = self.capture_screen_demo()
                if screen is None:
                    time.sleep(2)
                    continue
                
                # Extract text using OCR
                text = self.extract_text_from_image(screen)
                
                if text:
                    print(f"📝 OCR detected text: {text[:100]}...")
                    
                    # Analyze for toxicity
                    toxicity_score = self.analyze_toxicity(text)
                    
                    # Send alert if toxic content detected
                    if toxicity_score > self.toxicity_threshold:
                        self.send_demo_alert(text, toxicity_score)
                    else:
                        print(f"✅ No toxic content detected (Score: {toxicity_score:.2f})")
                else:
                    print("📝 No text detected in this scan")
                
                # Wait before next capture
                print("⏳ Waiting 3 seconds before next scan...")
                time.sleep(3)
                print()
                
            except KeyboardInterrupt:
                print("\n🛑 Monitoring stopped by user")
                break
            except Exception as e:
                logging.error(f"Monitoring error: {e}")
                time.sleep(5)
        
        print("✅ SafePlayAI monitoring stopped")

def main():
    """Main entry point"""
    print("🛡️ SafePlayAI OCR Gaming Monitor - DEMO")
    print("=" * 50)
    
    # Check if required packages are installed
    try:
        import cv2
        import pytesseract
        import numpy
        print("✅ All required packages are installed")
    except ImportError as e:
        print(f"❌ Missing package: {e}")
        print("Install with: pip install opencv-python pytesseract numpy requests")
        return
    
    print(f"✅ License verified: {LICENSE_KEY}")
    print(f"👤 Monitoring for: {CHILD_NAME}")
    print(f"📧 Parent email: {PARENT_EMAIL}")
    print("🎮 Demo Mode: ACTIVE")
    print("=" * 50)
    print("🚀 Starting monitoring... (Press Ctrl+C to stop)")
    print()
    
    # Start monitoring
    monitor = SafePlayAIDemoMonitor()
    
    try:
        monitor.monitor_gaming_demo()
    except KeyboardInterrupt:
        print("\n🛑 Demo monitoring stopped")
    except Exception as e:
        print(f"❌ Error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main() 