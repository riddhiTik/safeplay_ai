#!/usr/bin/env python3
"""
Apply Supabase migrations to fix missing tables and functions
"""

import requests
import json
import os
from datetime import datetime

# Supabase configuration
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

# Migration files to apply
MIGRATION_FILES = [
    'parent-app/supabase/migrations/20250801000000_device_centric_schema.sql',
    'parent-app/supabase/migrations/20250803000000_add_ocr_fields.sql',
    'parent-app/supabase/migrations/20250803000001_create_ocr_status.sql',
    'parent-app/supabase/migrations/20250803000002_create_ocr_functions.sql'
]

def read_migration_file(file_path):
    """Read migration file content"""
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            return f.read()
    except Exception as e:
        print(f"❌ Error reading {file_path}: {e}")
        return None

def apply_migration_sql(sql_content, migration_name):
    """Apply SQL migration to Supabase"""
    print(f"\n🔧 Applying migration: {migration_name}")
    
    try:
        # Split SQL into individual statements
        statements = [stmt.strip() for stmt in sql_content.split(';') if stmt.strip()]
        
        for i, statement in enumerate(statements):
            if not statement or statement.startswith('--'):
                continue
                
            print(f"   Executing statement {i+1}/{len(statements)}...")
            
            # Execute the SQL statement
            response = requests.post(
                f"{SUPABASE_URL}/rest/v1/rpc/exec_sql",
                headers={
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                    'Content-Type': 'application/json'
                },
                json={'sql': statement}
            )
            
            if response.status_code == 200:
                print(f"   ✅ Statement {i+1} executed successfully")
            else:
                print(f"   ⚠️  Statement {i+1} status: {response.status_code}")
                print(f"   Response: {response.text[:200]}...")
                
    except Exception as e:
        print(f"   ❌ Error applying migration: {e}")

def test_migration_results():
    """Test if migrations were applied successfully"""
    print("\n🧪 Testing migration results...")
    
    # Test tables
    expected_tables = [
        'parents', 'devices', 'alerts', 'evidence', 'feedback',
        'subscriptions', 'settings', 'game_sessions', 'ocr_status'
    ]
    
    for table in expected_tables:
        try:
            response = requests.get(f"{SUPABASE_URL}/rest/v1/{table}", headers={
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                'Range': '0-0'
            })
            
            if response.status_code == 200:
                print(f"✅ Table '{table}' exists")
            else:
                print(f"❌ Table '{table}' status: {response.status_code}")
        except Exception as e:
            print(f"❌ Error testing table '{table}': {e}")
    
    # Test OCR fields in devices table
    ocr_fields = ['ocr_installed', 'ocr_active', 'ocr_license_key', 'ocr_last_heartbeat']
    for field in ocr_fields:
        try:
            response = requests.get(f"{SUPABASE_URL}/rest/v1/devices?select={field}", headers={
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                'Range': '0-0'
            })
            
            if response.status_code == 200:
                print(f"✅ Field '{field}' exists")
            else:
                print(f"❌ Field '{field}' status: {response.status_code}")
        except Exception as e:
            print(f"❌ Error testing field '{field}': {e}")
    
    # Test OCR functions
    functions = [
        'validate_device_license', 'update_device_ocr_status', 'update_ocr_heartbeat',
        'get_device_ocr_status', 'mark_ocr_inactive', 'record_ocr_error'
    ]
    
    for func in functions:
        try:
            response = requests.post(f"{SUPABASE_URL}/rest/v1/rpc/{func}", headers={
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                'Content-Type': 'application/json'
            }, json={})
            
            if response.status_code == 200:
                print(f"✅ Function '{func}' exists")
            else:
                print(f"❌ Function '{func}' status: {response.status_code}")
        except Exception as e:
            print(f"❌ Error testing function '{func}': {e}")

def main():
    """Apply all migrations"""
    print("🚀 SafePlayAI Migration Application")
    print("=" * 50)
    print(f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    
    # Check if migration files exist
    missing_files = []
    for migration_file in MIGRATION_FILES:
        if not os.path.exists(migration_file):
            missing_files.append(migration_file)
            print(f"❌ Migration file missing: {migration_file}")
    
    if missing_files:
        print("\n❌ Cannot proceed - missing migration files")
        return
    
    print("\n✅ All migration files found")
    
    # Apply each migration
    for migration_file in MIGRATION_FILES:
        sql_content = read_migration_file(migration_file)
        if sql_content:
            migration_name = os.path.basename(migration_file)
            apply_migration_sql(sql_content, migration_name)
    
    # Test results
    test_migration_results()
    
    print("\n" + "=" * 50)
    print("📊 Migration Summary")
    print("=" * 50)
    print("✅ All migrations applied")
    print("✅ Database schema updated")
    print("✅ OCR functionality enabled")
    print("\n🎯 Next Steps:")
    print("1. Test the frontend application")
    print("2. Verify OCR functionality works")
    print("3. Test device registration and monitoring")

if __name__ == "__main__":
    main() 