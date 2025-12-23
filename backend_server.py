#!/usr/bin/env python3
"""
SafePlayAI Backend Server
Handles authentication, parent/device/alert management, OCR package generation, and file downloads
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
import bcrypt
import jwt
from functools import wraps

from flask import Flask, request, jsonify, send_file, abort
from flask_cors import CORS
import requests
from werkzeug.utils import secure_filename

# Import the AI toxicity detector
from ai_toxicity_detector import AIToxicityDetector
ai_detector = AIToxicityDetector()

app = Flask(__name__)
CORS(app)

# Configuration
UPLOAD_FOLDER = 'uploads'
BUILD_FOLDER = 'builds'
DIST_FOLDER = 'dist'
ALLOWED_EXTENSIONS = {'txt', 'pdf', 'png', 'jpg', 'jpeg', 'gif'}
JWT_SECRET = os.getenv('JWT_SECRET', 'your-secret-key-change-in-production')
JWT_ALGORITHM = 'HS256'

# Ensure directories exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(BUILD_FOLDER, exist_ok=True)
os.makedirs(DIST_FOLDER, exist_ok=True)

# In-memory storage (replace with database later)
parents_db = {}  # email -> parent data
devices_db = {}  # device_id -> device data
alerts_db = {}  # alert_id -> alert data
reports = []  # incident reports
sessions = {}  # session_token -> user_email

# Helper functions
def generate_token(email: str) -> str:
    """Generate JWT token for user"""
    payload = {
        'email': email,
        'exp': datetime.utcnow() + timedelta(days=30),
        'iat': datetime.utcnow()
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def verify_token(token: str) -> Optional[str]:
    """Verify JWT token and return email"""
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload.get('email')
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None

def require_auth(f):
    """Decorator to require authentication"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        token = request.headers.get('Authorization')
        if not token:
            return jsonify({'error': 'No authorization token'}), 401
        
        # Remove 'Bearer ' prefix if present
        if token.startswith('Bearer '):
            token = token[7:]
        
        email = verify_token(token)
        if not email:
            return jsonify({'error': 'Invalid or expired token'}), 401
        
        request.current_user = email
        return f(*args, **kwargs)
    return decorated_function

# Package Manager for OCR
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

package_manager = PackageManager()

# ==================== AUTHENTICATION ENDPOINTS ====================

