#!/usr/bin/env python3
"""
Simple Download System for SafePlayAI OCR
Provides generic executables with single-use license keys
"""

import os
import json
import hashlib
import uuid
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, send_file, make_response
from flask_cors import CORS

app = Flask(__name__)
CORS(app, origins=['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175', 'http://localhost:5176', 'http://localhost:5177'], methods=['GET', 'POST', 'OPTIONS'], allow_headers=['Content-Type'])

# In-memory storage for licenses (in production, use database)
licenses = {}
reports = []  # Store OCR reports

class SimpleDownloadSystem:
    def __init__(self):
        self.downloads_dir = "downloads"
        self.licenses_dir = "licenses"
        self.ensure_directories()
        
    def ensure_directories(self):
        """Create necessary directories"""
        os.makedirs(self.downloads_dir, exist_ok=True)
        os.makedirs(self.licenses_dir, exist_ok=True)
    
    def generate_license_key(self, device_id: str, parent_email: str) -> str:
        """Generate a unique single-use license key"""
        timestamp = datetime.now().isoformat()
        unique_id = str(uuid.uuid4())
        
        # Create license data
        license_data = {
            'license_key': f"SPAI-{unique_id[:8].upper()}",
            'device_id': device_id,
            'parent_email': parent_email,
            'created_at': timestamp,
            'expires_at': (datetime.now() + timedelta(hours=24)).isoformat(),
            'used': False,
            'platform': 'windows'  # Will be set based on request
        }
        
        # Store license
        license_key = license_data['license_key']
        licenses[license_key] = license_data
        
        # Save to file for persistence
        license_file = os.path.join(self.licenses_dir, f"{license_key}.json")
        with open(license_file, 'w') as f:
            json.dump(license_data, f, indent=2)
        
        return license_key
    
    def validate_license(self, license_key: str, device_id: str) -> dict:
        """Validate a license key"""
        if license_key not in licenses:
            return {'valid': False, 'error': 'Invalid license key'}
        
        license_data = licenses[license_key]
        
        # Check if already used
        if license_data['used']:
            return {'valid': False, 'error': 'License key already used'}
        
        # Check if expired
        expires_at = datetime.fromisoformat(license_data['expires_at'])
        if datetime.now() > expires_at:
            return {'valid': False, 'error': 'License key expired'}
        
        # Check device ID
        if license_data['device_id'] != device_id:
            return {'valid': False, 'error': 'License key not valid for this device'}
        
        return {'valid': True, 'license_data': license_data}
    
    def mark_license_used(self, license_key: str):
        """Mark a license as used"""
        if license_key in licenses:
            licenses[license_key]['used'] = True
            
            # Update file
            license_file = os.path.join(self.licenses_dir, f"{license_key}.json")
            with open(license_file, 'w') as f:
                json.dump(licenses[license_key], f, indent=2)
    
    def get_download_url(self, platform: str) -> str:
        """Get the download URL for a platform"""
        # In production, these would be pre-built executables
        download_urls = {
            'windows': '/downloads/SafePlayAI_Windows.exe',
            'macos': '/downloads/SafePlayAI_macOS',
            'linux': '/downloads/SafePlayAI_Linux'
        }
        return download_urls.get(platform, download_urls['windows'])

# Initialize the system
download_system = SimpleDownloadSystem()

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': '2.0.0',
        'system': 'simple_download'
    })

