#!/usr/bin/env python3
"""
Simple Supabase test
"""

import os
import sys
from datetime import datetime

# Add the current directory to Python path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

def test_supabase_simple():
    """Simple test of Supabase operations"""
    print("🧪 Simple Supabase Test...")
    
    try:
        from parent_backend import supabase
        
        if not supabase:
            print("❌ Supabase client not available")
            return
        
        print("✅ Supabase client available")
        
        # Test 1: Check if we can read from alerts table
        print("\n1️⃣ Testing read from alerts table...")
        try:
            result = supabase.table('alerts').select('*').execute()
            print(f"✅ Read successful: {len(result.data)} rows")
            if result.data:
                print(f"   First row: {result.data[0]}")
        except Exception as e:
            print(f"❌ Read failed: {e}")
        
        # Test 2: Try to insert a simple alert
        print("\n2️⃣ Testing insert into alerts table...")
        test_alert = {
            'parent_id': None,
            'child_id': None,
            'device_id': None,
            'threat_type': 'gaming_toxicity',
            'severity': 'critical',
            'status': 'unread',
            'description': 'Simple test alert',
            'risk_score': 85,
            'source': 'game_app',
            'detection_method': 'test',
            'confidence_score': 0.9,
            'raw_text': 'Test message',
            'url': '',
            'game_title': 'Test Game',
            'created_at': datetime.now().isoformat(),
            'updated_at': datetime.now().isoformat()
        }
        
        try:
            insert_result = supabase.table('alerts').insert(test_alert).execute()
            print(f"✅ Insert successful: {insert_result}")
        except Exception as e:
            print(f"❌ Insert failed: {e}")
        
        # Test 3: Check if the alert was inserted
        print("\n3️⃣ Checking if alert was inserted...")
        try:
            result = supabase.table('alerts').select('*').execute()
            print(f"✅ Read successful: {len(result.data)} rows")
            if result.data:
                print(f"   Latest alert: {result.data[0]}")
        except Exception as e:
            print(f"❌ Read failed: {e}")
        
    except Exception as e:
        print(f"❌ Error in simple test: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_supabase_simple() 