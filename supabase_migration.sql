-- Migration script for adding user authentication support
-- Run this in Supabase SQL Editor after running the main schema

-- Add user_id column (nullable for backward compatibility with existing data)
ALTER TABLE toxic_messages 
ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- Create index for faster queries by user_id
CREATE INDEX IF NOT EXISTS idx_toxic_messages_user_id ON toxic_messages(user_id);

-- Drop old anonymous read policy
DROP POLICY IF EXISTS "Allow anonymous reads" ON toxic_messages;

-- Create new policy: authenticated users can only read their own messages
CREATE POLICY "Users can read own messages" ON toxic_messages
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Allow anonymous reads for backward compatibility (will be filtered by user_id in app)
CREATE POLICY "Allow anonymous reads" ON toxic_messages
  FOR SELECT
  TO anon
  USING (true);

-- Note: Anonymous inserts are still allowed (for backward compatibility)
-- Messages inserted without user_id will have user_id = null
-- These messages won't appear in the dashboard for logged-in users