@app.route('/api/ocr/generate-license', methods=['POST', 'OPTIONS'])
def generate_license():
    """Generate a new license key for download"""
    if request.method == 'OPTIONS':
        # Handle preflight request
        response = make_response()
        response.headers.add('Access-Control-Allow-Origin', '*')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
        response.headers.add('Access-Control-Allow-Methods', 'POST')
        return response
    
    try:
        data = request.get_json()
        device_id = data.get('device_id')
        parent_email = data.get('parent_email')
        platform = data.get('platform', 'windows')
        
        if not device_id or not parent_email:
            return jsonify({'error': 'Missing device_id or parent_email'}), 400
        
        # Generate license key
        license_key = download_system.generate_license_key(device_id, parent_email)
        
        # Get download URL
        download_url = download_system.get_download_url(platform)
        
        return jsonify({
            'success': True,
            'license_key': license_key,
            'download_url': download_url,
            'expires_at': licenses[license_key]['expires_at'],
            'instructions': f'Use license key {license_key} when prompted by the OCR software'
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/validate-license', methods=['POST', 'OPTIONS'])
def validate_license():
    """Validate a license key"""
    if request.method == 'OPTIONS':
        # Handle preflight request
        response = make_response()
        response.headers.add('Access-Control-Allow-Origin', '*')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
        response.headers.add('Access-Control-Allow-Methods', 'POST')
        return response
    
    try:
        data = request.get_json()
        license_key = data.get('license_key')
        device_id = data.get('device_id')
        
        if not license_key or not device_id:
            return jsonify({'error': 'Missing license_key or device_id'}), 400
        
        result = download_system.validate_license(license_key, device_id)
        
        if result['valid']:
            # Mark as used
            download_system.mark_license_used(license_key)
            
            return jsonify({
                'valid': True,
                'message': 'License validated successfully',
                'device_id': device_id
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
    """Receive reports from OCR software"""
    try:
        data = request.get_json()
        
        # Add timestamp if not present
        if 'timestamp' not in data:
            data['timestamp'] = datetime.now().isoformat()
        
        # Store the report
        reports.append(data)
        
        print(f"📊 Received OCR report: {data.get('type', 'unknown')} - {data.get('text', '')[:50]}...")
        
        return jsonify({
            'success': True,
            'message': 'Report received successfully',
            'report_id': len(reports)
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/reports', methods=['GET'])
def get_reports():
    """Get all OCR reports"""
    try:
        return jsonify({
            'reports': reports,
            'count': len(reports)
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/downloads/<filename>')
def download_file(filename):
    """Serve download files"""
    try:
        file_path = os.path.join(download_system.downloads_dir, filename)
        
        if not os.path.exists(file_path):
            return jsonify({'error': 'File not found'}), 404
        
        return send_file(
            file_path,
            as_attachment=True,
            download_name=filename,
            mimetype='application/octet-stream'
        )
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/download/<platform>', methods=['GET'])
def download_ocr(platform):
    """Download OCR software for a platform"""
    try:
        # Get license key from query params
        license_key = request.args.get('license')
        
        if not license_key:
            return jsonify({'error': 'License key required'}), 400
        
        # Validate license
        device_id = request.args.get('device_id', 'unknown')
        result = download_system.validate_license(license_key, device_id)
        
        if not result['valid']:
            return jsonify({'error': result['error']}), 401
        
        # Get file path - use the user's original OCR script
        filename_map = {
            'windows': 'ocr_basic.py',
            'macos': 'ocr_basic.py',
            'linux': 'ocr_basic.py'
        }
        
        filename = filename_map.get(platform, 'ocr_basic.py')
        file_path = filename  # Use the original OCR script directly
        
        if not os.path.exists(file_path):
            return jsonify({'error': f'OCR script not found: {filename}'}), 404
        
        # Mark license as used
        download_system.mark_license_used(license_key)
        
        return send_file(
            file_path,
            as_attachment=True,
            download_name=filename,
            mimetype='text/plain'
        )
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/licenses/<license_key>', methods=['GET'])
def get_license_info(license_key):
    """Get information about a license"""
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
            'platform': license_data['platform']
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    print("🚀 Starting Simple Download System...")
    print("📁 Downloads directory:", download_system.downloads_dir)
    print("🔑 Licenses directory:", download_system.licenses_dir)
    print("🌐 Server will run on http://localhost:5000")
    print("📊 OCR reports will be received at /api/ocr/report")
    
    app.run(host='0.0.0.0', port=5000, debug=True) 