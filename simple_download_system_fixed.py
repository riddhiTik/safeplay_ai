#!/usr/bin/env python3
"""
Enhanced Download System for SafePlayAI OCR
Creates actual OCR installer packages with executables and installation files
"""

import os
import json
import uuid
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from supabase import create_client, Client
import requests

# Initialize Supabase client
supabase_url = os.getenv('SUPABASE_URL', 'https://your-project.supabase.co')
supabase_key = os.getenv('SUPABASE_ANON_KEY', 'your-anon-key')
supabase: Client = create_client(supabase_url, supabase_key)

class EnhancedDownloadSystem:
    def __init__(self):
        self.downloads_dir = "downloads"
        self.builds_dir = "builds"
        self.licenses_dir = "licenses"
        self.ensure_directories()
        
    def ensure_directories(self):
        """Ensure all necessary directories exist"""
        for directory in [self.downloads_dir, self.builds_dir, self.licenses_dir]:
            os.makedirs(directory, exist_ok=True)
    
    def generate_license_key(self, device_id: str, parent_email: str) -> str:
        """Generate a real license key using Supabase"""
        try:
            print(f"🔑 Generating REAL license for device '{device_id}' and parent '{parent_email}'")
            
            # Use the new Supabase function that creates real data
            result = supabase.rpc('generate_device_license', {
                'p_parent_email': parent_email,
                'p_device_name': device_id,
                'p_platform': 'windows'
            }).execute()
            
            if result.data and result.data.get('success'):
                license_data = result.data
                license_key = license_data['license_key']
                parent_id = license_data['parent_id']
                device_id_db = license_data['device_id']
                license_id = license_data['license_id']
                
                print(f"✅ Generated REAL license: {license_key}")
                print(f"📊 Parent ID: {parent_id}")
                print(f"📱 Device ID: {device_id_db}")
                print(f"🔑 License ID: {license_id}")
                print(f"📅 Expires: {license_data['expires_at']}")
                
                return license_key
            else:
                error_msg = result.data.get('error', 'Unknown error') if result.data else 'No response from Supabase'
                print(f"❌ Failed to generate license: {error_msg}")
                raise Exception(f"License generation failed: {error_msg}")
                
        except Exception as e:
            print(f"❌ Error generating license: {e}")
            raise e
    
    def validate_license(self, license_key: str, device_id: str) -> dict:
        """Validate a real license key using direct Supabase queries"""
        try:
            print(f"🔍 Validating REAL license: {license_key} for device: {device_id}")
            
            # First, find the license in the database
            license_result = supabase.table('licenses').select('*').eq('license_key', license_key).execute()
            
            if not license_result.data:
                print(f"❌ License not found: {license_key}")
                return {
                    'valid': False,
                    'error': 'License not found',
                    'error_code': 'LICENSE_NOT_FOUND'
                }
            
            license_data = license_result.data[0]
            print(f"📄 Found license: {license_data}")
            
            # Check if license is active
            if license_data.get('status') != 'active':
                print(f"❌ License is not active: {license_data.get('status')}")
                return {
                    'valid': False,
                    'error': 'License is not active',
                    'error_code': 'LICENSE_INACTIVE'
                }
            
            # Check if license has expired
            if license_data.get('expires_at'):
                from datetime import datetime
                expires_at = datetime.fromisoformat(license_data['expires_at'].replace('Z', '+00:00'))
                if expires_at < datetime.now(expires_at.tzinfo):
                    print(f"❌ License has expired: {license_data['expires_at']}")
                    return {
                        'valid': False,
                        'error': 'License has expired',
                        'error_code': 'LICENSE_EXPIRED'
                    }
            
            # Get device info
            device_result = supabase.table('devices').select('*').eq('id', license_data['device_id']).execute()
            if not device_result.data:
                print(f"❌ Device not found for license")
                return {
                    'valid': False,
                    'error': 'Device not found',
                    'error_code': 'DEVICE_NOT_FOUND'
                }
            
            device_data = device_result.data[0]
            
            # Check if the device ID being sent matches the device ID in the license
            # The device_id parameter should match the device_id stored in the license
            if device_id != license_data['device_id']:
                print(f"❌ Device ID mismatch: sent '{device_id}', license is for '{license_data['device_id']}'")
                return {
                    'valid': False,
                    'error': f'Device ID mismatch. License is for device "{license_data["device_id"]}", but you sent "{device_id}"',
                    'error_code': 'DEVICE_ID_MISMATCH'
                }
            
            # Get parent info
            parent_result = supabase.table('parents').select('*').eq('id', license_data['parent_id']).execute()
            if not parent_result.data:
                print(f"❌ Parent not found for license")
                return {
                    'valid': False,
                    'error': 'Parent not found',
                    'error_code': 'PARENT_NOT_FOUND'
                }
            
            parent_data = parent_result.data[0]
            
            # Record validation attempt
            validation_data = {
                'license_id': license_data['id'],
                'device_id': license_data['device_id'],
                'validation_success': True,
                'device_name': device_id,
                'error_message': None
            }
            
            validation_result = supabase.table('license_validations').insert(validation_data).execute()
            
            # Update last validation timestamp
            supabase.table('licenses').update({'last_validation': 'now()'}).eq('id', license_data['id']).execute()
            
            # Return success response
            success_response = {
                'valid': True,
                'message': f'License validated successfully for device "{device_id}"',
                'license_data': {
                    'license_key': license_data['license_key'],
                    'device_id': device_data['name'],
                    'parent_email': parent_data['email'],
                    'subscription_tier': parent_data.get('subscription_tier', 'basic'),
                    'subscription_expires': parent_data.get('subscription_expires_at'),
                    'license_expires': license_data.get('expires_at'),
                    'platform': license_data.get('platform', 'windows')
                },
                'validation_id': validation_result.data[0]['id'] if validation_result.data else None
            }
            
            print(f"✅ License validation SUCCESS: {license_key}")
            print(f"📊 Device: {device_data['name']}")
            print(f"📅 Expires: {license_data.get('expires_at')}")
            
            return success_response
                
        except Exception as e:
            print(f"❌ Error validating license: {e}")
            return {
                'valid': False,
                'error': f'Error validating license: {str(e)}',
                'error_code': 'VALIDATION_ERROR'
            }
    
    def create_ocr_installer_package(self, license_key: str, device_id: str, platform: str) -> str:
        """Create a copy of the existing executable with AI models"""
        try:
            # Use the existing executable from output directory (which should have AI models)
            source_exe = "output/ocr_basic.exe"
            source_path = os.path.join(os.getcwd(), source_exe)
            
            if os.path.exists(source_path):
                # Create a copy with the new license key
                exe_name = f"SafePlayAI_OCR_{license_key[:8]}.exe"
                exe_path = os.path.join(self.downloads_dir, exe_name)
                
                # Copy the working executable
                import shutil
                shutil.copy2(source_path, exe_path)
                
                print(f"✅ Created executable: {exe_path}")
                print(f"📁 File size: {os.path.getsize(exe_path)} bytes")
                return exe_path
            else:
                print(f"❌ Source executable not found: {source_path}")
                print("💡 To fix AI model issues, rebuild the executable with:")
                print("   python -m PyInstaller --onefile --console --hidden-import transformers --hidden-import torch --hidden-import transformers.models --hidden-import transformers.models.auto --hidden-import transformers.models.bert --hidden-import transformers.models.distilbert --hidden-import transformers.models.roberta --hidden-import transformers.pipelines --hidden-import transformers.tokenization_utils --hidden-import transformers.modeling_utils --hidden-import transformers.models.smollm3 --name ocr_basic ocr_basic.py")
                # Fallback to batch file approach
                return self._create_fallback_batch(license_key, device_id)
                
        except Exception as e:
            print(f"Error creating executable: {e}")
            import traceback
            print(f"Full traceback: {traceback.format_exc()}")
            # Fallback to batch file approach
            return self._create_fallback_batch(license_key, device_id)
    
    def _create_fallback_batch(self, license_key: str, device_id: str) -> str:
        """Create a fallback batch file if executable copy fails"""
        try:
            # Copy ocr_basic.py to downloads directory so it can be found
            import shutil
            ocr_script_path = os.path.join(self.downloads_dir, "ocr_basic.py")
            shutil.copy2("ocr_basic.py", ocr_script_path)
            print(f"✅ Copied ocr_basic.py to downloads directory")
            
            # Create a simple batch file that runs the Python script
            exe_name = f"SafePlayAI_OCR_{license_key[:8]}.bat"
            exe_path = os.path.join(self.downloads_dir, exe_name)
            
            # Create the batch file content
            batch_content = f'''@echo off
REM SafePlayAI OCR Monitor Launcher
REM This launcher runs the Python script directly

echo ============================================================
echo SafePlayAI OCR Monitor
echo ============================================================
echo.
echo License Key: {license_key}
echo Device ID: {device_id}
echo ============================================================
echo.

REM Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed
    echo Please install Python 3.8+ from https://python.org
    echo.
    echo After installing Python, run this batch file again.
    pause
    exit /b 1
)

echo ✅ Python is installed
echo.
echo Starting OCR monitoring...
echo.

REM Run the OCR script
python ocr_basic.py {license_key} {device_id}

echo.
echo OCR monitoring has stopped.
pause
'''
            
            # Write the batch file
            with open(exe_path, 'w') as f:
                f.write(batch_content)
            
            print(f"✅ Created batch file: {exe_path}")
            print(f"📁 File size: {os.path.getsize(exe_path)} bytes")
            return exe_path
            
        except Exception as e:
            print(f"Error creating batch file: {e}")
            return None