@app.route('/api/auth/register', methods=['POST'])
def register():
    """Register a new parent account"""
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        email = data.get('email')
        password = data.get('password')
        parent_data = data.get('parent_data', {})
        
        if not email or not password:
            return jsonify({'error': 'Email and password required'}), 400
        
        if email in parents_db:
            return jsonify({'error': 'Email already registered'}), 400
        
        # Hash password
        password_hash = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
        
        # Create parent record
        parent_id = str(uuid.uuid4())[:9].upper()
        parent_record = {
            'id': parent_id,
            'email': email,
            'password_hash': password_hash,
            'created_at': datetime.now().isoformat(),
            'updated_at': datetime.now().isoformat(),
            **parent_data
        }
        
        parents_db[email] = parent_record
        
        # Generate token
        token = generate_token(email)
        sessions[token] = email
        
        return jsonify({
            'success': True,
            'token': token,
            'user': {
                'email': email,
                'id': parent_id
            }
        }), 201
        
    except Exception as e:
        app.logger.error(f"Registration failed: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/login', methods=['POST'])
def login():
    """Login with email and password"""
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        email = data.get('email')
        password = data.get('password')
        
        if not email or not password:
            return jsonify({'error': 'Email and password required'}), 400
        
        # Check if user exists
        if email not in parents_db:
            return jsonify({'error': 'Invalid email or password'}), 401
        
        parent = parents_db[email]
        
        # Verify password
        if not bcrypt.checkpw(password.encode('utf-8'), parent['password_hash'].encode('utf-8')):
            return jsonify({'error': 'Invalid email or password'}), 401
        
        # Generate token
        token = generate_token(email)
        sessions[token] = email
        
        return jsonify({
            'success': True,
            'token': token,
            'user': {
                'email': email,
                'id': parent['id']
            }
        }), 200
        
    except Exception as e:
        app.logger.error(f"Login failed: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/logout', methods=['POST'])
@require_auth
def logout():
    """Logout and invalidate token"""
    token = request.headers.get('Authorization', '').replace('Bearer ', '')
    if token in sessions:
        del sessions[token]
    return jsonify({'success': True}), 200

@app.route('/api/auth/session', methods=['GET'])
@require_auth
def get_session():
    """Get current session info"""
    email = request.current_user
    if email not in parents_db:
        return jsonify({'error': 'User not found'}), 404
    
    parent = parents_db[email]
    return jsonify({
        'success': True,
        'user': {
            'email': email,
            'id': parent['id']
        }
    }), 200

# ==================== PARENT ENDPOINTS ====================

@app.route('/api/parents/me', methods=['GET'])
@require_auth
def get_parent():
    """Get current parent's data"""
    email = request.current_user
    if email not in parents_db:
        return jsonify({'error': 'Parent not found'}), 404
    
    parent = parents_db[email].copy()
    # Remove sensitive data
    parent.pop('password_hash', None)
    
    # Get devices count
    parent_devices = [d for d in devices_db.values() if d.get('parent_email') == email]
    parent['devices_count'] = len(parent_devices)
    
    return jsonify({'success': True, 'data': parent}), 200

@app.route('/api/parents/create', methods=['POST'])
@require_auth
def create_parent():
    """Create/update parent data"""
    email = request.current_user
    data = request.get_json()
    
    if email not in parents_db:
        return jsonify({'error': 'Parent not found'}), 404
    
    # Update parent data
    parents_db[email].update(data)
    parents_db[email]['updated_at'] = datetime.now().isoformat()
    
    parent = parents_db[email].copy()
    parent.pop('password_hash', None)
    
    return jsonify({'success': True, 'data': parent}), 200

# ==================== DEVICE ENDPOINTS ====================

@app.route('/api/devices', methods=['GET'])
@require_auth
def get_devices():
    """Get all devices for current parent"""
    email = request.current_user
    parent_devices = [d for d in devices_db.values() if d.get('parent_email') == email]
    return jsonify({'success': True, 'data': parent_devices}), 200

@app.route('/api/devices/create', methods=['POST'])
@require_auth
def create_device():
    """Create a new device"""
    email = request.current_user
    data = request.get_json()
    
    device_id = str(uuid.uuid4())
    device = {
        'id': device_id,
        'parent_email': email,
        'created_at': datetime.now().isoformat(),
        'updated_at': datetime.now().isoformat(),
        **data
    }
    
    devices_db[device_id] = device
    return jsonify({'success': True, 'data': device}), 201

@app.route('/api/devices/<device_id>', methods=['GET'])
@require_auth
def get_device(device_id):
    """Get a specific device"""
    email = request.current_user
    if device_id not in devices_db:
        return jsonify({'error': 'Device not found'}), 404
    
    device = devices_db[device_id]
    if device.get('parent_email') != email:
        return jsonify({'error': 'Unauthorized'}), 403
    
    return jsonify({'success': True, 'data': device}), 200

@app.route('/api/devices/<device_id>', methods=['PATCH'])
@require_auth
def update_device(device_id):
    """Update a device"""
    email = request.current_user
    if device_id not in devices_db:
        return jsonify({'error': 'Device not found'}), 404
    
    device = devices_db[device_id]
    if device.get('parent_email') != email:
        return jsonify({'error': 'Unauthorized'}), 403
    
    data = request.get_json()
    device.update(data)
    device['updated_at'] = datetime.now().isoformat()
    
    return jsonify({'success': True, 'data': device}), 200

# ==================== ALERT ENDPOINTS ====================

@app.route('/api/alerts', methods=['GET'])
@require_auth
def get_alerts():
    """Get all alerts for current parent"""
    email = request.current_user
    parent_devices = [d['id'] for d in devices_db.values() if d.get('parent_email') == email]
    parent_alerts = [a for a in alerts_db.values() if a.get('device_id') in parent_devices]
    
    # Sort by timestamp descending
    parent_alerts.sort(key=lambda x: x.get('timestamp', ''), reverse=True)
    
    return jsonify({
        'success': True,
        'data': parent_alerts,
        'count': len(parent_alerts)
    }), 200

@app.route('/api/alerts/create', methods=['POST'])
@require_auth
def create_alert():
    """Create a new alert"""
    email = request.current_user
    data = request.get_json()
    
    alert_id = str(uuid.uuid4())
    alert = {
        'id': alert_id,
        'parent_email': email,
        'timestamp': datetime.now().isoformat(),
        'created_at': datetime.now().isoformat(),
        'status': 'unread',
        **data
    }
    
    alerts_db[alert_id] = alert
    return jsonify({'success': True, 'data': alert}), 201

@app.route('/api/alerts/<alert_id>', methods=['PATCH'])
@require_auth
def update_alert(alert_id):
    """Update an alert"""
    email = request.current_user
    if alert_id not in alerts_db:
        return jsonify({'error': 'Alert not found'}), 404
    
    alert = alerts_db[alert_id]
    if alert.get('parent_email') != email:
        return jsonify({'error': 'Unauthorized'}), 403
    
    data = request.get_json()
    alert.update(data)
    alert['updated_at'] = datetime.now().isoformat()
    
    return jsonify({'success': True, 'data': alert}), 200

# ==================== OCR ENDPOINTS ====================

@app.route('/api/ocr/generate', methods=['POST'])
@require_auth
def generate_ocr_package():
    """Generate OCR package for device"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        device_id = data.get('device_id')
        license_key = data.get('license_key')
        platform = data.get('platform')
        
        if not all([device_id, license_key, platform]):
            return jsonify({'error': 'Missing required fields'}), 400
        
        if platform not in ['windows', 'macos', 'linux']:
            return jsonify({'error': 'Invalid platform'}), 400
        
        # Generate package
        package_info = package_manager.build_package(device_id, platform, license_key)
        
        if 'error' in package_info:
            return jsonify({'error': package_info['error']}), 500
        
        return jsonify({
            'success': True,
            'package_id': package_info['package_id'],
            'download_url': f"/api/ocr/download/{package_info['package_id']}",
            'checksums': package_info.get('checksums', {}),
            'files': package_info.get('files', [])
        }), 200
        
    except Exception as e:
        app.logger.error(f"Package generation failed: {e}")
        return jsonify({'error': str(e)}), 500

# ==================== REPORT ENDPOINTS ====================

@app.route('/report', methods=['POST'])
def receive_report():
    """Receive incident report"""
    data = request.get_json()
    if not data:
        return jsonify({'success': False, 'error': 'No JSON received'}), 400
    reports.append(data)
    return jsonify({'success': True}), 200

@app.route('/api/ocr/report', methods=['POST'])
def receive_ocr_report():
    """Receive OCR incident report and create alert"""
    try:
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'error': 'No JSON received'}), 400
        
        # Extract data
        device_id = data.get('device_id')
        license_key = data.get('license_key')
        text = data.get('text') or data.get('message')
        window_title = data.get('window_title') or data.get('game_title')
        
        # Create alert
        alert_id = str(uuid.uuid4())
        alert = {
            'id': alert_id,
            'device_id': device_id,
            'timestamp': datetime.now().isoformat(),
            'created_at': datetime.now().isoformat(),
            'text': text,
            'raw_text': text,
            'window_title': window_title,
            'game_title': window_title,
            'threat_type': data.get('type', 'gaming_toxicity'),
            'severity': data.get('severity', 'moderate'),
            'status': 'unread',
            'description': text,
            'source': data.get('source', 'game_app'),
            'confidence': data.get('confidence', 0.8),
            'method': data.get('method', 'ocr')
        }
        
        alerts_db[alert_id] = alert
        reports.append(data)
        
        return jsonify({'success': True, 'message': 'Incident reported', 'alert_id': alert_id}), 200
    except Exception as e:
        app.logger.error(f"Error receiving OCR report: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/reports', methods=['GET'])
@require_auth
def get_reports():
    """Get all reports"""
    return jsonify({'success': True, 'reports': reports}), 200

@app.route('/analyze', methods=['POST'])
def analyze_text():
    """Analyze text for toxicity"""
    data = request.get_json()
    if not data or 'text' not in data:
        return jsonify({'success': False, 'error': 'No text provided'}), 400
    text = data['text']
    result = ai_detector.detect_toxicity_ai(text)
    return jsonify({'success': True, 'result': result}), 200

# ==================== HEALTH CHECK ====================

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': '1.0.0'
    }), 200

@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': 'Not found'}), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({'error': 'Internal server error'}), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
