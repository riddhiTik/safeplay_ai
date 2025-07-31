#!/usr/bin/env python3
"""
Test script for SafePlayAI Parent Backend
"""

import requests
import json

def test_parent_backend():
    base_url = "http://localhost:5001"
    
    print("Testing SafePlayAI Parent Backend")
    print("=" * 40)
    
    # Test 1: Health check
    print("\n1. Testing health check...")
    try:
        response = requests.get(f"{base_url}/health")
        if response.status_code == 200:
            print("✅ Health check passed")
            print(f"   Response: {response.json()}")
        else:
            print(f"❌ Health check failed: {response.status_code}")
    except Exception as e:
        print(f"❌ Health check error: {e}")
    
    # Test 2: Report incident from OCR app
    print("\n2. Testing OCR app incident report...")
    ocr_incident = {
        "type": "toxic",
        "text": "you suck at this game",
        "confidence": 0.85,
        "source": "game_app",
        "method": "ai+rule-based",
        "game_title": "Roblox",
        "window_title": "Roblox - Game"
    }
    
    try:
        response = requests.post(f"{base_url}/api/report", json=ocr_incident)
        if response.status_code == 200:
            print("✅ OCR incident report successful")
            print(f"   Response: {response.json()}")
        else:
            print(f"❌ OCR incident report failed: {response.status_code}")
            print(f"   Error: {response.text}")
    except Exception as e:
        print(f"❌ OCR incident report error: {e}")
    
    # Test 3: Report incident from web extension
    print("\n3. Testing web extension incident report...")
    web_incident = {
        "type": "predatory",
        "text": "how old are you?",
        "confidence": 0.95,
        "source": "web_extension",
        "method": "rule-based",
        "url": "https://skribbl.io",
        "window_title": "Skribbl.io - Drawing Game"
    }
    
    try:
        response = requests.post(f"{base_url}/api/report", json=web_incident)
        if response.status_code == 200:
            print("✅ Web extension incident report successful")
            print(f"   Response: {response.json()}")
        else:
            print(f"❌ Web extension incident report failed: {response.status_code}")
            print(f"   Error: {response.text}")
    except Exception as e:
        print(f"❌ Web extension incident report error: {e}")
    
    # Test 4: Get alerts
    print("\n4. Testing get alerts...")
    try:
        response = requests.get(f"{base_url}/api/alerts")
        if response.status_code == 200:
            data = response.json()
            print("✅ Get alerts successful")
            print(f"   Found {data.get('count', 0)} alerts")
        else:
            print(f"❌ Get alerts failed: {response.status_code}")
            print(f"   Error: {response.text}")
    except Exception as e:
        print(f"❌ Get alerts error: {e}")
    
    # Test 5: Get stats
    print("\n5. Testing get stats...")
    try:
        response = requests.get(f"{base_url}/api/stats")
        if response.status_code == 200:
            data = response.json()
            print("✅ Get stats successful")
            print(f"   Stats: {data.get('stats', {})}")
        else:
            print(f"❌ Get stats failed: {response.status_code}")
            print(f"   Error: {response.text}")
    except Exception as e:
        print(f"❌ Get stats error: {e}")
    
    print("\n" + "=" * 40)
    print("Test completed!")

if __name__ == "__main__":
    test_parent_backend() 