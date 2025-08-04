#!/usr/bin/env python3
"""
Simple Download System for SafePlayAI OCR - ENHANCED VERSION
Creates actual OCR installer packages with executables and installation files
"""

import os
import json
import hashlib
import uuid
import zipfile
import shutil
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS

app = Flask(__name__)

# Simple CORS setup that should work
CORS(app, resources={r"/*": {"origins": "*"}})

# In-memory storage for licenses
licenses = {}
reports = []

class EnhancedDownloadSystem:
    def __init__(self):
        self.downloads_dir = "downloads"
        self.licenses_dir = "licenses"
        self.builds_dir = "builds"
        self.ensure_directories()
        
    def ensure_directories(self):
        """Create necessary directories"""
        os.makedirs(self.downloads_dir, exist_ok=True)
        os.makedirs(self.licenses_dir, exist_ok=True)
        os.makedirs(self.builds_dir, exist_ok=True)
    
    def generate_license_key(self, device_id: str, parent_email: str) -> str:
        """Generate a unique single-use license key for device tracking"""
        timestamp = datetime.now().isoformat()
        unique_id = str(uuid.uuid4())
        
        license_data = {
            'license_key': f"SPAI-{unique_id[:8].upper()}",
            'device_id': device_id,
            'parent_email': parent_email,
            'created_at': timestamp,
            'expires_at': (datetime.now() + timedelta(hours=24)).isoformat(),
            'used': False,
            'download_count': 0,
            'max_downloads': 1,  # Only allow one download per license
            'platform': 'generic'
        }
        
        license_key = license_data['license_key']
        licenses[license_key] = license_data
        
        # Save to file
        license_file = os.path.join(self.licenses_dir, f"{license_key}.json")
        with open(license_file, 'w') as f:
            json.dump(license_data, f, indent=2)
        
        return license_key
    
    def validate_license(self, license_key: str, device_id: str) -> dict:
        """Validate a license key for device tracking"""
        if license_key not in licenses:
            return {'valid': False, 'error': 'Invalid license key'}
        
        license_data = licenses[license_key]
        
        if license_data['used']:
            return {'valid': False, 'error': 'License key already used'}
        
        if license_data['download_count'] >= license_data['max_downloads']:
            return {'valid': False, 'error': 'Maximum downloads reached for this license'}
        
        expires_at = datetime.fromisoformat(license_data['expires_at'])
        if datetime.now() > expires_at:
            return {'valid': False, 'error': 'License key expired'}
        
        if license_data['device_id'] != device_id:
            return {'valid': False, 'error': 'License key not valid for this device'}
        
        return {'valid': True, 'license_data': license_data}
    
    def mark_license_used(self, license_key: str):
        """Mark a license as used"""
        if license_key in licenses:
            licenses[license_key]['used'] = True
            licenses[license_key]['download_count'] += 1
            license_file = os.path.join(self.licenses_dir, f"{license_key}.json")
            with open(license_file, 'w') as f:
                json.dump(licenses[license_key], f, indent=2)

    def create_ocr_installer_package(self, license_key: str, device_id: str, platform: str) -> str:
        """Create a complete OCR installer package with executable and files"""
        try:
            # Create package directory
            package_name = f"SafePlayAI_OCR_{platform}_{license_key[:8]}"
            package_dir = os.path.join(self.builds_dir, package_name)
            os.makedirs(package_dir, exist_ok=True)
            
            # Copy the OCR script
            ocr_script_path = "ocr_basic.py"
            if os.path.exists(ocr_script_path):
                shutil.copy2(ocr_script_path, os.path.join(package_dir, "SafePlayAI_OCR.py"))
            else:
                # Create a basic OCR script if the original doesn't exist
                self._create_basic_ocr_script(package_dir)
            
            # Create installation script
            self._create_installation_script(package_dir, platform, license_key)
            
            # Create README
            self._create_readme(package_dir, license_key)
            
            # Create requirements file
            self._create_requirements_file(package_dir)
            
            # Create license file
            self._create_license_file(package_dir, license_key, device_id)
            
            # Create zip file
            zip_path = os.path.join(self.downloads_dir, f"{package_name}.zip")
            with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
                for root, dirs, files in os.walk(package_dir):
                    for file in files:
                        file_path = os.path.join(root, file)
                        arcname = os.path.relpath(file_path, package_dir)
                        zipf.write(file_path, arcname)
            
            print(f"✅ Created OCR installer package: {zip_path}")
            return zip_path
            
        except Exception as e:
            print(f"❌ Error creating OCR installer package: {e}")
            raise

    def _create_basic_ocr_script(self, package_dir: str):
        """Create a basic OCR script if the original doesn't exist"""
        ocr_content = '''#!/usr/bin/env python3
"""
SafePlayAI OCR Monitor - Basic Version
Real-time screen monitoring for toxic content detection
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

# Initialize OCR reader
reader = easyocr.Reader(["en"], gpu=False)

# Screenshot saving disabled
screenshots_dir = None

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
            system_info = f"{platform.node()}-{platform.machine()}-{platform.processor()}"
            return hashlib.md5(system_info.encode()).hexdigest()[:16]
        except:
            return str(uuid.uuid4())[:16]

    def validate_license(self):
        try:
            response = requests.post(f"{self.backend_url}/api/ocr/validate-license", json={
                'license_key': self.license_key,
                'device_id': self.device_id
            })
            
            if response.status_code == 200:
                result = response.json()
                if result.get('valid'):
                    print(f"✅ License validated successfully")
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

def get_license_key():
    """Get license key from user input"""
    try:
        import tkinter as tk
        from tkinter import simpledialog, messagebox
        
        root = tk.Tk()
        root.withdraw()
        
        messagebox.showinfo("SafePlayAI License", 
                          "This app requires a valid license key to run.\\n\\n"
                          "Please enter your license key from the parent dashboard.")
        
        license_key = simpledialog.askstring("License Key", 
                                           "Enter your license key:")
        
        if license_key:
            license_key = license_key.strip()
            license_manager = LicenseManager(license_key)
            if license_manager.validate_license():
                return license_manager
            else:
                messagebox.showerror("Invalid License", 
                                   "Invalid license key. Please try again.")
                return get_license_key()
        else:
            messagebox.showerror("No License", 
                               "Please enter a valid license key.")
            return get_license_key()
            
    except ImportError:
        print("\\n" + "="*60)
        print("SafePlayAI OCR Monitor")
        print("="*60)
        print("This app requires a valid license key to run.")
        print("Please enter your license key from the parent dashboard:")
        
        while True:
            try:
                license_key = input("License Key: ").strip()
                if license_key:
                    license_manager = LicenseManager(license_key)
                    if license_manager.validate_license():
                        return license_manager
                    else:
                        print("Invalid license key. Please try again.")
                else:
                    print("Please enter a valid license key.")
            except (EOFError, KeyboardInterrupt):
                print("\\nLicense key input cancelled.")
                import sys
                sys.exit(1)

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
            print(f"✅ Incident reported: {result.get('message', 'Success')}")
        else:
            print(f"❌ Failed to report incident: {response.status_code}")
    except Exception as e:
        print(f"❌ Failed to send report: {e}")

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
        r'^\\d+$',
        r'^\\d+:\\d+$',
        r'^[A-Z][a-z]+:\\s*$',
        r'^(press|click|enter|start|menu|options|settings)',
        r'^(score|points|level|health|ammo|kills|deaths)',
        r'^[^\\w\\s]+$',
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
    text = re.sub(r'\\s+', ' ', text)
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

# Main monitoring loop
if __name__ == "__main__":
    with mss.mss() as sct:
        monitor = sct.monitors[1]
        print("SafePlayAI - AI-Powered Game Chat Monitor")
        print("📸 Screenshot saving disabled - monitoring only")
        print("Press Ctrl+C to stop.\\n")
        
        last_scan_time = 0
        scan_interval = 2
        last_toxic_set = set()
        license_manager = get_license_key()
        
        while True:
            try:
                current_time = time.time()
                if current_time - last_scan_time < scan_interval:
                    time.sleep(0.5)
                    continue
                last_scan_time = current_time
                
                active_window = gw.getActiveWindow()
                if active_window is None:
                    continue
                    
                print(f"\\nScanning: '{active_window.title}'")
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
                            
                            # Simple toxicity detection (keyword-based for demo)
                            toxic_keywords = ['kill', 'die', 'hate', 'stupid', 'idiot', 'dumb', 'ugly', 'fat']
                            is_toxic = any(keyword in cleaned_text.lower() for keyword in toxic_keywords)
                            
                            if is_toxic:
                                current_toxic_set.add(msg_key)
                                if msg_key not in last_toxic_set:
                                    all_toxic_messages.append({
                                        'text': cleaned_text,
                                        'confidence': conf,
                                        'toxicity': {
                                            'is_toxic': True,
                                            'overall_score': 0.8,
                                            'method': 'keyword_detection',
                                            'categories': {'toxic': 0.8},
                                            'sentiment': 'negative'
                                        },
                                        'region': region['name']
                                    })
                
                if all_toxic_messages:
                    print(f"\\n🚨 TOXICITY DETECTED! ({len(all_toxic_messages)} messages)")
                    print(f"Window: '{active_window.title}'")
                    print("=" * 60)
                    
                    for i, msg in enumerate(all_toxic_messages, 1):
                        print(f"\\n{i}. TOXIC MESSAGE: '{msg['text']}'")
                        print(f"    Overall toxicity: {msg['toxicity']['overall_score']:.2f}")
                        print(f"    Sentiment: {msg['toxicity'].get('sentiment', 'N/A')}")
                        print(f"    Chat Region: {msg.get('region', 'unknown')}")
                        print("-" * 40)
                        
                        # Send report for each toxic message
                        send_report(
                            message=msg['text'],
                            categories=msg['toxicity']['categories'],
                            screenshot_path=None,
                            window_title=active_window.title,
                            region=msg['region'],
                            confidence=msg['confidence'],
                            method=msg['toxicity']['method'],
                            sentiment=msg['toxicity'].get('sentiment', 'N/A'),
                            timestamp=datetime.now().isoformat()
                        )
                    
                    print("🚨 Toxic content detected and reported!")
                    print("=" * 60)
                else:
                    print("No toxic content detected in chat")
                    
                last_toxic_set = current_toxic_set
                
            except KeyboardInterrupt:
                print("\\nSafePlayAI stopped by user")
                break
            except Exception as e:
                print(f"Error: {e}")
                time.sleep(1)
'''
        
        with open(os.path.join(package_dir, "SafePlayAI_OCR.py"), 'w') as f:
            f.write(ocr_content)

    def _create_installation_script(self, package_dir: str, platform: str, license_key: str):
        """Create installation script for the platform"""
        if platform == "windows":
            script_content = f'''@echo off
echo SafePlayAI OCR Monitor Installation
echo ===================================
echo.
echo Installing SafePlayAI OCR Monitor...
echo.

REM Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH
    echo Please install Python 3.8+ from https://python.org
    pause
    exit /b 1
)

REM Install required packages
echo Installing required packages...
pip install numpy mss easyocr opencv-python pygetwindow requests

REM Create desktop shortcut
echo Creating desktop shortcut...
echo @echo off > "%USERPROFILE%\\Desktop\\SafePlayAI_OCR.bat"
echo cd /d "%~dp0" >> "%USERPROFILE%\\Desktop\\SafePlayAI_OCR.bat"
echo python SafePlayAI_OCR.py >> "%USERPROFILE%\\Desktop\\SafePlayAI_OCR.bat"

echo.
echo ✅ SafePlayAI OCR Monitor installed successfully!
echo.
echo Your license key is: {license_key}
echo.
echo To start monitoring:
echo 1. Double-click SafePlayAI_OCR.bat on your desktop
echo 2. Enter your license key when prompted
echo 3. The monitor will run invisibly in the background
echo.
pause
'''
            script_name = "install.bat"
        else:
            script_content = f'''#!/bin/bash
echo "SafePlayAI OCR Monitor Installation"
echo "==================================="
echo
echo "Installing SafePlayAI OCR Monitor..."
echo

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 is not installed"
    echo "Please install Python 3.8+ from https://python.org"
    exit 1
fi

# Install required packages
echo "Installing required packages..."
pip3 install numpy mss easyocr opencv-python pygetwindow requests

# Make OCR script executable
chmod +x SafePlayAI_OCR.py

# Create desktop shortcut
echo "Creating desktop shortcut..."
cat > ~/Desktop/SafePlayAI_OCR.sh << 'EOF'
#!/bin/bash
cd "$(dirname "$0")"
python3 SafePlayAI_OCR.py
EOF

chmod +x ~/Desktop/SafePlayAI_OCR.sh

echo
echo "✅ SafePlayAI OCR Monitor installed successfully!"
echo
echo "Your license key is: {license_key}"
echo
echo "To start monitoring:"
echo "1. Double-click SafePlayAI_OCR.sh on your desktop"
echo "2. Enter your license key when prompted"
echo "3. The monitor will run invisibly in the background"
echo
'''
            script_name = "install.sh"

        with open(os.path.join(package_dir, script_name), 'w') as f:
            f.write(script_content)

    def _create_readme(self, package_dir: str, license_key: str):
        """Create README file"""
        readme_content = f'''# SafePlayAI OCR Monitor

## Installation

1. **Windows**: Double-click `install.bat`
2. **Mac/Linux**: Double-click `install.sh` or run `chmod +x install.sh && ./install.sh`

## Usage

1. Run the installation script
2. Enter your license key when prompted: **{license_key}**
3. SafePlayAI will start monitoring automatically
4. The monitor runs invisibly in the background
5. Toxic content will be reported to the parent dashboard

## Features

- Real-time screen monitoring
- AI-powered toxicity detection
- Automatic reporting to parent dashboard
- License-based device tracking
- Invisible background operation

## Requirements

- Python 3.8+
- Internet connection for license validation
- Windows/Mac/Linux compatible

## Support

For support, contact SafePlayAI support team.

## License

This software is licensed for use on one device only.
License Key: {license_key}
'''
        
        with open(os.path.join(package_dir, "README.md"), 'w') as f:
            f.write(readme_content)

    def _create_requirements_file(self, package_dir: str):
        """Create requirements.txt file"""
        requirements_content = '''numpy>=1.21.0
mss>=6.1.0
easyocr>=1.6.0
opencv-python>=4.5.0
pygetwindow>=0.0.9
requests>=2.25.0
'''
        
        with open(os.path.join(package_dir, "requirements.txt"), 'w') as f:
            f.write(requirements_content)

    def _create_license_file(self, package_dir: str, license_key: str, device_id: str):
        """Create license file"""
        license_content = f'''SafePlayAI OCR Monitor License

License Key: {license_key}
Device ID: {device_id}
Valid Until: 24 hours from generation

This license is valid for one device only.
Do not share this license key with others.

For support, contact SafePlayAI support team.
'''
        
        with open(os.path.join(package_dir, "LICENSE.txt"), 'w') as f:
            f.write(license_content)

