#!/usr/bin/env python3
"""
Database Schema Test
Checks the actual schema of database tables
"""

from supabase import create_client, Client
import os
from datetime import datetime, timedelta
import uuid

# Supabase configuration
SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co'
SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY'

def check_table_schema():
    """Check the actual schema of database tables"""
    print("Checking Database Schema...")
    
    try:
        # Initialize Supabase client
        supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
        print("✅ Supabase client initialized successfully")
        
        # Test each table to see what columns exist
        tables = ['customers', 'licenses', 'devices', 'alerts']
        
        for table in tables:
            print(f"\n--- {table.upper()} TABLE ---")
            try:
                # Try to get one record to see the structure
                result = supabase.table(table).select('*').limit(1).execute()
                
                if result.data:
                    # Show the columns from the first record
                    first_record = result.data[0]
                    print("Columns found:")
                    for column, value in first_record.items():
                        print(f"  - {column}: {type(value).__name__} = {value}")
                else:
                    print("Table exists but no data found")
                    
            except Exception as e:
                print(f"Error accessing {table}: {e}")
        
        print("\n✅ Schema check completed!")
        
    except Exception as e:
        print(f"❌ Database connection failed: {e}")

if __name__ == "__main__":
    check_table_schema()