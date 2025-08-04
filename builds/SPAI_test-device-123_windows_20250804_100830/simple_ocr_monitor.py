#!/usr/bin/env python3
"""
SafePlayAI Simple OCR Monitor
Simplified version without heavy dependencies for easier packaging
"""

import time
import json
import requests
import threading
import os
import sys
from datetime import datetime
import logging
import subprocess
import platform

# Configuration - will be replaced during build
LICENSE_KEY = "SPAI-TEST-1234-5678"
DEVICE_ID = "test-device-123"
PARENT_EMAIL = "test@example.com"

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('safeplayai.log'),
        logging.StreamHandler()
    ]
)

class SimpleSafePlayAIMonitor:
    def __init__(self):
        self.license_key = LICENSE_KEY
        self.device_id = DEVICE_ID
        self.parent_email = PARENT_EMAIL
        self.is_running = False
        self.toxicity_threshold = 0.7
        
        # Simple keyword-based toxicity detection
        self.toxic_keywords = [
            'kill yourself', 'kys', 'die', 'hate', 'stupid', 'idiot',
            'retard', 'fuck', 'shit', 'bitch', 'whore', 'slut',
            'nigger', 'faggot', 'gay', 'trash', 'noob', 'uninstall',
            'kys', 'stfu', 'gtfo', 'fuck off', 'fuck you'
        ]
        
        logging.info("Simple SafePlayAI Monitor initialized")
    
    def capture_screen_text(self):
        """Capture screen text using system tools"""
        try:
            # Use system clipboard as a simple approach
            # In a real implementation, this would use OCR
            # For now, we'll simulate text capture
            return self._simulate_text_capture()
        except Exception as e:
            logging.error(f"Screen capture failed: {e}")
            return None
    
    def _simulate_text_capture(self):
        """Simulate text capture for testing"""
        # Simulate different types of gaming chat
        import random
        sample_texts = [
            "Hello everyone!",
            "Good game!",
            "You're so stupid",
            "Kill yourself",
            "Nice play!",
            "You're trash",
            "Great teamwork!",
            "Fuck you",
            "Good job team!",
            "You're an idiot"
        ]
        return random.choice(sample_texts)
    
    def analyze_toxicity(self, text):
        """Analyze text for toxic content using simple keyword matching"""
        if not text:
            return 0.0
            
        text_lower = text.lower()
        toxic_count = sum(1 for keyword in self.toxic_keywords if keyword in text_lower)
        
        # Calculate toxicity score
        toxicity_score = min(toxic_count / len(self.toxic_keywords), 1.0)
        
        return toxicity_score
    
    def send_alert(self, text, toxicity_score):
        """Send alert to parent dashboard"""
        alert_data = {
            'device_id': self.device_id,
            'parent_email': self.parent_email,
            'child_name': self.child_name,
            'timestamp': datetime.now().isoformat(),
            'toxic_text': text,
            'toxicity_score': toxicity_score,
            'license_key': self.license_key
        }
        
        try:
            # Send to SafePlayAI backend
            response = requests.post(
                'http://localhost:5000/api/ocr/report',
                json=alert_data,
                timeout=10
            )
            
            if response.status_code == 200:
                logging.info(f"Alert sent successfully: {toxicity_score:.2f}")
            else:
                logging.warning(f"Failed to send alert: {response.status_code}")
                
        except Exception as e:
            logging.error(f"Failed to send alert: {e}")
    
    def send_heartbeat(self):
        """Send heartbeat to backend"""
        try:
            heartbeat_data = {
                'device_id': self.device_id,
                'license_key': self.license_key,
                'timestamp': datetime.now().isoformat()
            }
            
            response = requests.post(
                'http://localhost:5000/api/ocr/heartbeat',
                json=heartbeat_data,
                timeout=5
            )
            
            if response.status_code == 200:
                logging.debug("Heartbeat sent successfully")
            else:
                logging.warning(f"Heartbeat failed: {response.status_code}")
                
        except Exception as e:
            logging.error(f"Heartbeat error: {e}")
    
    def monitor_gaming(self):
        """Main monitoring loop"""
        logging.info("Starting Simple SafePlayAI gaming monitor...")
        logging.info(f"Monitoring for: {self.child_name}")
        logging.info(f"License: {self.license_key}")
        
        self.is_running = True
        heartbeat_counter = 0
        
        while self.is_running:
            try:
                # Capture screen text
                text = self.capture_screen_text()
                
                if text:
                    # Analyze for toxicity
                    toxicity_score = self.analyze_toxicity(text)
                    
                    # Send alert if toxic content detected
                    if toxicity_score > self.toxicity_threshold:
                        logging.warning(f"Toxic content detected: {toxicity_score:.2f} - '{text}'")
                        self.send_alert(text, toxicity_score)
                
                # Send heartbeat every 30 seconds
                heartbeat_counter += 1
                if heartbeat_counter >= 15:  # 15 * 2 seconds = 30 seconds
                    self.send_heartbeat()
                    heartbeat_counter = 0
                
                # Wait before next capture
                time.sleep(2)
                
            except KeyboardInterrupt:
                logging.info("Monitoring stopped by user")
                break
            except Exception as e:
                logging.error(f"Monitoring error: {e}")
                time.sleep(5)
        
        logging.info("Simple SafePlayAI monitoring stopped")

def main():
    """Main entry point"""
    print("🛡️ SafePlayAI Simple Gaming Monitor")
    print("=" * 40)
    
    # Verify license
    if not LICENSE_KEY.startswith("SPAI-"):
        print("❌ Invalid license key")
        sys.exit(1)
    
    print(f"✅ License verified: {LICENSE_KEY}")
    print(f"👤 Monitoring for: {CHILD_NAME}")
    print(f"📧 Parent email: {PARENT_EMAIL}")
    print("=" * 40)
    print("🚀 Starting monitoring... (Press Ctrl+C to stop)")
    print()
    
    # Start monitoring
    monitor = SimpleSafePlayAIMonitor()
    
    try:
        monitor.monitor_gaming()
    except KeyboardInterrupt:
        print("\n🛑 Monitoring stopped")
    except Exception as e:
        print(f"❌ Error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main() 