# Initialize the system
system = EnhancedDownloadSystem()

# Create Flask app
app = Flask(__name__)
CORS(app, origins=["*"])

# Add request logging middleware
@app.before_request
def log_request():
    """Log all incoming requests with details"""
    print(f"\n🔍 === INCOMING REQUEST ===")
    print(f"📅 Time: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print(f"🌐 Method: {request.method}")
    print(f"📍 URL: {request.url}")
    print(f"👤 User-Agent: {request.headers.get('User-Agent', 'Unknown')}")
    print(f"🌍 Origin: {request.headers.get('Origin', 'Unknown')}")
    print(f"📋 Content-Type: {request.headers.get('Content-Type', 'Unknown')}")
    
    # Log request body for POST requests
    if request.method == 'POST' and request.is_json:
        try:
            body = request.get_json()
            print(f"📦 Request Body: {body}")
        except Exception as e:
            print(f"⚠️ Could not parse request body: {e}")
    
    # Log query parameters for GET requests
    if request.method == 'GET' and request.args:
        print(f"🔍 Query Params: {dict(request.args)}")
    
    print(f"🔍 === END REQUEST LOG ===\n")

@app.after_request
def log_response(response):
    """Log response details"""
    print(f"📤 === RESPONSE ===")
    print(f"📊 Status: {response.status_code}")
    
    # Don't try to get data size for file responses
    try:
        if response.direct_passthrough:
            print(f"📏 Size: File response (direct passthrough)")
        else:
            print(f"📏 Size: {len(response.get_data())} bytes")
    except Exception as e:
        print(f"📏 Size: Unable to determine (error: {e})")
    
    print(f"📋 Content-Type: {response.headers.get('Content-Type', 'Unknown')}")
    print(f"📤 === END RESPONSE ===\n")
    return response

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': '1.0.0',
        'database': 'Supabase'
    })

