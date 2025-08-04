#!/usr/bin/env python3
"""
Simple Download System for SafePlayAI OCR - GENERIC VERSION
Provides generic download links with unique license keys for device tracking
"""

import os
import json
import hashlib
import uuid
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS

app = Flask(__name__)

# Simple CORS setup that should work
CORS(app, resources={r"/*": {"origins": "*"}})

# In-memory storage for licenses
licenses = {}
reports = []

class GenericDownloadSystem:
    def __init__(self):
        self.downloads_dir = "downloads"
        self.licenses_dir = "licenses"
        self.ensure_directories()
        
    def ensure_directories(self):
        """Create necessary directories"""
        os.makedirs(self.downloads_dir, exist_ok=True)
        os.makedirs(self.licenses_dir, exist_ok=True)
    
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

# Initialize the system
download_system = GenericDownloadSystem()

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': '4.0.0',
        'system': 'generic_download_system'
    })

@app.route('/api/ocr/generate-license', methods=['OPTIONS'])
def generate_license_options():
    """Handle preflight request for license generation"""
    response = jsonify({'message': 'OK'})
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
    response.headers.add('Access-Control-Allow-Methods', 'POST')
    return response

@app.route('/api/ocr/generate-license', methods=['POST'])
def generate_license():
    """Generate a unique license key for device tracking"""
    try:
        data = request.get_json()
        device_id = data.get('device_id')
        parent_email = data.get('parent_email')
        platform = data.get('platform', 'generic')
        
        if not device_id or not parent_email:
            return jsonify({'error': 'Missing device_id or parent_email'}), 400
        
        # Generate unique license key for this device
        license_key = download_system.generate_license_key(device_id, parent_email)
        
        return jsonify({
            'success': True,
            'license_key': license_key,
            'device_id': device_id,
            'parent_email': parent_email,
            'expires_at': licenses[license_key]['expires_at'],
            'max_downloads': licenses[license_key]['max_downloads'],
            'instructions': f'Use license key {license_key} when prompted by the OCR software. This license is unique to device {device_id}.'
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/validate-license', methods=['OPTIONS'])
def validate_license_options():
    """Handle preflight request for license validation"""
    response = jsonify({'message': 'OK'})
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
        device_id = data.get('device_id')
        
        if not license_key or not device_id:
            return jsonify({'error': 'Missing license_key or device_id'}), 400
        
        result = download_system.validate_license(license_key, device_id)
        
        if result['valid']:
            download_system.mark_license_used(license_key)
            return jsonify({
                'valid': True,
                'message': 'License validated successfully',
                'device_id': device_id,
                'license_key': license_key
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
        
        # Use the original OCR script
        filename = 'ocr_basic.py'
        file_path = filename
        
        if not os.path.exists(file_path):
            return jsonify({'error': f'OCR script not found: {filename}'}), 404
        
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
    print("🚀 Starting GENERIC Download System...")
    print("📁 Downloads directory:", download_system.downloads_dir)
    print("🔑 Licenses directory:", download_system.licenses_dir)
    print("🌐 Server will run on http://localhost:5000")
    print("📊 OCR reports will be received at /api/ocr/report")
    print("✅ CORS is properly configured for all origins")
    print("🔐 Device tracking enabled with unique licenses")
    
    app.run(host='0.0.0.0', port=5000, debug=True) 