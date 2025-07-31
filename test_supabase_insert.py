#!/usr/bin/env python3
"""
Test direct Supabase insertion
"""

import os
import sys
from datetime import datetime
import uuid

# Add the current directory to Python path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

def test_supabase_insert():
    """Test inserting data directly into Supabase"""
    print("🧪 Testing Direct Supabase Insertion...")
    
    try:
        from parent_backend import supabase
        
        if not supabase:
            print("❌ Supabase client not available")
            return
        
        # First, create a test parent
        print("👤 Creating test parent...")
        test_parent = {
            'id': str(uuid.uuid4()),
            'email': 'test@example.com',
            'name': 'Test Parent',
            'created_at': datetime.now().isoformat(),
            'updated_at': datetime.now().isoformat()
        }
        
        try:
            parent_result = supabase.table('parents').insert(test_parent).execute()
            print(f"✅ Test parent created with ID: {test_parent['id']}")
        except Exception as e:
            print(f"⚠️ Could not create test parent: {e}")
            print("   Using existing parent ID if available...")
            # Try to get an existing parent
            try:
                existing_parents = supabase.table('parents').select('id').limit(1).execute()
                if existing_parents.data:
                    test_parent['id'] = existing_parents.data[0]['id']
                    print(f"   Using existing parent ID: {test_parent['id']}")
                else:
                    print("   No existing parents found, using default UUID")
                    test_parent['id'] = '00000000-0000-0000-0000-000000000000'
            except:
                test_parent['id'] = '00000000-0000-0000-0000-000000000000'
        
        # Test data with valid enum values and required fields
        test_alert = {
            'parent_id': test_parent['id'],
            'child_id': test_parent['id'],  # Use same ID for simplicity
            'device_id': test_parent['id'],  # Use same ID for simplicity
            'threat_type': 'gaming_toxicity',  # Valid enum value
            'severity': 'critical',
            'status': 'unread',
            'description': 'Test alert for Supabase insertion',
            'risk_score': 85,
            'source': 'game_app',  # Valid enum value
            'detection_method': 'test',
            'confidence_score': 0.9,
            'raw_text': 'This is a test message',
            'url': '',
            'game_title': 'Test Game',  # Required field
            'created_at': datetime.now().isoformat(),
            'updated_at': datetime.now().isoformat()
        }
        
        print("📝 Attempting to insert test alert...")
        print(f"   Data: {test_alert}")
        
        # Try to insert
        result = supabase.table('alerts').insert(test_alert).execute()
        
        print("✅ Insert successful!")
        print(f"   Result: {result}")
        
        # Check if it was actually inserted
        print("\n🔍 Checking if data was inserted...")
        check_result = supabase.table('alerts').select('*').execute()
        print(f"   Total rows in alerts table: {len(check_result.data)}")
        
        if check_result.data:
            print("   Recent alerts:")
            for alert in check_result.data[:3]:
                print(f"     - {alert.get('description', 'No description')}")
        
    except Exception as e:
        print(f"❌ Error testing Supabase insertion: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_supabase_insert() 