@app.route('/api/ocr/generate-license', methods=['OPTIONS'])
def generate_license_options():
    """Handle CORS preflight for license generation"""
    response = jsonify({'status': 'ok'})
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
    response.headers.add('Access-Control-Allow-Methods', 'POST')
    return response

@app.route('/api/ocr/generate-license', methods=['POST'])
def generate_license():
    """Generate a new license key for a device"""
    print(f"🎯 === LICENSE GENERATION ENDPOINT ===")
    print(f"📦 Received data: {request.get_json()}")
    try:
        data = request.get_json()
        device_id = data.get('device_id')
        parent_email = data.get('parent_email')
        
        if not device_id or not parent_email:
            return jsonify({'error': 'Missing device_id or parent_email'}), 400
        
        # Generate license using Supabase
        license_key = system.generate_license_key(device_id, parent_email)
        
        # Create the installer package
        package_path = system.create_ocr_installer_package(license_key, device_id, "windows")
        
        return jsonify({
            'success': True,
            'license_key': license_key,
            'device_id': device_id,
            'parent_email': parent_email,
            'package_path': package_path,
            'instructions': f'Use license key {license_key} when prompted by the OCR software. This license is unique to device {device_id} and will work until your subscription expires.'
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/validate-license', methods=['OPTIONS'])
def validate_license_options():
    """Handle CORS preflight for license validation"""
    response = jsonify({'status': 'ok'})
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
    response.headers.add('Access-Control-Allow-Methods', 'POST')
    return response

@app.route('/api/ocr/validate-license', methods=['POST'])
def validate_license():
    """Validate a license key"""
    try:
        data = request.get_json()
        license_key = data.get('license_key')
        device_id = data.get('device_id')
        
        if not license_key or not device_id:
            return jsonify({'error': 'Missing license_key or device_id'}), 400
        
        # Validate license using Supabase
        result = system.validate_license(license_key, device_id)
        
        return jsonify(result)
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/download/<platform>', methods=['OPTIONS'])
def download_ocr_options(platform):
    """Handle CORS preflight for OCR download"""
    print(f"🎯 === OPTIONS PREFLIGHT ===")
    print(f"📦 Platform: {platform}")
    print(f"🌍 Origin: {request.headers.get('Origin', 'Unknown')}")
    print(f"📋 Access-Control-Request-Method: {request.headers.get('Access-Control-Request-Method', 'Unknown')}")
    print(f"📋 Access-Control-Request-Headers: {request.headers.get('Access-Control-Request-Headers', 'Unknown')}")
    
    response = jsonify({'status': 'ok'})
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
    response.headers.add('Access-Control-Allow-Methods', 'GET')
    
    print(f"✅ OPTIONS response sent with CORS headers")
    return response

@app.route('/api/ocr/download/<platform>', methods=['GET'])
def download_ocr(platform):
    """Download OCR installer for a specific platform"""
    print(f"🎯 === DOWNLOAD ENDPOINT ===")
    print(f"📦 Platform: {platform}")
    print(f"🔍 License: {request.args.get('license')}")
    print(f"📱 Device ID: {request.args.get('device_id')}")
    
    try:
        license_key = request.args.get('license')
        device_id = request.args.get('device_id')
        
        if not license_key or not device_id:
            print(f"❌ Missing parameters: license={license_key}, device_id={device_id}")
            return jsonify({'error': 'Missing license or device_id parameters'}), 400
        
        print(f"✅ Parameters received, validating license...")
        
        # For real licenses, validate first
        validation_result = system.validate_license(license_key, device_id)
        print(f"📊 Validation result: {validation_result}")
        
        if not validation_result.get('valid'):
            print(f"❌ License validation failed: {validation_result}")
            return jsonify(validation_result), 400
        
        print(f"✅ License validated, creating installer package...")
        
        # Create the installer package
        package_path = system.create_ocr_installer_package(license_key, device_id, platform)
        print(f"📦 Package path: {package_path}")
        
        if not package_path or not os.path.exists(package_path):
            print(f"❌ Package not found: {package_path}")
            return jsonify({'error': 'Failed to create installer package'}), 500
        
        # Determine file type and name
        if package_path.endswith('.exe'):
            file_type = 'application/octet-stream'
            filename = os.path.basename(package_path)
        else:
            file_type = 'text/plain'
            filename = os.path.basename(package_path)
        
        print(f"📄 Sending file: {filename} ({file_type})")
        
        response = send_file(
            package_path,
            as_attachment=True,
            download_name=filename,
            mimetype=file_type
        )
        
        # Add CORS headers for file download
        response.headers.add('Access-Control-Allow-Origin', '*')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
        response.headers.add('Access-Control-Allow-Methods', 'GET')
        
        print(f"✅ File sent successfully with CORS headers")
        return response
        
    except Exception as e:
        print(f"❌ Error in download endpoint: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500

@app.route('/api/ocr/report', methods=['POST'])
def receive_report():
    """Receive OCR monitoring reports"""
    try:
        data = request.get_json()
        
        # Store report in Supabase alerts table
        alert_data = {
            'parent_id': data.get('parent_id'),
            'child_id': data.get('child_id'),
            'device_id': data.get('device_id'),
            'game_title': data.get('game_title', 'Unknown'),
            'threat_type': data.get('type', 'toxic'),
            'severity': data.get('severity', 'medium'),
            'description': data.get('text', ''),
            'risk_score': int(data.get('confidence', 0.5) * 100),
            'metadata': {
                'categories': data.get('categories', {}),
                'method': data.get('method', 'unknown'),
                'sentiment': data.get('sentiment', 'neutral'),
                'window_title': data.get('window_title', ''),
                'region': data.get('region', '')
            }
        }
        
        # Insert alert into Supabase
        result = supabase.table('alerts').insert(alert_data).execute()
        
        if result.data:
            print(f"✅ Alert reported to Supabase: {result.data[0]['id']}")
            return jsonify({
                'success': True,
                'message': 'Alert reported successfully',
                'alert_id': result.data[0]['id']
            })
        else:
            print(f"❌ Failed to report alert to Supabase")
            return jsonify({'error': 'Failed to store alert'}), 500
            
    except Exception as e:
        print(f"Error receiving report: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/licenses/parent/<parent_email>', methods=['GET'])
def get_parent_licenses(parent_email):
    """Get all licenses for a parent - Parent Management Interface"""
    try:
        # Get parent ID from email
        parent_response = supabase.table('parents').select('id, subscription_tier, max_devices, subscription_expires_at').eq('email', parent_email).execute()
        
        if not parent_response.data:
            return jsonify({
                'success': False,
                'error': f'Parent with email {parent_email} not found'
            }), 404
        
        parent_data = parent_response.data[0]
        parent_id = parent_data['id']
        
        # Get all licenses for this parent
        licenses_response = supabase.table('licenses').select('*').eq('parent_id', parent_id).execute()
        
        parent_licenses = []
        for license_data in licenses_response.data:
            # Calculate subscription status
            subscription_expired = False
            if parent_data['subscription_expires_at']:
                expires_at = datetime.fromisoformat(parent_data['subscription_expires_at'].replace('Z', '+00:00'))
                subscription_expired = expires_at < datetime.now()
            
            license_info = {
                'license_key': license_data['license_key'],
                'device_id': license_data.get('device_id'),
                'created_at': license_data['created_at'],
                'last_validation': license_data.get('last_validation'),
                'status': 'active' if not subscription_expired else 'expired',
                'subscription_tier': parent_data['subscription_tier'],
                'subscription_expires': parent_data['subscription_expires_at']
            }
            parent_licenses.append(license_info)
        
        return jsonify({
            'success': True,
            'parent_email': parent_email,
            'subscription_tier': parent_data['subscription_tier'],
            'max_devices': parent_data['max_devices'],
            'current_devices': len(parent_licenses),
            'subscription_expires': parent_data['subscription_expires_at'],
            'licenses': parent_licenses
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': f'Error retrieving licenses: {str(e)}'
        }), 500

if __name__ == '__main__':
    print("🚀 Starting ENHANCED Download System...")
    print(f"📁 Downloads directory: {system.downloads_dir}")
    print(f"📁 Builds directory: {system.builds_dir}")
    print(f"🔑 Licenses directory: {system.licenses_dir}")
    print("🌐 Server will run on http://localhost:5000")
    print("📊 OCR reports will be received at /api/ocr/report")
    print("✅ CORS is properly configured for all origins")
    print("🔐 Device tracking enabled with unique licenses")
    print("📦 OCR installer packages will be created automatically")
    print("🗄️ Using Supabase for license management")
    print("💳 Subscription-based device limits")
    
    app.run(host='0.0.0.0', port=5000, debug=True, load_dotenv=False) 