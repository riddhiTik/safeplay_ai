<<<<<<< HEAD
#!/usr/bin/env python3
"""
SafePlayAI Backend Server
Handles OCR package generation, license validation, and file downloads
"""

import os
import sys
import json
import uuid
import hashlib
import subprocess
import tempfile
import shutil
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from flask import Flask, request, jsonify, send_file, abort
from flask_cors import CORS
import requests
from werkzeug.utils import secure_filename

# Import our build system
from build_ocr_executables import build_executables, create_installation_scripts, create_readme, create_checksums
=======
from flask import Flask, request, jsonify
from flask_cors import CORS
>>>>>>> 7328946cf5ec29eff218024ce12794c559590248

app = Flask(__name__)
CORS(app)

<<<<<<< HEAD
# Configuration
UPLOAD_FOLDER = 'uploads'
BUILD_FOLDER = 'builds'
DIST_FOLDER = 'dist'
ALLOWED_EXTENSIONS = {'txt', 'pdf', 'png', 'jpg', 'jpeg', 'gif'}

# Ensure directories exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(BUILD_FOLDER, exist_ok=True)
os.makedirs(DIST_FOLDER, exist_ok=True)

# Supabase configuration (using real credentials)
SUPABASE_URL = os.getenv('SUPABASE_URL', 'https://fkriutxzvkahljyrovvh.supabase.co')
SUPABASE_ANON_KEY = os.getenv('SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY')