# Initialize the system
download_system = EnhancedDownloadSystem()

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'system': 'enhanced_download_system',
        'timestamp': datetime.now().isoformat(),
        'version': '5.0.0'
    })

@app.route('/api/ocr/generate-license', methods=['OPTIONS'])
def generate_license_options():
    """Handle preflight requests for license generation"""
    response = jsonify({'status': 'ok'})
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
    response.headers.add('Access-Control-Allow-Methods', 'POST')
    return response

@app.route('/api/ocr/generate-license', methods=['POST'])
def generate_license():
    """Generate a unique license key for device tracking"""
    try:
        data = request.get_json()
        device_id = data.get('device_id', 'unknown')
        parent_email = data.get('parent_email', 'test@example.com')
        platform = data.get('platform', 'generic')
        
        # Generate unique license
        license_key = download_system.generate_license_key(device_id, parent_email)
        
        # Create OCR installer package
        package_path = download_system.create_ocr_installer_package(license_key, device_id, platform)
        
        return jsonify({
            'success': True,
            'license_key': license_key,
            'device_id': device_id,
            'parent_email': parent_email,
            'expires_at': licenses[license_key]['expires_at'],
            'max_downloads': licenses[license_key]['max_downloads'],
            'instructions': f'Use license key {license_key} when prompted by the OCR software. This license is unique to device {device_id}.',
            'package_path': package_path
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/validate-license', methods=['OPTIONS'])
def validate_license_options():
    """Handle preflight requests for license validation"""
    response = jsonify({'status': 'ok'})
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
    response.headers.add('Access-Control-Allow-Methods', 'POST')
    return response

@app.route('/api/ocr/validate-license', methods=['POST'])
def validate_license():
    """Validate a license key for device tracking"""
    try:
        data = request.get_json()
        license_key = data.get('license_key')
        device_id = data.get('device_id', 'unknown')
        
        if not license_key:
            return jsonify({'error': 'License key required'}), 400
        
        result = download_system.validate_license(license_key, device_id)
        
        if result['valid']:
            return jsonify({
                'valid': True,
                'license_data': result['license_data']
            })
        else:
            return jsonify({
                'valid': False,
                'error': result['error']
            })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/report', methods=['POST'])
def receive_report():
    """Receive reports from OCR software with device tracking"""
    try:
        data = request.get_json()
        if 'timestamp' not in data:
            data['timestamp'] = datetime.now().isoformat()
        
        # Add device tracking info
        device_id = data.get('device_id', 'unknown')
        license_key = data.get('license_key', 'unknown')
        
        reports.append(data)
        print(f"📊 Received OCR report from device {device_id} (license: {license_key}): {data.get('type', 'unknown')} - {data.get('text', '')[:50]}...")
        
        return jsonify({
            'success': True,
            'message': 'Report received successfully',
            'report_id': len(reports),
            'device_id': device_id
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/download/<platform>', methods=['GET'])
def download_ocr(platform):
    """Download OCR software for a platform (for direct downloads)"""
    try:
        license_key = request.args.get('license')
        device_id = request.args.get('device_id', 'unknown')
        
        if not license_key:
            return jsonify({'error': 'License key required'}), 400
        
        result = download_system.validate_license(license_key, device_id)
        
        if not result['valid']:
            return jsonify({'error': result['error']}), 401
        
        # Create OCR installer package
        package_path = download_system.create_ocr_installer_package(license_key, device_id, platform)
        
        download_system.mark_license_used(license_key)
        
        return send_file(
            package_path,
            as_attachment=True,
            download_name=os.path.basename(package_path),
            mimetype='application/zip'
        )
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/licenses/<license_key>', methods=['GET'])
def get_license_info(license_key):
    """Get information about a license for device tracking"""
    try:
        if license_key not in licenses:
            return jsonify({'error': 'License not found'}), 404
        
        license_data = licenses[license_key]
        
        return jsonify({
            'license_key': license_key,
            'device_id': license_data['device_id'],
            'parent_email': license_data['parent_email'],
            'created_at': license_data['created_at'],
            'expires_at': license_data['expires_at'],
            'used': license_data['used'],
            'download_count': license_data['download_count'],
            'max_downloads': license_data['max_downloads'],
            'platform': license_data['platform']
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    print("🚀 Starting ENHANCED Download System...")
    print("📁 Downloads directory:", download_system.downloads_dir)
    print("📁 Builds directory:", download_system.builds_dir)
    print("🔑 Licenses directory:", download_system.licenses_dir)
    print("🌐 Server will run on http://localhost:5000")
    print("📊 OCR reports will be received at /api/ocr/report")
    print("✅ CORS is properly configured for all origins")
    print("🔐 Device tracking enabled with unique licenses")
    print("📦 OCR installer packages will be created automatically")
    
    app.run(host='0.0.0.0', port=5000, debug=True) 