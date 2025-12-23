#!/usr/bin/env python3
"""
Safely create missing parent record for riddhi.tikoo9@gmail.com
This script only creates the parent record, doesn't modify any existing data
"""

import os
from supabase import create_client
import uuid
from datetime import datetime, timedelta

# Initialize Supabase client
supabase_url = os.getenv('SUPABASE_URL', 'https://fkriutxzvkahljyrovvh.supabase.co')
supabase_key = os.getenv('SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY')
supabase = create_client(supabase_url, supabase_key)

def create_missing_parent_record():
    print("🔍 === SAFELY CREATING MISSING PARENT RECORD ===")
    
    target_email = "riddhi.tikoo9@gmail.com"
    print(f"\n🎯 === TARGET EMAIL: {target_email} ===")
    
    try:
        # First, check if the parent record already exists
        print("🔍 Checking if parent record already exists...")
        result = supabase.table('parents').select('*').eq('email', target_email).execute()
        
        if result.data:
            print(f"✅ Parent record already exists for {target_email}")
            print(f"📄 Record: {result.data[0]}")
            return
        
        print("❌ Parent record not found, creating new one...")
        
        # Create a new parent record with safe defaults
        parent_data = {
            'id': str(uuid.uuid4()),
            'email': target_email,
            'first_name': 'Riddhi',
            'last_name': 'Tikoo',
            'phone_number': '+1234567890',
            'country': 'United States',
            'country_code': '+1',
            'address': 'Unknown Address',
            'city': 'Unknown City',
            'state': 'Unknown State',
            'zip_code': '00000',
            'emergency_contact_name': None,
            'emergency_contact_phone': None,
            'emergency_contact_relationship': None,
            'preferred_contact_method': 'email',
            'alert_frequency': 'immediate',
            'parent_id': str(uuid.uuid4())[:9],  # Generate a unique parent ID
            'subscription_plan': 'basic',
            'subscription_status': 'active',
            'max_devices': 2,
            'current_devices': 0,
            'subscription_tier': 'basic',
            'subscription_expires_at': (datetime.now() + timedelta(days=365)).isoformat()
        }
        
        print("📝 Creating parent record with data:")
        for key, value in parent_data.items():
            print(f"  {key}: {value}")
        
        # Insert the parent record
        result = supabase.table('parents').insert(parent_data).execute()
        
        if result.data:
            print(f"✅ Successfully created parent record for {target_email}")
            print(f"📄 New record: {result.data[0]}")
            
            # Also create a settings record for this parent
            settings_data = {
                'id': str(uuid.uuid4()),
                'parent_id': parent_data['id'],
                'monitoring_enabled': True,
                'alert_frequency': 'immediate',
                'preferred_contact_method': 'email',
                'gaming_time_limits': {},
                'blocked_games': [],
                'allowed_games': [],
                'risk_thresholds': {},
                'notification_settings': {}
            }
            
            settings_result = supabase.table('settings').insert(settings_data).execute()
            if settings_result.data:
                print(f"✅ Successfully created settings record for {target_email}")
            else:
                print(f"⚠️ Warning: Could not create settings record")
                
        else:
            print(f"❌ Failed to create parent record")
            if result.error:
                print(f"Error: {result.error}")
                
    except Exception as e:
        print(f"❌ Error creating parent record: {e}")

if __name__ == "__main__":
    create_missing_parent_record()