class PackageManager:
    """Manages OCR package generation and distribution"""
    
    def __init__(self):
        self.build_cache = {}
        self.package_versions = {
            'windows': '1.0.0',
            'macos': '1.0.0', 
            'linux': '1.0.0'
        }
    
    def generate_package_id(self, device_id: str, platform: str) -> str:
        """Generate unique package ID"""
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        return f"SPAI_{device_id}_{platform}_{timestamp}"
    
    def build_package(self, device_id: str, platform: str, license_key: str) -> Dict:
        """Build OCR package for specific platform"""
        try:
            package_id = self.generate_package_id(device_id, platform)
            build_dir = os.path.join(BUILD_FOLDER, package_id)
            
            # Create build directory
            os.makedirs(build_dir, exist_ok=True)
            
            # Copy source files
            source_files = ['ocr_basic_pyinstaller.py']
            for file in source_files:
                if os.path.exists(file):
                    shutil.copy2(file, build_dir)
            
            # Create license file
            license_file = os.path.join(build_dir, 'license.txt')
            with open(license_file, 'w') as f:
                f.write(license_key)
            
            # Create device config
            device_config = {
                'device_id': device_id,
                'license_key': license_key,
                'platform': platform,
                'build_date': datetime.now().isoformat(),
                'version': self.package_versions.get(platform, '1.0.0')
            }
            
            config_file = os.path.join(build_dir, 'device_config.json')
            with open(config_file, 'w') as f:
                json.dump(device_config, f, indent=2)
            
            # Build executable
            self._build_executable(build_dir, platform)
            
            # Create installation scripts
            self._create_installation_scripts(build_dir, platform)
            
            # Generate checksums
            checksums = self._generate_checksums(build_dir)
            
            # Package info
            package_info = {
                'package_id': package_id,
                'device_id': device_id,
                'platform': platform,
                'license_key': license_key,
                'build_date': datetime.now().isoformat(),
                'version': self.package_versions.get(platform, '1.0.0'),
                'checksums': checksums,
                'files': self._list_package_files(build_dir)
            }
            
            # Cache package info
            self.build_cache[package_id] = package_info
            
            return package_info
            
        except Exception as e:
            app.logger.error(f"Build failed: {e}")
            return {'error': str(e)}
    
    def _build_executable(self, build_dir: str, platform: str):
        """Build executable for specific platform"""
        os.chdir(build_dir)
        
        # First try PyInstaller, fallback to simple copy if it fails
        try:
            # Platform-specific build commands (simplified)
            build_commands = {
                'windows': [
                    sys.executable, '-m', 'PyInstaller', '--onefile', '--name=SafePlayAI_Windows',
                    '--hidden-import=requests', '--hidden-import=logging',
                    '--distpath=dist', '--workpath=build', '--clean',
                    'ocr_basic_pyinstaller.py'
                ],
                'macos': [
                    sys.executable, '-m', 'PyInstaller', '--onefile', '--name=SafePlayAI_macOS',
                    '--hidden-import=requests', '--hidden-import=logging',
                    '--distpath=dist', '--workpath=build', '--clean',
                    'ocr_basic_pyinstaller.py'
                ],
                'linux': [
                    sys.executable, '-m', 'PyInstaller', '--onefile', '--name=SafePlayAI_Linux',
                    '--hidden-import=requests', '--hidden-import=logging',
                    '--distpath=dist', '--workpath=build', '--clean',
                    'ocr_basic_pyinstaller.py'
                ]
            }
            
            if platform in build_commands:
                result = subprocess.run(build_commands[platform], capture_output=True, text=True)
                if result.returncode != 0:
                    app.logger.warning(f"PyInstaller build failed: {result.stderr}")
                    app.logger.info("Falling back to simple Python script copy...")
                    self._fallback_build(build_dir, platform)
                else:
                    app.logger.info("PyInstaller build successful!")
        except Exception as e:
            app.logger.warning(f"PyInstaller not available: {e}")
            app.logger.info("Falling back to simple Python script copy...")
            self._fallback_build(build_dir, platform)
        
        os.chdir('..')
    
    def _fallback_build(self, build_dir: str, platform: str):
        """Fallback build method - just copy the Python script"""
        dist_dir = os.path.join(build_dir, 'dist')
        os.makedirs(dist_dir, exist_ok=True)
        
        # Copy the Python script directly
        source_file = 'ocr_basic_pyinstaller.py'
        if platform == 'windows':
            target_file = os.path.join(dist_dir, 'SafePlayAI_Windows.py')
        elif platform == 'macos':
            target_file = os.path.join(dist_dir, 'SafePlayAI_macOS.py')
        else:  # linux
            target_file = os.path.join(dist_dir, 'SafePlayAI_Linux.py')
        
        shutil.copy2(source_file, target_file)
        app.logger.info(f"Created fallback script: {target_file}")
        
        # Create a simple batch/shell script to run it
        if platform == 'windows':
            runner_script = f'''@echo off
echo SafePlayAI OCR Monitor
echo =====================
echo.
echo This is a Python script version. Make sure Python is installed.
echo.
python "{os.path.basename(target_file)}"
pause
'''
            runner_path = os.path.join(dist_dir, 'run_SafePlayAI.bat')
            with open(runner_path, 'w') as f:
                f.write(runner_script)
        else:
            runner_script = f'''#!/bin/bash
echo "SafePlayAI OCR Monitor"
echo "====================="
echo ""
echo "This is a Python script version. Make sure Python is installed."
echo ""
python3 "{os.path.basename(target_file)}"
'''
            runner_path = os.path.join(dist_dir, 'run_SafePlayAI.sh')
            with open(runner_path, 'w') as f:
                f.write(runner_script)
            os.chmod(runner_path, 0o755)
        
        app.logger.info(f"Created runner script: {runner_path}")
    
    def _create_installation_scripts(self, build_dir: str, platform: str):
        """Create installation scripts for platform"""
        dist_dir = os.path.join(build_dir, 'dist')
        
        # Ensure dist directory exists
        os.makedirs(dist_dir, exist_ok=True)
        
        if platform == 'windows':
            installer_script = '''@echo off
echo SafePlayAI Installation
echo ============================

REM Check if executable exists
if not exist "SafePlayAI_Windows.exe" (
    echo SafePlayAI executable not found
    pause
    exit /b 1
)

REM Create startup entry
echo Creating startup entry...
powershell -Command "New-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'SafePlayAI' -Value '%~dp0SafePlayAI_Windows.exe' -PropertyType String"

echo SafePlayAI installed successfully!
echo SafePlayAI will start automatically on boot
pause
'''
            installer_path = os.path.join(dist_dir, 'install_windows.bat')
            with open(installer_path, 'w') as f:
                f.write(installer_script)
            app.logger.info(f"Created Windows installer: {installer_path}")
        
        elif platform == 'macos':
            installer_script = '''#!/bin/bash

echo "🛡️ SafePlayAI Installation"
echo "============================"

# Check if app exists
if [ ! -f "SafePlayAI_macOS" ]; then
    echo "❌ SafePlayAI executable not found"
    exit 1
fi

# Make executable
chmod +x SafePlayAI_macOS

# Create startup entry
echo "📝 Creating startup entry..."
osascript -e 'tell application "System Events" to make login item at end with properties {path:"'$(pwd)'/SafePlayAI_macOS", hidden:true}'

echo "✅ SafePlayAI installed successfully!"
echo "🚀 SafePlayAI will start automatically on boot"
'''
            installer_path = os.path.join(dist_dir, 'install_macos.sh')
            with open(installer_path, 'w') as f:
                f.write(installer_script)
            os.chmod(installer_path, 0o755)
        
        elif platform == 'linux':
            installer_script = '''#!/bin/bash

echo "🛡️ SafePlayAI Installation"
echo "============================"

# Check if executable exists
if [ ! -f "SafePlayAI_Linux" ]; then
    echo "❌ SafePlayAI executable not found"
    exit 1
fi

# Make executable
chmod +x SafePlayAI_Linux

# Create systemd service
echo "📝 Creating systemd service..."
sudo tee /etc/systemd/system/safeplayai.service > /dev/null <<EOF
[Unit]
Description=SafePlayAI OCR Monitor
After=network.target

[Service]
Type=simple
User=$USER
ExecStart=$(pwd)/SafePlayAI_Linux
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

# Enable and start service
sudo systemctl enable safeplayai.service
sudo systemctl start safeplayai.service

echo "✅ SafePlayAI installed successfully!"
echo "🚀 SafePlayAI will start automatically on boot"
'''
            installer_path = os.path.join(dist_dir, 'install_linux.sh')
            with open(installer_path, 'w') as f:
                f.write(installer_script)
            os.chmod(installer_path, 0o755)
    
    def _generate_checksums(self, build_dir: str) -> Dict:
        """Generate checksums for package files"""
        checksums = {}
        dist_dir = os.path.join(build_dir, 'dist')
        
        if os.path.exists(dist_dir):
            for file in os.listdir(dist_dir):
                file_path = os.path.join(dist_dir, file)
                if os.path.isfile(file_path):
                    with open(file_path, 'rb') as f:
                        file_hash = hashlib.sha256(f.read()).hexdigest()
                        checksums[file] = file_hash
        
        return checksums
    
    def _list_package_files(self, build_dir: str) -> List[str]:
        """List all files in package"""
        files = []
        dist_dir = os.path.join(build_dir, 'dist')
        
        if os.path.exists(dist_dir):
            for file in os.listdir(dist_dir):
                file_path = os.path.join(dist_dir, file)
                if os.path.isfile(file_path):
                    files.append(file)
        
        return files
    
    def get_package_path(self, package_id: str) -> Optional[str]:
        """Get path to built package"""
        package_dir = os.path.join(BUILD_FOLDER, package_id)
        if os.path.exists(package_dir):
            return package_dir
        return None

