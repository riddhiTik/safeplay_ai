#!/usr/bin/env python3
"""
Generate SQL commands for Supabase migration
"""

import os

def read_migration_file(file_path):
    """Read migration file content"""
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            return f.read()
    except Exception as e:
        print(f"❌ Error reading {file_path}: {e}")
        return None

def main():
    """Generate SQL commands for all migrations"""
    print("🚀 SafePlayAI Migration SQL Generator")
    print("=" * 50)
    
    # Migration files to process
    migration_files = [
        ('Device-Centric Schema', 'parent-app/supabase/migrations/20250801000000_device_centric_schema.sql'),
        ('Add OCR Fields', 'parent-app/supabase/migrations/20250803000000_add_ocr_fields.sql'),
        ('Create OCR Status Table', 'parent-app/supabase/migrations/20250803000001_create_ocr_status.sql'),
        ('Create OCR Functions', 'parent-app/supabase/migrations/20250803000002_create_ocr_functions.sql')
    ]
    
    print("\n📋 Migration SQL Commands")
    print("=" * 50)
    print("Copy and paste these commands into the Supabase SQL Editor in order:")
    
    for i, (name, file_path) in enumerate(migration_files, 1):
        print(f"\n{'='*60}")
        print(f"Migration {i}: {name}")
        print(f"{'='*60}")
        
        sql_content = read_migration_file(file_path)
        if sql_content:
            print(sql_content)
        else:
            print(f"❌ Could not read migration file: {file_path}")
    
    print(f"\n{'='*60}")
    print("📋 Instructions")
    print("=" * 60)
    print("1. Go to https://supabase.com/dashboard")
    print("2. Select your project: fkriutxzvkahljyrovvh")
    print("3. Click on 'SQL Editor' in the left sidebar")
    print("4. Copy and paste each migration above in order")
    print("5. Click 'Run' after each migration")
    print("6. Wait for each migration to complete before running the next")
    print("\n⚠️  Important:")
    print("- Run migrations in the exact order shown above")
    print("- Wait for each migration to complete before running the next")
    print("- Check for any error messages after each migration")
    print("- Test the system after all migrations are complete")

if __name__ == "__main__":
    main() 