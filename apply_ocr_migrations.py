#!/usr/bin/env python3
"""
Apply OCR migrations to Supabase
"""

import requests
import json
import os

# Supabase configuration
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

def read_sql_file(file_path):
    """Read SQL file content"""
    with open(file_path, 'r', encoding='utf-8') as f:
        return f.read()

def apply_migration(migration_name, sql_content):
    """Apply migration using Supabase REST API"""
    print(f"📝 Applying migration: {migration_name}")
    
    # Use the REST API to execute SQL
    url = f"{SUPABASE_URL}/rest/v1/rpc/exec_sql"
    headers = {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
        'Content-Type': 'application/json'
    }
    
    data = {
        'sql': sql_content
    }
    
    try:
        response = requests.post(url, headers=headers, json=data)
        if response.status_code == 200:
            print(f"✅ {migration_name} applied successfully")
            return True
        else:
            print(f"❌ {migration_name} failed: {response.status_code}")
            print(f"Response: {response.text}")
            return False
    except Exception as e:
        print(f"❌ {migration_name} error: {e}")
        return False

def main():
    """Apply all OCR migrations"""
    print("🚀 Applying OCR migrations to Supabase")
    print("=" * 50)
    
    # Migration files to apply
    migrations = [
        ('parent-app/supabase/migrations/20250803000000_add_ocr_fields.sql', 'Add OCR fields to devices table'),
        ('parent-app/supabase/migrations/20250803000001_create_ocr_status.sql', 'Create OCR status table'),
        ('parent-app/supabase/migrations/20250803000002_create_ocr_functions.sql', 'Create OCR functions')
    ]
    
    success_count = 0
    total_count = len(migrations)
    
    for file_path, description in migrations:
        if os.path.exists(file_path):
            sql_content = read_sql_file(file_path)
            if apply_migration(description, sql_content):
                success_count += 1
        else:
            print(f"❌ Migration file not found: {file_path}")
    
    print("=" * 50)
    print(f"📊 Migration Results: {success_count}/{total_count} successful")
    
    if success_count == total_count:
        print("✅ All migrations applied successfully!")
        print("\n🎯 Next Steps:")
        print("   1. Test the backend API again")
        print("   2. Verify OCR functions are working")
        print("   3. Test license validation")
    else:
        print("❌ Some migrations failed. Please check the errors above.")
    
    return success_count == total_count

if __name__ == "__main__":
    main() 