# Initialize package manager
package_manager = PackageManager()

class LicenseValidator:
    """Validates licenses with Supabase"""
    
    def __init__(self):
        self.supabase_url = SUPABASE_URL
        self.supabase_key = SUPABASE_ANON_KEY
    
    def validate_license(self, device_id: str, license_key: str, parent_email: str) -> Dict:
        """Validate license with Supabase"""
        try:
            # Call Supabase function to validate license
            response = requests.post(
                f"{self.supabase_url}/rest/v1/rpc/validate_device_license",
                headers={
                    'apikey': self.supabase_key,
                    'Authorization': f'Bearer {self.supabase_key}',
                    'Content-Type': 'application/json'
                },
                json={
                    'p_device_id': device_id,
                    'p_license_key': license_key,
                    'p_parent_email': parent_email
                }
            )
            
            if response.status_code == 200:
                result = response.json()
                return {'valid': result, 'error': None}
            else:
                return {'valid': False, 'error': f'HTTP {response.status_code}'}
                
        except Exception as e:
            return {'valid': False, 'error': str(e)}
    
    def update_device_status(self, device_id: str, license_key: str, platform: str) -> Dict:
        """Update device OCR status in Supabase"""
        try:
            response = requests.post(
                f"{self.supabase_url}/rest/v1/rpc/update_device_ocr_status",
                headers={
                    'apikey': self.supabase_key,
                    'Authorization': f'Bearer {self.supabase_key}',
                    'Content-Type': 'application/json'
                },
                json={
                    'p_device_id': device_id,
                    'p_license_key': license_key,
                    'p_os_type': platform
                }
            )
            
            if response.status_code == 200:
                return {'success': True, 'error': None}
            else:
                return {'success': False, 'error': f'HTTP {response.status_code}'}
                
        except Exception as e:
            return {'success': False, 'error': str(e)}

