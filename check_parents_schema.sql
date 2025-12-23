-- Check parents table schema
-- Run this in Supabase SQL Editor to see what columns are required

SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'parents' 
AND table_schema = 'public'
ORDER BY ordinal_position; 