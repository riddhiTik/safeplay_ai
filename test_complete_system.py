#!/usr/bin/env python3
"""
Comprehensive SafePlayAI System Test
Checks all components after Supabase reorganization
"""

import requests
import json
import os
import sys
from datetime import datetime

# Supabase configuration
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

# Backend configuration
BACKEND_URL = 'https://safeplayai-backend-v83k.onrender.com'

def test_supabase_connection():
    """Test basic Supabase connection"""
    print("🧪 Testing Supabase connection...")
    
    try:
        response = requests.get(f"{SUPABASE_URL}/rest/v1/", headers={
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': f'Bearer {SUPABASE_ANON_KEY}'
        })
        
        if response.status_code == 200:
            print("✅ Supabase connection successful")
            return True
        else:
            print(f"❌ Supabase connection failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Supabase connection error: {e}")
        return False

def test_database_schema():
    """Test database schema and tables"""
    print("\n🧪 Testing database schema...")
    
    # Expected tables based on migrations
    expected_tables = [
        'parents',
        'devices', 
        'alerts',
        'evidence',
        'feedback',
        'subscriptions',
        'settings',
        'game_sessions',
        'ocr_status'
    ]
    
    missing_tables = []
    existing_tables = []
    
    for table in expected_tables:
        try:
            response = requests.get(f"{SUPABASE_URL}/rest/v1/{table}", headers={
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                'Range': '0-0'
            })
            
            if response.status_code == 200:
                print(f"✅ Table '{table}' exists")
                existing_tables.append(table)
            elif response.status_code == 404:
                print(f"❌ Table '{table}' does not exist")
                missing_tables.append(table)
            else:
                print(f"⚠️  Table '{table}' status: {response.status_code}")
        except Exception as e:
            print(f"❌ Error testing table '{table}': {e}")
            missing_tables.append(table)
    
    return existing_tables, missing_tables

def test_ocr_functionality():
    """Test OCR-related functionality"""
    print("\n🧪 Testing OCR functionality...")
    
    # Test OCR fields in devices table
    try:
        response = requests.get(f"{SUPABASE_URL}/rest/v1/devices", headers={
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
            'Range': '0-0'
        })
        
        if response.status_code == 200:
            print("✅ Devices table accessible")
            
            # Check for OCR fields
            ocr_fields = ['ocr_installed', 'ocr_active', 'ocr_license_key', 'ocr_last_heartbeat']
            missing_fields = []
            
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
                        print(f"❌ Field '{field}' does not exist")
                        missing_fields.append(field)
                except Exception as e:
                    print(f"❌ Error testing field '{field}': {e}")
                    missing_fields.append(field)
        else:
            print(f"❌ Cannot access devices table: {response.status_code}")
            
    except Exception as e:
        print(f"❌ Error testing OCR fields: {e}")

def test_backend_connection():
    """Test backend API connection"""
    print("\n🧪 Testing backend API...")
    
    try:
        response = requests.get(f"{BACKEND_URL}/health", timeout=10)
        
        if response.status_code == 200:
            print("✅ Backend API accessible")
            return True
        else:
            print(f"❌ Backend API status: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Backend API error: {e}")
        return False

def test_ocr_functions():
    """Test OCR-related functions"""
    print("\n🧪 Testing OCR functions...")
    
    functions_to_test = [
        'validate_device_license',
        'update_device_ocr_status', 
        'update_ocr_heartbeat',
        'get_device_ocr_status',
        'mark_ocr_inactive',
        'record_ocr_error'
    ]
    
    missing_functions = []
    
    for func in functions_to_test:
        try:
            response = requests.post(f"{SUPABASE_URL}/rest/v1/rpc/{func}", headers={
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': f'Bearer {SUPABASE_ANON_KEY}',
                'Content-Type': 'application/json'
            }, json={})
            
            if response.status_code == 200:
                print(f"✅ Function '{func}' exists")
            elif response.status_code == 404:
                print(f"❌ Function '{func}' does not exist")
                missing_functions.append(func)
            else:
                print(f"⚠️  Function '{func}' status: {response.status_code}")
        except Exception as e:
            print(f"❌ Error testing function '{func}': {e}")
            missing_functions.append(func)
    
    return missing_functions

