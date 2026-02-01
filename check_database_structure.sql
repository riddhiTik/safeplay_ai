-- ============================================================================
-- SafePlayAI Database Structure Check Queries
-- Run these in your Supabase SQL Editor to check table structure
-- ============================================================================

-- 1. Check all tables in the database
SELECT 
    table_schema,
    table_name,
    table_type
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

-- 2. Get detailed structure of toxic_messages table
SELECT 
    column_name,
    data_type,
    character_maximum_length,
    is_nullable,
    column_default,
    ordinal_position
FROM information_schema.columns
WHERE table_schema = 'public' 
    AND table_name = 'toxic_messages'
ORDER BY ordinal_position;

-- 3. Check all columns with their types (more detailed)
SELECT 
    c.column_name,
    c.data_type,
    c.udt_name,
    c.character_maximum_length,
    c.numeric_precision,
    c.numeric_scale,
    c.is_nullable,
    c.column_default,
    c.ordinal_position
FROM information_schema.columns c
WHERE c.table_schema = 'public' 
    AND c.table_name = 'toxic_messages'
ORDER BY c.ordinal_position;

-- 4. Check primary keys and constraints
SELECT
    tc.constraint_name,
    tc.constraint_type,
    kcu.column_name,
    tc.table_name
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
WHERE tc.table_schema = 'public'
    AND tc.table_name = 'toxic_messages'
ORDER BY tc.constraint_type, kcu.ordinal_position;

-- 5. Check indexes on toxic_messages table
SELECT
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
    AND tablename = 'toxic_messages';

-- 6. Check Row Level Security (RLS) policies
SELECT
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
    AND tablename = 'toxic_messages';

-- 7. Simple query to see sample data structure (first row)
SELECT *
FROM toxic_messages
LIMIT 1;

-- 8. Count total records
SELECT COUNT(*) as total_records
FROM toxic_messages;

-- 9. Check if specific columns exist (quick check)
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public'
    AND table_name = 'toxic_messages'
    AND column_name IN ('confidence', 'created_at', 'message_content', 'source_url', 'detected_word', 'detection_method', 'game', 'username');

-- 10. Get table comment/description if any
SELECT
    obj_description('public.toxic_messages'::regclass, 'pg_class') as table_comment;


