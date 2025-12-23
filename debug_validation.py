#!/usr/bin/env python3
"""
Debug script to understand Supabase response structure
"""

import os
from supabase import create_client, Client

# Set environment variables
os.environ['SUPABASE_URL'] = 'https://fkriutxzvkahljyrovvh.supabase.co'
os.environ['SUPABASE_ANON_KEY'] = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

def debug_validation():
    """Debug the validation response structure"""
    print("🔍 Debugging validation response...")
    
    try:
        # Initialize Supabase client
        supabase_url = os.getenv('SUPABASE_URL')
        supabase_key = os.getenv('SUPABASE_ANON_KEY')
        supabase: Client = create_client(supabase_url, supabase_key)
        
        # Call the validation function
        result = supabase.rpc('validate_license', {
            'p_license_key': 'SPAI-4C1FC07B',
            'p_device_name': 'Riddhi-Laptop-Production',
            'p_parent_email': None
        }).execute()
        
        print(f"📊 Result type: {type(result.data)}")
        print(f"📄 Result data: {result.data}")
        
        if result.data:
            validation_result = result.data
            print(f"🔍 Validation result type: {type(validation_result)}")
            print(f"📄 Validation result: {validation_result}")
            
            if isinstance(validation_result, dict):
                print(f"🔑 Keys: {list(validation_result.keys())}")
                if 'message' in validation_result:
                    print(f"📝 Message: {validation_result['message']}")
                if 'details' in validation_result:
                    print(f"📋 Details: {validation_result['details']}")
                    
    except Exception as e:
        print(f"❌ Error: {e}")

if __name__ == "__main__":
    debug_validation()
