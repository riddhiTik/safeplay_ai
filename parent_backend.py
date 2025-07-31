#!/usr/bin/env python3
"""
SafePlayAI Parent Backend Server
Handles incident reports from OCR app and web extension, stores in Supabase
"""

from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from supabase import create_client, Client
import os
from datetime import datetime, timedelta
import logging
import uuid
import requests
import json

# Optional Stripe import - will be None if not available
try:
    import stripe
    STRIPE_AVAILABLE = True
except ImportError:
    stripe = None
    STRIPE_AVAILABLE = False

# PayPal configuration
PAYPAL_CLIENT_ID = os.environ.get('PAYPAL_CLIENT_ID', 'your_paypal_client_id')
PAYPAL_CLIENT_SECRET = os.environ.get('PAYPAL_CLIENT_SECRET', 'your_paypal_client_secret')
PAYPAL_BASE_URL = 'https://api-m.sandbox.paypal.com' if os.environ.get('PAYPAL_ENVIRONMENT') == 'sandbox' else 'https://api-m.paypal.com'

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Stripe configuration (only if available)
if STRIPE_AVAILABLE:
    stripe.api_key = os.environ.get('STRIPE_SECRET_KEY', 'sk_live_...')  # Replace with your live secret key
else:
    logger.warning("Stripe not available - payment features will be limited")

# Supabase configuration
SUPABASE_URL = os.environ.get('SUPABASE_URL', 'https://fkriutxzvkahljyrovvh.supabase.co')
# Use service role key if available, otherwise fall back to anon key
SUPABASE_SERVICE_KEY = os.environ.get('SUPABASE_SERVICE_KEY')
SUPABASE_KEY = SUPABASE_SERVICE_KEY if SUPABASE_SERVICE_KEY else os.environ.get('SUPABASE_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY')

# Initialize Supabase client
try:
    supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
    logger.info("Supabase client initialized successfully")
except Exception as e:
    logger.error(f"Failed to initialize Supabase client: {e}")
    supabase = None

# For now, we'll use a simple approach - store incidents in memory for testing
# In production, you'd want proper authentication and RLS policies
incident_store = []

def generate_license_key():
    """Generate a unique license key"""
    return f"SAFE-{uuid.uuid4().hex[:8].upper()}-{uuid.uuid4().hex[:8].upper()}"

def get_paypal_access_token():
    """Get PayPal access token"""
    try:
        auth_url = f"{PAYPAL_BASE_URL}/v1/oauth2/token"
        auth_data = {
            'grant_type': 'client_credentials'
        }
        auth_headers = {
            'Authorization': f'Basic {PAYPAL_CLIENT_ID}:{PAYPAL_CLIENT_SECRET}',
            'Content-Type': 'application/x-www-form-urlencoded'
        }
        
        response = requests.post(auth_url, data=auth_data, headers=auth_headers)
        response.raise_for_status()
        
        return response.json()['access_token']
    except Exception as e:
        logger.error(f"Error getting PayPal access token: {e}")
        return None

def create_paypal_order(plan_data, email):
    """Create a PayPal order"""
    try:
        access_token = get_paypal_access_token()
        if not access_token:
            raise Exception("Failed to get PayPal access token")
        
        order_url = f"{PAYPAL_BASE_URL}/v2/checkout/orders"
        order_data = {
            "intent": "CAPTURE",
            "purchase_units": [
                {
                    "amount": {
                        "currency_code": "USD",
                        "value": str(plan_data['amount'])
                    },
                    "description": f"SafePlayAI {plan_data['planName']}",
                    "custom_id": plan_data['planId'],
                    "invoice_id": f"SAFE-{uuid.uuid4().hex[:8].upper()}"
                }
            ],
            "application_context": {
                "return_url": "https://safeplayai.com/payment-success",
                "cancel_url": "https://safeplayai.com/payment-cancelled",
                "brand_name": "SafePlayAI",
                "landing_page": "LOGIN",
                "user_action": "PAY_NOW",
                "shipping_preference": "NO_SHIPPING"
            }
        }
        
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }
        
        response = requests.post(order_url, json=order_data, headers=headers)
        response.raise_for_status()
        
        return response.json()
    except Exception as e:
        logger.error(f"Error creating PayPal order: {e}")
        return None

