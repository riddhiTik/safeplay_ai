#!/usr/bin/env python3
"""
SafePlayAI Parent Backend Server
Handles incident reports from OCR app and web extension, stores in Supabase
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
from supabase import create_client, Client
import os
from datetime import datetime
import logging
import uuid

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Supabase configuration
SUPABASE_URL = os.environ.get('SUPABASE_URL', 'https://fkriutxzvkahljyrovvh.supabase.co')
SUPABASE_KEY = os.environ.get('SUPABASE_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY')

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
        
        # Store incident in memory for testing (bypass RLS issues)
        incident_store.append(alert_data)
        incident_id = alert_data['id']
        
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
        
        # Use in-memory store for testing
        alerts = incident_store.copy()
        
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

@app.route('/health', methods=['GET'])
def health_check():
    """
    Health check endpoint
    """
    return jsonify({
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "supabase_connected": supabase is not None
    })

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5001))
    logger.info(f"Starting SafePlayAI Parent Backend on port {port}")
    logger.info(f"Supabase URL: {SUPABASE_URL}")
    app.run(host='0.0.0.0', port=port, debug=True) 