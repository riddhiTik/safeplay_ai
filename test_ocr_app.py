#!/usr/bin/env python3
"""
Test version of SafePlayAI OCR App
Simulates incident detection for testing the complete system
"""

import time
import requests
import random
from datetime import datetime

# Backend URL
BACKEND_URL = "http://localhost:5001"

# Test incident types and messages
TEST_INCIDENTS = [
    {
        "type": "toxic",
        "text": "you're so bad at this game, uninstall now",
        "confidence": 0.92,
        "source": "game_app",
        "method": "ai+rule-based",
        "game_title": "Fortnite",
        "window_title": "Fortnite - Epic Games"
    },
    {
        "type": "predatory",
        "text": "how old are you? where do you live?",
        "confidence": 0.95,
        "source": "game_app",
        "method": "ai+rule-based",
        "game_title": "Roblox",
        "window_title": "Roblox - Game"
    },
    {
        "type": "sexual_harassment",
        "text": "send me nudes",
        "confidence": 0.98,
        "source": "game_app",
        "method": "ai+rule-based",
        "game_title": "Discord",
        "window_title": "Discord"
    },
    {
        "type": "threats_self_harm",
        "text": "kill yourself",
        "confidence": 0.96,
        "source": "game_app",
        "method": "ai+rule-based",
        "game_title": "Call of Duty",
        "window_title": "Call of Duty - Modern Warfare"
    },
    {
        "type": "gaming_toxicity",
        "text": "trash player, get good or quit",
        "confidence": 0.88,
        "source": "game_app",
        "method": "ai+rule-based",
        "game_title": "League of Legends",
        "window_title": "League of Legends"
    }
]

def send_incident_report(incident):
    """Send incident report to backend"""
    try:
        response = requests.post(f"{BACKEND_URL}/api/report", json=incident)
        if response.status_code == 200:
            result = response.json()
            print(f"✅ Incident reported successfully!")
            print(f"   ID: {result.get('id', 'N/A')}")
            print(f"   Type: {incident['type']}")
            print(f"   Game: {incident['game_title']}")
            print(f"   Text: \"{incident['text']}\"")
            return True
        else:
            print(f"❌ Failed to report incident: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Error reporting incident: {e}")
        return False

def test_ocr_app():
    """Test the OCR app by simulating incident detection"""
    print("🎮 SafePlayAI OCR App Test")
    print("=" * 50)
    print("This simulates the OCR app detecting incidents in games")
    print("Press Ctrl+C to stop the test")
    print()
    
    incident_count = 0
    
    try:
        while True:
            # Select a random incident
            incident = random.choice(TEST_INCIDENTS)
            
            print(f"🔍 Scanning for incidents...")
            time.sleep(2)  # Simulate scanning time
            
            # Simulate detection
            if random.random() < 0.3:  # 30% chance of detection
                print(f"🚨 Incident detected!")
                incident_count += 1
                
                # Send report to backend
                success = send_incident_report(incident)
                
                if success:
                    print(f"📊 Total incidents reported: {incident_count}")
                
                print("-" * 50)
            
            # Wait before next scan
            wait_time = random.randint(5, 15)
            print(f"⏳ Next scan in {wait_time} seconds...")
            time.sleep(wait_time)
            
    except KeyboardInterrupt:
        print("\n🛑 Test stopped by user")
        print(f"📈 Total incidents reported: {incident_count}")
        print("✅ Test completed!")

def test_single_incident():
    """Test a single incident report"""
    print("🧪 Testing Single Incident Report")
    print("=" * 40)
    
    incident = TEST_INCIDENTS[0]
    print(f"Testing incident: {incident['type']}")
    print(f"Text: \"{incident['text']}\"")
    print(f"Game: {incident['game_title']}")
    print()
    
    success = send_incident_report(incident)
    
    if success:
        print("✅ Single incident test passed!")
    else:
        print("❌ Single incident test failed!")

if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1 and sys.argv[1] == "single":
        test_single_incident()
    else:
        test_ocr_app() 