def capture_paypal_payment(order_id):
    """Capture a PayPal payment"""
    try:
        access_token = get_paypal_access_token()
        if not access_token:
            raise Exception("Failed to get PayPal access token")
        
        capture_url = f"{PAYPAL_BASE_URL}/v2/checkout/orders/{order_id}/capture"
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }
        
        response = requests.post(capture_url, headers=headers)
        response.raise_for_status()
        
        return response.json()
    except Exception as e:
        logger.error(f"Error capturing PayPal payment: {e}")
        return None

def validate_payment_amount(plan_id, captured_amount):
    """Validate that the captured amount matches the expected plan price"""
    # Define expected prices for each plan
    plan_prices = {
        'single-device': 4.99,
        'dual-device': 7.99,
        'multi-device': 10.99,
        'single-device-yearly': 49.90,
        'dual-device-yearly': 79.90,
        'multi-device-yearly': 109.90
    }
    
    expected_price = plan_prices.get(plan_id)
    if expected_price is None:
        logger.error(f"Unknown plan ID: {plan_id}")
        return False
    
    # Convert captured amount to float for comparison
    try:
        captured_float = float(captured_amount)
        if abs(captured_float - expected_price) > 0.01:  # Allow small rounding differences
            logger.error(f"Payment amount mismatch: expected ${expected_price}, got ${captured_float}")
            return False
        return True
    except ValueError:
        logger.error(f"Invalid amount format: {captured_amount}")
        return False

def check_existing_subscription(email, plan_id):
    """Check if customer already has an active subscription for this plan"""
    try:
        # Query database for existing active subscription
        result = supabase.table('customers').select('*').eq('email', email).eq('subscription_status', 'active').execute()
        
        if result.data:
            existing_customer = result.data[0]
            existing_plan = existing_customer.get('plan_type', '')
            
            # If they already have the same plan active, prevent duplicate payment
            if existing_plan == plan_id:
                logger.warning(f"Customer {email} already has active subscription for plan {plan_id}")
                return True
        
        return False
    except Exception as e:
        logger.error(f"Error checking existing subscription: {e}")
        return False

def create_customer(email, plan_type):
    """Create a new customer in database"""
    try:
        # Define device limits based on plan type
        device_limits = {
            'single': 1,
            'dual': 2,
            'multi': 10
        }
        
        device_limit = device_limits.get(plan_type, 2)  # Default to 2 if unknown
        
        # Create customer record
        customer_data = {
            'id': str(uuid.uuid4()),
            'email': email,
            'plan_type': plan_type,
            'subscription_status': 'active',
            'created_at': datetime.now().isoformat(),
            'updated_at': datetime.now().isoformat()
        }
        
        result = supabase.table('customers').insert(customer_data).execute()
        customer_id = customer_data['id']
        
        # Create license
        license_data = {
            'id': str(uuid.uuid4()),
            'customer_id': customer_id,
            'license_key': generate_license_key(),
            'device_count': device_limit,
            'devices_used': 0,
            'expires_at': (datetime.now() + timedelta(days=30)).isoformat(),
            'is_active': True
        }
        
        supabase.table('licenses').insert(license_data).execute()
        
        return customer_data, license_data
        
    except Exception as e:
        logger.error(f"Error creating customer: {e}")
        return None, None

