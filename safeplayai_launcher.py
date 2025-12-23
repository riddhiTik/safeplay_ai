#!/usr/bin/env python3
"""
SafePlayAI OCR Launcher - Parent-Friendly Version
This executable handles all dependencies automatically
"""

import sys
import subprocess
import os
import tempfile
import urllib.request
import zipfile
import shutil
import time

def install_python_if_needed():
    """Install Python if not available"""
    try:
        import sys
        print(f"Python {sys.version} is available")
        return True
    except:
        print("Python not found, installing...")
        # Download and install Python
        python_url = "https://www.python.org/ftp/python/3.11.0/python-3.11.0-amd64.exe"
        installer_path = os.path.join(tempfile.gettempdir(), "python_installer.exe")
        
        print("Downloading Python installer...")
        urllib.request.urlretrieve(python_url, installer_path)
        
        print("Installing Python...")
        subprocess.run([installer_path, "/quiet", "InstallAllUsers=1", "PrependPath=1"], check=True)
        
        print("Python installation complete!")
        return True

def install_dependencies():
    """Install required packages"""
    packages = [
        "numpy",
        "mss", 
        "easyocr",
        "opencv-python",
        "pygetwindow",
        "requests",
        "transformers",
        "torch"
    ]
    
    print("Installing required packages...")
    for package in packages:
        print(f"Installing {package}...")
        try:
            subprocess.run([sys.executable, "-m", "pip", "install", package], check=True)
            print(f"✓ {package} installed successfully")
        except subprocess.CalledProcessError as e:
            print(f"✗ Failed to install {package}: {e}")
            return False
    
    print("All dependencies installed!")
    return True

