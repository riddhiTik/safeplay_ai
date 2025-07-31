import os
import sys
from supabase import create_client, Client

# Supabase configuration (same as your backend)
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

def test_supabase_connection():
    """Test Supabase connection and list all tables"""
    try:
        print("🔗 Testing Supabase connection...")
        supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
        print("✅ Supabase client created successfully")
        
        # Test connection by listing tables
        print("\n📋 Checking existing tables and their structure...")
        
        # Test each table you have
        tables_to_test = [
            'alerts', 'children', 'devices', 'evidence', 
            'feedback', 'game_sessions', 'parents', 
            'settings', 'subscriptions'
        ]
        
        for table_name in tables_to_test:
            try:
                result = supabase.table(table_name).select('*').limit(1).execute()
                print(f"✅ {table_name}: {len(result.data)} rows")
                
                # Show column names for all tables
                if result.data:
                    columns = list(result.data[0].keys())
                    print(f"   Columns: {', '.join(columns)}")
                else:
                    print(f"   No data to show column structure")
                
            except Exception as e:
                print(f"❌ {table_name}: Error - {e}")
        
        print("\n🎉 Supabase connection test completed!")
        return True
        
    except Exception as e:
        print(f"❌ Failed to connect to Supabase: {e}")
        return False

if __name__ == "__main__":
    test_supabase_connection() 