def validate_license(license_key, device_id):
    """Validate a license key and register device"""
    try:
        # Get license
        result = supabase.table('licenses').select('*').eq('license_key', license_key).eq('is_active', True).execute()
        
        if not result.data:
            return {'valid': False, 'error': 'Invalid license key'}
        
        license_data = result.data[0]
        
        # Check if expired
        if datetime.fromisoformat(license_data['expires_at']) < datetime.now():
            return {'valid': False, 'error': 'License expired'}
        
        # Check device count
        if license_data['devices_used'] >= license_data['device_count']:
            return {'valid': False, 'error': 'Device limit reached'}
        
        # Check if device already registered
        device_result = supabase.table('devices').select('*').eq('license_id', license_data['id']).eq('device_id', device_id).execute()
        
        if device_result.data:
            # Device already registered, just update last_seen
            supabase.table('devices').update({'last_seen': datetime.now().isoformat()}).eq('id', device_result.data[0]['id']).execute()
            return {'valid': True, 'expires_at': license_data['expires_at']}
        
        # Register new device
        device_data = {
            'id': str(uuid.uuid4()),
            'license_id': license_data['id'],
            'device_id': device_id,
            'device_name': f"Device-{device_id[:8]}",
            'last_seen': datetime.now().isoformat(),
            'is_active': True
        }
        
        supabase.table('devices').insert(device_data).execute()
        
        # Update device count
        supabase.table('licenses').update({'devices_used': license_data['devices_used'] + 1}).eq('id', license_data['id']).execute()
        
        return {'valid': True, 'expires_at': license_data['expires_at']}
        
    except Exception as e:
        logger.error(f"Error validating license: {e}")
        return {'valid': False, 'error': 'Server error'}

def map_threat_type(incident_type: str) -> str:
    """Map incident types from OCR/extension to database threat types"""
    mapping = {
        'toxic': 'gaming_toxicity',
        'predatory': 'predatory_behavior',
        'sexual': 'sexual_harassment',
        'manipulative': 'implied_manipulation',
        'privacy-fishing': 'predatory_behavior',
        'threats_self_harm': 'threats_self_harm',
        'social_exclusion': 'social_exclusion',
        'passive_aggressive': 'passive_aggressive'
    }
    return mapping.get(incident_type, 'gaming_toxicity')

def map_severity(confidence: float, incident_type: str) -> str:
    """Map confidence score and incident type to severity"""
    if incident_type in ['predatory', 'sexual', 'threats_self_harm']:
        return 'critical'
    elif confidence > 0.8:
        return 'critical'
    elif confidence > 0.5:
        return 'moderate'
    else:
        return 'low'