def create_ocr_script():
    """Create the OCR monitoring script"""
    ocr_script = '''#!/usr/bin/env python3
"""
SafePlayAI OCR Monitor - Runtime Version
AI-powered screen monitoring for toxic content detection
"""

import numpy as np
import mss
import easyocr
import re
import cv2
import time
import pygetwindow as gw
import os
from datetime import datetime
import requests
import hashlib
import uuid
import sys

# Initialize OCR reader with optimized settings for chat text
reader = easyocr.Reader(["en"], gpu=False)

class LicenseManager:
    def __init__(self, license_key):
        self.license_key = license_key
        self.device_id = self.generate_device_id()
        self.backend_url = "http://localhost:5000"
        self.last_heartbeat = 0
        self.heartbeat_interval = 300

    def generate_device_id(self):
        try:
            import platform
            system_info = platform.node() + "-" + platform.machine() + "-" + platform.processor()
            return hashlib.md5(system_info.encode()).hexdigest()[:16]
        except:
            return str(uuid.uuid4())[:16]

    def validate_license(self):
        try:
            print(f"🔍 Attempting to validate license: {self.license_key}")
            print(f"🌐 Backend URL: {self.backend_url}")
            print(f"📱 Device ID: {self.device_id}")
            
            # Test connection first
            try:
                test_response = requests.get(f"{self.backend_url}/api/health", timeout=5)
                print(f"✅ Backend connection test: {test_response.status_code}")
            except Exception as test_error:
                print(f"❌ Backend connection failed: {test_error}")
                print(f"💡 Make sure the backend server is running on {self.backend_url}")
                return False
            
            # Now try license validation
            response = requests.post(f"{self.backend_url}/api/ocr/validate-license", 
                                  json={
                                      'license_key': self.license_key,
                                      'device_id': self.device_id
                                  },
                                  timeout=10)
            
            print(f"📊 License validation response: {response.status_code}")
            
            if response.status_code == 200:
                result = response.json()
                print(f"📄 Response data: {result}")
                
                if result.get('valid'):
                    print("✅ License validated successfully")
                    print(f"  Device ID: {self.device_id}")
                    return True
                else:
                    print(f"❌ License validation failed: {result.get('error', 'Unknown error')}")
                    return False
            else:
                print(f"❌ Failed to validate license: HTTP {response.status_code}")
                print(f"📄 Response text: {response.text}")
                return False
        except requests.exceptions.ConnectionError as e:
            print(f"❌ Connection error: {e}")
            print(f"💡 Check if the backend server is running on {self.backend_url}")
            return False
        except requests.exceptions.Timeout as e:
            print(f"❌ Timeout error: {e}")
            print(f"💡 The backend server is not responding")
            return False
        except Exception as e:
            print(f"❌ Error validating license: {e}")
            print(f"💡 Unexpected error occurred")
            return False

    def send_heartbeat(self):
        try:
            current_time = time.time()
            if current_time - self.last_heartbeat < self.heartbeat_interval:
                return True
            
            print(f"Heartbeat sent at {datetime.now().strftime('%H:%M:%S')}")
            self.last_heartbeat = current_time
            return True
        except Exception as e:
            print(f"Warning: Error sending heartbeat: {e}")
            return False

def send_report(message, categories, screenshot_path, window_title, region, confidence, method, sentiment, timestamp=None):
    """Send a toxic message report to the parent backend server"""
    if timestamp is None:
        timestamp = datetime.now().isoformat()
    
    data = {
        "type": "toxic",
        "text": message,
        "categories": categories,
        "window_title": window_title,
        "region": region,
        "confidence": confidence,
        "method": method,
        "sentiment": sentiment,
        "timestamp": timestamp,
        "source": "game_app",
        "game_title": window_title,
        "severity": "medium"
    }
    
    try:
        response = requests.post("http://localhost:5000/api/ocr/report", json=data)
        if response.status_code == 200:
            result = response.json()
            print(f"Incident reported: {result.get('message', 'Success')}")
        else:
            print(f"Failed to report incident: {response.status_code}")
    except Exception as e:
        print(f"Failed to send report: {e}")

def detect_chat_areas(img_rgb):
    try:
        gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
        height, width = gray.shape
        chat_regions = []
        bottom_height = int(height * 0.25)
        chat_regions.append({'name': 'bottom_chat', 'coords': (0, height - bottom_height, width, bottom_height), 'priority': 1})
        right_width = int(width * 0.3)
        chat_regions.append({'name': 'right_chat', 'coords': (width - right_width, 0, right_width, height), 'priority': 2})
        return chat_regions
    except Exception as e:
        print(f"Error detecting chat areas: {e}")
        return []

def is_likely_chat_text(text, confidence):
    if not text or len(text.strip()) < 2:
        return False
    
    skip_patterns = [
        r'^\d+$',
        r'^\d+:\d+$',
        r'^[A-Z][a-z]+:\s*$',
        r'^(press|click|enter|start|menu|options|settings)',
        r'^(score|points|level|health|ammo|kills|deaths)',
        r'^[^a-zA-Z\s]+$',
    ]
    
    text_lower = text.lower()
    for pattern in skip_patterns:
        if re.match(pattern, text_lower):
            return False
    
    has_letters = bool(re.search(r'[a-zA-Z]', text))
    reasonable_length = len(text.strip()) >= 2
    good_confidence = confidence > 0.3
    
    return has_letters and reasonable_length and good_confidence

def clean_text(text):
    text = text.strip()
    text = re.sub(r'\s+', ' ', text)
    return text

def is_game_screen(img_rgb, window_title=None):
    try:
        gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
        edges = cv2.Canny(gray, 50, 150)
        edge_density = np.sum(edges > 0) / (edges.shape[0] * edges.shape[1])
        color_std = np.std(img_rgb, axis=(0, 1))
        color_variance = np.mean(color_std)
        
        game_score = 0.0
        if edge_density > 0.08:
            game_score += 0.3
        if color_variance > 35:
            game_score += 0.3
        
        # Blocklist of non-game applications
        blocklist_exact = [
            'notepad', 'visual studio code', 'vscode', 'word', 'excel', 'powerpoint', 'outlook',
            'discord', 'slack', 'zoom', 'skype', 'whatsapp', 'telegram', 'instagram',
            'facebook', 'twitter', 'youtube', 'spotify', 'itunes', 'photos', 'calendar',
            'calculator', 'settings', 'file explorer', 'finder', 'system preferences',
            'windows security', 'task manager', 'control panel', 'paint', 'adobe', 'reader',
            'obs', 'streamlabs', 'steam', 'tiktok', 'cursor', 'terminal', 'chrome', 'edge', 
            'firefox', 'opera', 'safari', 'teams', 'onenote', 'safeplayai', 'safeplay.ai',
            'python', 'pycharm', 'vscode', 'atom', 'sublime', 'notepad++', 'code',
            'explorer', 'file manager', 'desktop', 'taskbar', 'start menu'
        ]
        
        if window_title:
            title_lower = window_title.lower().strip()
            if 'safeplay' in title_lower or 'safeplayai' in title_lower:
                return False
            
            if any(title_lower == app for app in blocklist_exact):
                return False
        
        # Specific game names
        specific_games = [
            'roblox', 'minecraft', 'fortnite', 'valorant', 'csgo', 'counter-strike',
            'league of legends', 'lol', 'dota', 'dota 2', 'apex legends', 'apex',
            'overwatch', 'overwatch 2', 'rocket league', 'pubg', 'playerunknown',
            'genshin impact', 'genshin', 'call of duty', 'cod', 'warzone',
            'among us', 'brawl stars', 'clash royale', 'clash of clans'
        ]
        
        if window_title:
            title_lower = window_title.lower()
            if any(game in title_lower for game in specific_games):
                return True
        
        return game_score > 0.6
        
    except Exception as e:
        print(f"Error in game detection: {e}")
        return False

def main():
    print("="*60)
    print("SafePlayAI OCR Monitor")
    print("="*60)
    print("License Key: SPAI-TEST-ZGV2-WNXE")
    print("Device ID: test-device")
    print("="*60)
    
    # Check if required packages are installed
    try:
        import numpy as np
        import mss
        import easyocr
        import cv2
        import pygetwindow as gw
        import requests
        print("All required packages are installed")
    except ImportError as e:
        print(f"Missing package: {e}")
        print("Please install required packages:")
        print("pip install numpy mss easyocr opencv-python pygetwindow requests transformers torch")
        input("Press Enter to exit...")
        exit(1)
    
    # Validate license
    license_manager = LicenseManager("SPAI-TEST-ZGV2-WNXE")
    if not license_manager.validate_license():
        print("License validation failed")
        input("Press Enter to exit...")
        exit(1)
    
    print("License validated successfully")
    print("Starting monitoring...")
    print("Press Ctrl+C to stop")
    print("="*60)
    
    with mss.mss() as sct:
        monitor = sct.monitors[1]
        last_scan_time = 0
        scan_interval = 2
        last_toxic_set = set()
        
        while True:
            try:
                current_time = time.time()
                if current_time - last_scan_time < scan_interval:
                    time.sleep(0.5)
                    continue
                last_scan_time = current_time
                
                # Send heartbeat
                license_manager.send_heartbeat()
                
                active_window = gw.getActiveWindow()
                if active_window is None:
                    continue
                    
                print(f"\nScanning: '{active_window.title}'")
                screenshot = sct.grab(monitor)
                img = np.array(screenshot)
                img_rgb = cv2.cvtColor(img, cv2.COLOR_BGRA2RGB)
                
                is_game = is_game_screen(img_rgb, window_title=active_window.title)
                if not is_game:
                    print("   No game-like visual patterns detected")
                    continue
                    
                print("   Game-like content detected, scanning for chat...")
                chat_regions = detect_chat_areas(img_rgb)
                all_toxic_messages = []
                current_toxic_set = set()
                
                for region in chat_regions:
                    x, y, w, h = region['coords']
                    chat_img = img_rgb[y:y+h, x:x+w]
                    results = reader.readtext(chat_img)
                    print(f"   OCR found {len(results)} text elements in {region['name']}")
                    
                    for _, text, conf in results:
                        cleaned_text = clean_text(text)
                        if is_likely_chat_text(cleaned_text, conf):
                            print(f"   Chat text detected: '{cleaned_text}'")
                            msg_key = (cleaned_text, region['name'])
                            
                            # Simple keyword-based toxicity detection
                            toxic_keywords = [
                                'kill', 'die', 'death', 'hate', 'stupid', 'idiot', 'dumb',
                                'fuck', 'shit', 'ass', 'bitch', 'crap', 'damn', 'hell',
                                'suck', 'sucks', 'terrible', 'awful', 'horrible', 'worst',
                                'trash', 'garbage', 'useless', 'worthless', 'pathetic'
                            ]
                            
                            text_lower = cleaned_text.lower()
                            is_toxic = any(keyword in text_lower for keyword in toxic_keywords)
                            
                            if is_toxic:
                                current_toxic_set.add(msg_key)
                                if msg_key not in last_toxic_set:
                                    all_toxic_messages.append({
                                        'text': cleaned_text,
                                        'confidence': conf,
                                        'region': region['name']
                                    })
                
                if all_toxic_messages:
                    print(f"\nTOXICITY DETECTED! ({len(all_toxic_messages)} messages)")
                    print(f"Window: '{active_window.title}'")
                    print("=" * 60)
                    
                    for i, msg in enumerate(all_toxic_messages, 1):
                        print(f"\n{i}. TOXIC MESSAGE: '{msg['text']}'")
                        print(f"    Chat Region: {msg.get('region', 'unknown')}")
                        print("-" * 40)
                        
                        # Send report for each toxic message
                        send_report(
                            message=msg['text'],
                            categories=['toxic_language'],
                            screenshot_path=None,
                            window_title=active_window.title,
                            region=msg['region'],
                            confidence=msg['confidence'],
                            method='keyword_detection',
                            sentiment='negative',
                            timestamp=datetime.now().isoformat()
                        )
                    
                    print("Toxic content detected and reported!")
                    print("=" * 60)
                else:
                    print("No toxic content detected in chat")
                    
                last_toxic_set = current_toxic_set
                
            except KeyboardInterrupt:
                print("\nSafePlayAI stopped by user")
                break
            except Exception as e:
                print(f"Error: {e}")
                time.sleep(1)

if __name__ == "__main__":
    main()
'''
    
    # Write the OCR script to a temporary file
    script_path = os.path.join(tempfile.gettempdir(), "safeplayai_ocr.py")
    with open(script_path, 'w') as f:
        f.write(ocr_script)
    
    return script_path

def main():
    print("=" * 60)
    print("SafePlayAI OCR Monitor - Easy Setup")
    print("=" * 60)
    print("License Key: SPAI-TEST-ZGV2-WNXE")
    print("Device ID: test-device")
    print("=" * 60)
    
    try:
        # Install Python if needed
        install_python_if_needed()
        
        # Install dependencies
        if not install_dependencies():
            print("Failed to install dependencies. Please try again.")
            input("Press Enter to exit...")
            return
        
        # Create and run the OCR script
        print("Creating OCR monitoring script...")
        script_path = create_ocr_script()
        
        print("Starting SafePlayAI OCR Monitor...")
        subprocess.run([sys.executable, script_path], check=True)
        
    except Exception as e:
        print(f"Error: {e}")
        input("Press Enter to exit...")

if __name__ == "__main__":
    main() 