def test_frontend_files():
    """Test if frontend files exist and are accessible"""
    print("\n🧪 Testing frontend files...")
    
    frontend_files = [
        'parent-app/src/App.tsx',
        'parent-app/src/lib/supabase.ts',
        'parent-app/src/types/database.ts',
        'parent-app/package.json',
        'parent-app/vite.config.ts'
    ]
    
    missing_files = []
    
    for file_path in frontend_files:
        if os.path.exists(file_path):
            print(f"✅ File '{file_path}' exists")
        else:
            print(f"❌ File '{file_path}' missing")
            missing_files.append(file_path)
    
    return missing_files

def test_migration_files():
    """Test if migration files exist"""
    print("\n🧪 Testing migration files...")
    
    migration_files = [
        'parent-app/supabase/migrations/20250801000000_device_centric_schema.sql',
        'parent-app/supabase/migrations/20250803000000_add_ocr_fields.sql',
        'parent-app/supabase/migrations/20250803000001_create_ocr_status.sql',
        'parent-app/supabase/migrations/20250803000002_create_ocr_functions.sql'
    ]
    
    missing_migrations = []
    
    for migration in migration_files:
        if os.path.exists(migration):
            print(f"✅ Migration '{migration}' exists")
        else:
            print(f"❌ Migration '{migration}' missing")
            missing_migrations.append(migration)
    
    return missing_migrations

def generate_fix_plan(existing_tables, missing_tables, missing_functions, missing_files, missing_migrations):
    """Generate a comprehensive fix plan"""
    print("\n" + "="*60)
    print("📋 COMPREHENSIVE FIX PLAN")
    print("="*60)
    
    if missing_tables:
        print("\n🔧 MISSING TABLES TO CREATE:")
        for table in missing_tables:
            print(f"   - {table}")
    
    if missing_functions:
        print("\n🔧 MISSING FUNCTIONS TO CREATE:")
        for func in missing_functions:
            print(f"   - {func}")
    
    if missing_files:
        print("\n🔧 MISSING FILES:")
        for file in missing_files:
            print(f"   - {file}")
    
    if missing_migrations:
        print("\n🔧 MISSING MIGRATIONS:")
        for migration in missing_migrations:
            print(f"   - {migration}")
    
    print("\n🎯 RECOMMENDED ACTIONS:")
    print("1. Apply all migrations to Supabase database")
    print("2. Update database types to match current schema")
    print("3. Test all OCR functionality")
    print("4. Verify frontend components work with new schema")
    print("5. Test backend API integration")

def main():
    """Run comprehensive system test"""
    print("🚀 SafePlayAI Comprehensive System Test")
    print("=" * 60)
    print(f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    
    # Test Supabase connection
    if not test_supabase_connection():
        print("❌ Cannot proceed without Supabase connection")
        return
    
    # Test database schema
    existing_tables, missing_tables = test_database_schema()
    
    # Test OCR functionality
    test_ocr_functionality()
    
    # Test backend
    test_backend_connection()
    
    # Test OCR functions
    missing_functions = test_ocr_functions()
    
    # Test frontend files
    missing_files = test_frontend_files()
    
    # Test migration files
    missing_migrations = test_migration_files()
    
    # Generate fix plan
    generate_fix_plan(existing_tables, missing_tables, missing_functions, missing_files, missing_migrations)
    
    print("\n" + "="*60)
    print("📊 TEST SUMMARY")
    print("="*60)
    print(f"✅ Existing tables: {len(existing_tables)}")
    print(f"❌ Missing tables: {len(missing_tables)}")
    print(f"❌ Missing functions: {len(missing_functions)}")
    print(f"❌ Missing files: {len(missing_files)}")
    print(f"❌ Missing migrations: {len(missing_migrations)}")

if __name__ == "__main__":
    main() 