@app.route('/api/report', methods=['POST'])
def report_incident():
    """
    Receive incident reports from OCR app and web extension
    """
    try:
        data = request.json
        
        if not data:
            return jsonify({"status": "error", "message": "No data provided"}), 400
        
        # Extract data from request
        incident_type = data.get('type', 'toxic')
        raw_text = data.get('text', '')
        confidence = data.get('confidence', 0.5)
        source = data.get('source', 'game_app')
        detection_method = data.get('method', 'unknown')
        url = data.get('url', '')
        game_title = data.get('game_title', '')
        window_title = data.get('window_title', '')
        
        # Map to database fields
        threat_type = map_threat_type(incident_type)
        severity = map_severity(confidence, incident_type)
        
        # Create alert data for Supabase
        alert_data = {
            'id': str(uuid.uuid4()),
            'parent_id': '00000000-0000-0000-0000-000000000000',  # Placeholder for unauthenticated reports
            'child_id': '00000000-0000-0000-0000-000000000000',   # Placeholder for unauthenticated reports
            'device_id': '00000000-0000-0000-0000-000000000000',  # Placeholder for unauthenticated reports
            'threat_type': threat_type,
            'severity': severity,
            'status': 'unread',
            'description': f"{incident_type.title()} content detected: '{raw_text[:100]}...'",
            'risk_score': int(confidence * 100),
            'source': source,
            'detection_method': detection_method,
            'confidence_score': confidence,
            'raw_text': raw_text,
            'url': url,
            'created_at': datetime.now().isoformat(),
            'updated_at': datetime.now().isoformat()
        }
        
        logger.info(f"Received incident report: {incident_type} from {source} (confidence: {confidence})")
        
        # Store incident in memory for testing
        incident_store.append(alert_data)
        incident_id = alert_data['id']
        
        # Also store in Supabase for testing
        try:
            if supabase:
                # Remove the id field as Supabase will generate it
                supabase_data = alert_data.copy()
                del supabase_data['id']
                
                # Handle foreign key constraints by using NULL for optional fields
                if supabase_data.get('parent_id') == '00000000-0000-0000-0000-000000000000':
                    supabase_data['parent_id'] = None
                if supabase_data.get('child_id') == '00000000-0000-0000-0000-000000000000':
                    supabase_data['child_id'] = None
                if supabase_data.get('device_id') == '00000000-0000-0000-0000-000000000000':
                    supabase_data['device_id'] = None
                
                result = supabase.table('alerts').insert(supabase_data).execute()
                logger.info(f"Alert stored in Supabase with ID: {incident_id}")
            else:
                logger.warning("Supabase not available - alert stored in memory only")
        except Exception as e:
            logger.error(f"Failed to store alert in Supabase: {e}")
            logger.info("Alert stored in memory only (Supabase has NOT NULL constraints)")
        
        logger.info(f"Alert stored in memory with ID: {incident_id}")
        
        return jsonify({
            "status": "success", 
            "id": incident_id,
            "message": "Incident reported successfully"
        })
            
    except Exception as e:
        logger.error(f"Error processing incident report: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/api/alerts', methods=['GET'])
def get_alerts():
    """
    Get recent alerts for the frontend dashboard
    """
    try:
        limit = request.args.get('limit', 50, type=int)
        source = request.args.get('source', None)
        parent_id = request.args.get('parent_id', None)
        
        # Use memory storage for now due to Supabase constraints
        alerts = incident_store.copy()
        logger.info(f"Retrieved {len(alerts)} alerts from memory (Supabase has NOT NULL constraints)")
        
        # TODO: Enable Supabase storage once database constraints are adjusted
        # try:
        #     if supabase:
        #         logger.info("Attempting to retrieve alerts from Supabase...")
        #         result = supabase.table('alerts').select('*').order('created_at', desc=True).limit(limit).execute()
        #         alerts = result.data
        #         logger.info(f"Retrieved {len(alerts)} alerts from Supabase")
        # except Exception as e:
        #     logger.error(f"Failed to get alerts from Supabase: {e}")
        #     alerts = incident_store.copy()
        #     logger.info(f"Retrieved {len(alerts)} alerts from memory (fallback)")
        
        # Apply filters
        if source:
            alerts = [alert for alert in alerts if alert.get('source') == source]
        
        if parent_id:
            alerts = [alert for alert in alerts if alert.get('parent_id') == parent_id]
        
        # Sort by created_at (newest first) and limit
        alerts.sort(key=lambda x: x.get('created_at', ''), reverse=True)
        alerts = alerts[:limit]
        
        return jsonify({
            "status": "success",
            "alerts": alerts,
            "count": len(alerts)
        })
            
    except Exception as e:
        logger.error(f"Error fetching alerts: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/api/stats', methods=['GET'])
def get_stats():
    """
    Get statistics for the dashboard
    """
    try:
        parent_id = request.args.get('parent_id', None)
        
        # Use in-memory store for testing
        total_alerts = len(incident_store)
        game_app_count = len([alert for alert in incident_store if alert.get('source') == 'game_app'])
        web_ext_count = len([alert for alert in incident_store if alert.get('source') == 'web_extension'])
        critical_count = len([alert for alert in incident_store if alert.get('severity') == 'critical'])
        moderate_count = len([alert for alert in incident_store if alert.get('severity') == 'moderate'])
        
        return jsonify({
            "status": "success",
            "stats": {
                "total_alerts": total_alerts,
                "game_app_alerts": game_app_count,
                "web_extension_alerts": web_ext_count,
                "critical_alerts": critical_count,
                "moderate_alerts": moderate_count
            }
        })
            
    except Exception as e:
        logger.error(f"Error fetching stats: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

# NEW: Stripe Payment Endpoints
@app.route('/api/create-checkout-session', methods=['POST'])
def create_checkout_session():
    """Create Stripe checkout session"""
    try:
        data = request.json
        plan_type = data.get('plan_type', 'dual')  # single, dual, multi
        email = data.get('email')
        billing_cycle = data.get('billing_cycle', 'monthly')  # monthly, yearly
        
        # Define pricing based on your exact plans
        pricing = {
            'single': {
                'monthly': {'price_id': 'price_single_monthly', 'amount': 499},  # $4.99
                'yearly': {'price_id': 'price_single_yearly', 'amount': 4990},   # $49.92
                'device_limit': 1
            },
            'dual': {
                'monthly': {'price_id': 'price_dual_monthly', 'amount': 799},    # $7.99
                'yearly': {'price_id': 'price_dual_yearly', 'amount': 7990},     # $79.92
                'device_limit': 2
            },
            'multi': {
                'monthly': {'price_id': 'price_multi_monthly', 'amount': 1099},  # $10.99
                'yearly': {'price_id': 'price_multi_yearly', 'amount': 10990},   # $109.92
                'device_limit': 10
            }
        }
        
        if plan_type not in pricing:
            return jsonify({'error': 'Invalid plan type'}), 400
        
        plan_config = pricing[plan_type]
        price_config = plan_config[billing_cycle]
        
        if not STRIPE_AVAILABLE:
            return jsonify({'error': 'Stripe payment processing is not available'}), 503

        checkout_session = stripe.checkout.Session.create(
            payment_method_types=['card'],
            line_items=[{
                'price': price_config['price_id'],
                'quantity': 1,
            }],
            mode='subscription',
            success_url='https://safeplayai.com/success?session_id={CHECKOUT_SESSION_ID}',
            cancel_url='https://safeplayai.com/cancel',
            customer_email=email,
            metadata={
                'plan_type': plan_type,
                'billing_cycle': billing_cycle,
                'device_limit': plan_config['device_limit'],
                'customer_email': email
            }
        )
        
        return jsonify({
            'id': checkout_session.id,
            'url': checkout_session.url
        })
        
    except Exception as e:
        logger.error(f"Error creating checkout session: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/validate-license', methods=['POST'])
def validate_license_endpoint():
    """Validate license key for OCR app"""
    try:
        data = request.json
        license_key = data.get('license_key')
        device_id = data.get('device_id')
        
        if not license_key or not device_id:
            return jsonify({'valid': False, 'error': 'Missing license key or device ID'})
        
        result = validate_license(license_key, device_id)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f"Error validating license: {e}")
        return jsonify({'valid': False, 'error': str(e)}), 500

@app.route('/api/download-ocr', methods=['POST'])
def download_ocr():
    """Provide secure download link for OCR app"""
    try:
        data = request.json
        license_key = data.get('license_key')
        
        if not license_key:
            return jsonify({'error': 'License key required'}), 400
        
        # Validate license
        result = validate_license(license_key, 'download-check')
        if not result.get('valid'):
            return jsonify({'error': result.get('error')}), 400
        
        # Return download link (you'll need to host the file)
        download_url = "https://safeplayai.com/downloads/SafePlayAI_OCR.exe"
        
        return jsonify({
            'download_url': download_url,
            'license_key': license_key,
            'instructions': 'Run the executable and enter your license key when prompted'
        })
        
    except Exception as e:
        logger.error(f"Error providing download: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/heartbeat', methods=['POST'])
def heartbeat():
    """Receive periodic heartbeats from OCR app"""
    try:
        data = request.json
        license_key = data.get('license_key')
        device_id = data.get('device_id')
        timestamp = data.get('timestamp')
        
        if not license_key or not device_id:
            return jsonify({'error': 'Missing license key or device ID'}), 400
        
        # Update device last_seen timestamp
        try:
            # Get license
            result = supabase.table('licenses').select('*').eq('license_key', license_key).eq('is_active', True).execute()
            
            if result.data:
                license_data = result.data[0]
                
                # Update device last_seen
                device_result = supabase.table('devices').select('*').eq('license_id', license_data['id']).eq('device_id', device_id).execute()
                
                if device_result.data:
                    # Update existing device
                    supabase.table('devices').update({
                        'last_seen': timestamp,
                        'is_active': True
                    }).eq('id', device_result.data[0]['id']).execute()
                else:
                    # Create new device record
                    device_data = {
                        'id': str(uuid.uuid4()),
                        'license_id': license_data['id'],
                        'device_id': device_id,
                        'device_name': f"Device-{device_id[:8]}",
                        'last_seen': timestamp,
                        'is_active': True
                    }
                    supabase.table('devices').insert(device_data).execute()
                
                return jsonify({'status': 'success'})
            else:
                return jsonify({'error': 'Invalid license'}), 400
                
        except Exception as e:
            logger.error(f"Error processing heartbeat: {e}")
            return jsonify({'error': 'Server error'}), 500
        
    except Exception as e:
        logger.error(f"Error in heartbeat: {e}")
        return jsonify({'error': str(e)}), 400

@app.route('/api/admin/create-license', methods=['POST'])
def admin_create_license():
    """Admin endpoint to manually create licenses after payment"""
    try:
        data = request.json
        email = data.get('email')
        plan_type = data.get('plan_type')  # single, dual, multi
        payment_reference = data.get('payment_reference', '')  # Stripe receipt ID
        
        if not email or not plan_type:
            return jsonify({'error': 'Email and plan type required'}), 400
        
        # Create customer and license
        customer_data, license_data = create_customer(email, plan_type)
        
        if customer_data and license_data:
            return jsonify({
                'success': True,
                'license_key': license_data['license_key'],
                'device_limit': license_data['device_count'],
                'expires_at': license_data['expires_at'],
                'customer_email': email,
                'plan_type': plan_type
            })
        else:
            return jsonify({'error': 'Failed to create license'}), 500
            
    except Exception as e:
        logger.error(f"Error creating license: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/list-customers', methods=['GET'])
def admin_list_customers():
    """Admin endpoint to list all customers"""
    try:
        if supabase:
            result = supabase.table('customers').select('*').execute()
            return jsonify({'customers': result.data})
        else:
            return jsonify({'customers': []})
    except Exception as e:
        logger.error(f"Error listing customers: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/list-licenses', methods=['GET'])
def admin_list_licenses():
    """Admin endpoint to list all licenses"""
    try:
        if supabase:
            result = supabase.table('licenses').select('*').execute()
            return jsonify({'licenses': result.data})
        else:
            return jsonify({'licenses': []})
    except Exception as e:
        logger.error(f"Error listing licenses: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/get-payment-link', methods=['POST'])
def get_payment_link():
    """Get direct payment link for a plan"""
    try:
        data = request.json
        plan_type = data.get('plan_type', 'dual')  # single, dual, multi
        billing_cycle = data.get('billing_cycle', 'monthly')  # monthly, yearly
        email = data.get('email')
        
        # Define payment links based on your Stripe setup
        payment_links = {
            'single': {
                'monthly': {
                    'url': 'https://buy.stripe.com/dRm5kCfxV3rp1iN04z5AR1z',
                    'price': 4.99,
                    'device_limit': 1
                },
                'yearly': {
                    'url': 'https://buy.stripe.com/eVqbJ0dpN4vt2mRg3x5AR1C',
                    'price': 49.92,
                    'device_limit': 1
                }
            },
            'dual': {
                'monthly': {
                    'url': 'https://buy.stripe.com/5kQ28qfxV1jhbXr3gL5AR1A',
                    'price': 7.99,
                    'device_limit': 2
                },
                'yearly': {
                    'url': 'https://buy.stripe.com/7sY5kC85t8LJaTneZt5AR1D',
                    'price': 79.92,
                    'device_limit': 2
                }
            },
            'multi': {
                'monthly': {
                    'url': 'https://buy.stripe.com/7sY8wO4Th8LJ7Hb04z5AR1B',
                    'price': 10.99,
                    'device_limit': 10
                },
                'yearly': {
                    'url': 'https://buy.stripe.com/14AeVcetR6DB9Pj04z5AR1E',
                    'price': 109.92,
                    'device_limit': 10
                }
            }
        }
        
        if plan_type not in payment_links:
            return jsonify({'error': 'Invalid plan type'}), 400
        
        if billing_cycle not in payment_links[plan_type]:
            return jsonify({'error': 'Invalid billing cycle'}), 400
        
        payment_config = payment_links[plan_type][billing_cycle]
        
        return jsonify({
            'payment_url': payment_config['url'],
            'price': payment_config['price'],
            'device_limit': payment_config['device_limit'],
            'plan_type': plan_type,
            'billing_cycle': billing_cycle
        })
        
    except Exception as e:
        logger.error(f"Error getting payment link: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/webhook/stripe', methods=['POST'])
def stripe_webhook():
    """Handle Stripe webhooks for payment events"""
    try:
        if not STRIPE_AVAILABLE:
            logger.warning("Stripe webhook received but Stripe is not available.")
            return jsonify({'status': 'skipped', 'message': 'Stripe webhook skipped due to missing Stripe dependency.'}), 200

        event = stripe.Webhook.construct_event(
            request.data, request.headers['stripe-signature'], 
            os.environ.get('STRIPE_WEBHOOK_SECRET', 'whsec_...')  # Replace with your webhook secret
        )
        
        if event['type'] == 'checkout.session.completed':
            session = event['data']['object']
            
            # Create customer in database
            email = session['metadata']['customer_email']
            plan_type = session['metadata']['plan_type']
            
            customer_data, license_data = create_customer(email, plan_type)
            
            if customer_data and license_data:
                logger.info(f"Customer created: {email} with license: {license_data['license_key']}")
            else:
                logger.error(f"Failed to create customer: {email}")
        
        return jsonify({'status': 'success'})
        
    except Exception as e:
        logger.error(f"Stripe webhook error: {e}")
        return jsonify({'error': str(e)}), 400

@app.route('/api/paypal/create-order', methods=['POST'])
def paypal_create_order():
    """Create a PayPal order"""
    try:
        data = request.json
        plan_id = data.get('planId')
        plan_name = data.get('planName')
        amount = data.get('amount')
        email = data.get('email')
        currency = data.get('currency', 'USD')
        
        if not all([plan_id, plan_name, amount, email]):
            return jsonify({'error': 'Missing required fields'}), 400
        
        plan_data = {
            'planId': plan_id,
            'planName': plan_name,
            'amount': amount,
            'email': email,
            'currency': currency
        }
        
        paypal_response = create_paypal_order(plan_data, email)
        
        if not paypal_response:
            return jsonify({'error': 'Failed to create PayPal order'}), 500
        
        return jsonify({
            'orderId': paypal_response['id'],
            'status': paypal_response['status'],
            'links': paypal_response.get('links', [])
        })
        
    except Exception as e:
        logger.error(f"Error creating PayPal order: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/paypal/capture-payment', methods=['POST'])
def paypal_capture_payment():
    """Capture a PayPal payment"""
    try:
        data = request.json
        order_id = data.get('orderId')
        
        if not order_id:
            return jsonify({'error': 'Missing order ID'}), 400
        
        paypal_response = capture_paypal_payment(order_id)
        
        if not paypal_response:
            return jsonify({'error': 'Failed to capture payment'}), 500
        
        # Extract payment details
        payment_status = paypal_response['status']
        purchase_units = paypal_response.get('purchase_units', [])
        
        if purchase_units:
            amount = purchase_units[0].get('amount', {}).get('value', '0')
            currency = purchase_units[0].get('amount', {}).get('currency_code', 'USD')
            custom_id = purchase_units[0].get('custom_id', '')
        else:
            amount = '0'
            currency = 'USD'
            custom_id = ''
        
        # Get payer email if available
        payer_email = ''
        if 'payer' in paypal_response:
            payer_email = paypal_response['payer'].get('email_address', '')
        
        # Validate payment amount and prevent duplicate subscriptions
        if payment_status == 'COMPLETED' and custom_id:
            # Validate the payment amount matches the expected plan price
            if not validate_payment_amount(custom_id, amount):
                logger.error(f"Payment amount validation failed for order {order_id}")
                return jsonify({'error': 'Payment amount validation failed'}), 400
            
            # Check for existing subscription to prevent duplicate payments
            if check_existing_subscription(payer_email or email, custom_id):
                logger.warning(f"Duplicate payment attempt for {payer_email} - plan {custom_id}")
                return jsonify({'error': 'Subscription already exists for this plan'}), 409
            
            # Extract plan type for database
            plan_type = custom_id.replace('-device', '').replace('-yearly', '')
            customer_data, license_data = create_customer(payer_email or email, plan_type)
            
            if customer_data and license_data:
                logger.info(f"Customer created via PayPal: {payer_email} with license: {license_data['license_key']}")
            else:
                logger.error(f"Failed to create customer via PayPal: {payer_email}")
        
        return jsonify({
            'orderId': order_id,
            'status': payment_status,
            'amount': amount,
            'currency': currency,
            'planId': custom_id,
            'email': payer_email,
            'paypalResponse': paypal_response
        })
        
    except Exception as e:
        logger.error(f"Error capturing PayPal payment: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/paypal/webhook', methods=['POST'])
def paypal_webhook():
    """Handle PayPal webhooks for payment events"""
    try:
        # Verify webhook signature (you should implement this)
        # For now, we'll just log the webhook data
        
        webhook_data = request.json
        event_type = webhook_data.get('event_type')
        
        logger.info(f"PayPal webhook received: {event_type}")
        
        if event_type == 'PAYMENT.CAPTURE.COMPLETED':
            # Handle completed payment
            resource = webhook_data.get('resource', {})
            custom_id = resource.get('custom_id', '')
            amount = resource.get('amount', {}).get('value', '0')
            
            logger.info(f"PayPal payment completed: {custom_id} for ${amount}")
            
            # You can add additional logic here to handle the completed payment
        
        return jsonify({'status': 'success'})
        
    except Exception as e:
        logger.error(f"PayPal webhook error: {e}")
        return jsonify({'error': str(e)}), 400

@app.route('/downloads/<filename>', methods=['GET'])
def download_installer(filename):
    """Serve installer files for different platforms"""
    try:
        # Define the installer files we have available
        installer_files = {
            'SafePlayAI_Windows.exe': {
                'path': 'installers/SafePlayAI_Windows.exe',
                'mime_type': 'application/octet-stream',
                'description': 'SafePlayAI Windows Installer'
            },
            'SafePlayAI_macOS.dmg': {
                'path': 'installers/SafePlayAI_macOS.dmg',
                'mime_type': 'application/octet-stream',
                'description': 'SafePlayAI macOS Installer'
            },
            'SafePlayAI_Linux.sh': {
                'path': 'installers/SafePlayAI_Linux.sh',
                'mime_type': 'application/x-sh',
                'description': 'SafePlayAI Linux Installer'
            }
        }
        
        if filename not in installer_files:
            return jsonify({'error': 'Installer not found'}), 404
        
        file_info = installer_files[filename]
        
        # Serve the actual installer file
        import os
        file_path = os.path.join(os.path.dirname(__file__), file_info['path'])
        if os.path.exists(file_path):
            return send_file(file_path, as_attachment=True, download_name=filename)
        else:
            return jsonify({'error': 'Installer file not found on server'}), 404
            
    except Exception as e:
        logger.error(f"Error serving installer {filename}: {e}")
        return jsonify({'error': 'Failed to serve installer'}), 500

@app.route('/health', methods=['GET'])
def health_check():
    """
    Health check endpoint
    """
    return jsonify({
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "supabase_connected": supabase is not None,
        "stripe_available": STRIPE_AVAILABLE
    })

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5001))
    logger.info(f"Starting SafePlayAI Parent Backend on port {port}")
    logger.info(f"Supabase URL: {SUPABASE_URL}")
    app.run(host='0.0.0.0', port=port, debug=True) 