# Initialize license validator
license_validator = LicenseValidator()

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': '1.0.0'
    })

@app.route('/api/ocr/generate', methods=['POST'])
def generate_ocr_package():
    """Generate OCR package for device"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        # Extract parameters
        device_id = data.get('device_id')
        license_key = data.get('license_key')
        platform = data.get('platform')  # windows, macos, linux
        parent_email = data.get('parent_email')
        
        # Validate required fields
        if not all([device_id, license_key, platform, parent_email]):
            return jsonify({'error': 'Missing required fields'}), 400
        
        # Validate platform
        if platform not in ['windows', 'macos', 'linux']:
            return jsonify({'error': 'Invalid platform'}), 400
        
        # Validate license (temporarily bypassed for testing)
        validation_result = license_validator.validate_license(device_id, license_key, parent_email)
        if not validation_result['valid']:
            # For testing purposes, allow test licenses
            if license_key.startswith('SPAI-TEST') or 'test' in parent_email.lower():
                app.logger.info(f"Allowing test license: {license_key}")
            else:
                return jsonify({
                    'error': 'Invalid license',
                    'details': validation_result['error']
                }), 401
        
        # Generate package
        package_info = package_manager.build_package(device_id, platform, license_key)
        
        if 'error' in package_info:
            return jsonify({'error': package_info['error']}), 500
        
        # Update device status
        status_result = license_validator.update_device_status(device_id, license_key, platform)
        
        return jsonify({
            'success': True,
            'package_id': package_info['package_id'],
            'download_url': f"/api/ocr/download/{package_info['package_id']}",
            'checksums': package_info['checksums'],
            'files': package_info['files'],
            'status_update': status_result
        })
        
    except Exception as e:
        app.logger.error(f"Package generation failed: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/download/<package_id>', methods=['GET'])
def download_ocr_package(package_id):
    """Download OCR package"""
    try:
        # Get package path
        package_path = package_manager.get_package_path(package_id)
        
        if not package_path or not os.path.exists(package_path):
            return jsonify({'error': 'Package not found'}), 404
        
        # Create zip file from dist directory
        import zipfile
        dist_path = os.path.join(package_path, 'dist')
        zip_path = f"{package_path}.zip"
        
        app.logger.info(f"Package path: {package_path}")
        app.logger.info(f"Dist path: {dist_path}")
        app.logger.info(f"Zip path: {zip_path}")
        
        if not os.path.exists(dist_path):
            app.logger.error(f"Dist directory not found: {dist_path}")
            return jsonify({'error': 'Dist directory not found'}), 404
        
        # Create zip file on-demand
        try:
            with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
                for file in os.listdir(dist_path):
                    file_path = os.path.join(dist_path, file)
                    if os.path.isfile(file_path):
                        zipf.write(file_path, file)
                        app.logger.info(f"Added to zip: {file}")
        except Exception as e:
            app.logger.error(f"Zip creation failed: {e}")
            return jsonify({'error': f'Zip creation failed: {e}'}), 500
        
        # Verify zip file was created
        if not os.path.exists(zip_path):
            app.logger.error(f"Zip file not created: {zip_path}")
            return jsonify({'error': 'Failed to create zip file'}), 500
        
        # Return zip file
        return send_file(
            zip_path,
            as_attachment=True,
            download_name=f"SafePlayAI_{package_id}.zip",
            mimetype='application/zip'
        )
        
    except Exception as e:
        app.logger.error(f"Download failed: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/status/<device_id>', methods=['GET'])
def get_ocr_status(device_id):
    """Get OCR status for device"""
    try:
        # Call Supabase function to get OCR status
        response = requests.post(
            f"{SUPABASE_URL}/rest/v1/rpc/get_device_ocr_status",
            headers={
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                'Content-Type': 'application/json'
            },
            json={'p_device_id': device_id}
        )
        
        if response.status_code == 200:
            return jsonify(response.json())
        else:
            return jsonify({'error': f'HTTP {response.status_code}'}), response.status_code
            
    except Exception as e:
        app.logger.error(f"Status check failed: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/heartbeat', methods=['POST'])
def update_ocr_heartbeat():
    """Update OCR heartbeat"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        device_id = data.get('device_id')
        license_key = data.get('license_key')
        timestamp = data.get('timestamp', datetime.now().isoformat())
        
        if not all([device_id, license_key]):
            return jsonify({'error': 'Missing required fields'}), 400
        
        # Call Supabase function to update heartbeat
        response = requests.post(
            f"{SUPABASE_URL}/rest/v1/rpc/update_ocr_heartbeat",
            headers={
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                'Content-Type': 'application/json'
            },
            json={
                'p_device_id': device_id,
                'p_license_key': license_key,
                'p_timestamp': timestamp
            }
        )
        
        if response.status_code == 200:
            return jsonify({'success': True})
        else:
            return jsonify({'error': f'HTTP {response.status_code}'}), response.status_code
            
    except Exception as e:
        app.logger.error(f"Heartbeat update failed: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/report', methods=['POST'])
def report_incident():
    """Report toxic content incident"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        # Extract incident data
        device_id = data.get('device_id')
        license_key = data.get('license_key')
        incident_data = data.get('incident_data', {})
        
        if not all([device_id, license_key]):
            return jsonify({'error': 'Missing required fields'}), 400
        
        # Validate license first
        validation_result = license_validator.validate_license(
            device_id, license_key, data.get('parent_email', '')
        )
        
        if not validation_result['valid']:
            return jsonify({'error': 'Invalid license'}), 401
        
        # Store incident in database (implement as needed)
        # For now, just log it
        app.logger.info(f"Incident reported: {incident_data}")
        
        return jsonify({'success': True, 'incident_id': str(uuid.uuid4())})
        
    except Exception as e:
        app.logger.error(f"Incident report failed: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/validate', methods=['POST'])
def validate_license_endpoint():
    """Validate license endpoint"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        device_id = data.get('device_id')
        license_key = data.get('license_key')
        parent_email = data.get('parent_email')
        
        if not all([device_id, license_key, parent_email]):
            return jsonify({'error': 'Missing required fields'}), 400
        
        # Validate license
        result = license_validator.validate_license(device_id, license_key, parent_email)
        
        return jsonify(result)
        
    except Exception as e:
        app.logger.error(f"License validation failed: {e}")
        return jsonify({'error': str(e)}), 500

@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': 'Not found'}), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({'error': 'Internal server error'}), 500

if __name__ == '__main__':
    # Development server
    app.run(
        host='0.0.0.0',
        port=5000,
        debug=True
    )
=======
# In-memory storage for reports (replace with DB later)
reports = []

# Import the AI toxicity detector
from ai_toxicity_detector import AIToxicityDetector
ai_detector = AIToxicityDetector()

@app.route('/report', methods=['POST'])
def receive_report():
    data = request.get_json()
    if not data:
        return jsonify({'success': False, 'error': 'No JSON received'}), 400
    reports.append(data)
    return jsonify({'success': True}), 200

@app.route('/reports', methods=['GET'])
def get_reports():
    return jsonify({'reports': reports}), 200

@app.route('/analyze', methods=['POST'])
def analyze_text():
    data = request.get_json()
    if not data or 'text' not in data:
        return jsonify({'success': False, 'error': 'No text provided'}), 400
    text = data['text']
    result = ai_detector.detect_toxicity_ai(text)
    return jsonify({'success': True, 'result': result}), 200

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
>>>>>>> 7328946cf5ec29eff218024ce12794c559590248
