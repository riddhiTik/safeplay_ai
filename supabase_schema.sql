-- SafePlayAI Toxic Messages Table
-- Run this SQL in your Supabase SQL Editor

CREATE TABLE IF NOT EXISTS toxic_messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  game_name TEXT NOT NULL,
  username TEXT,
  message_text TEXT NOT NULL,
  full_message TEXT NOT NULL,
  detected_word TEXT,
  detected_category TEXT,
  url TEXT,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for faster queries by game
CREATE INDEX IF NOT EXISTS idx_toxic_messages_game_name ON toxic_messages(game_name);
CREATE INDEX IF NOT EXISTS idx_toxic_messages_timestamp ON toxic_messages(timestamp);
CREATE INDEX IF NOT EXISTS idx_toxic_messages_user_id ON toxic_messages(user_id);

-- Create index for date-based queries
CREATE INDEX IF NOT EXISTS idx_toxic_messages_created_at ON toxic_messages(created_at);

-- Enable Row Level Security (RLS)
ALTER TABLE toxic_messages ENABLE ROW LEVEL SECURITY;

-- Create policy to allow anonymous inserts (for extension)
CREATE POLICY "Allow anonymous inserts" ON toxic_messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Create policy to allow users to read only their own messages
CREATE POLICY "Users can read own messages" ON toxic_messages
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Allow anonymous reads for backward compatibility (will be filtered by user_id in app)
CREATE POLICY "Allow anonymous reads" ON toxic_messages
  FOR SELECT
  TO anon
  USING (true);

-- Drop old policies if they exist
DROP POLICY IF EXISTS "Allow inserts for authenticated users" ON toxic_messages;
DROP POLICY IF EXISTS "Allow reads for authenticated users" ON toxic_messages;

-- Optional: Create a view for game statistics
CREATE OR REPLACE VIEW game_toxic_stats AS
SELECT 
  game_name,
  COUNT(*) as total_toxic_messages,
  COUNT(DISTINCT DATE(created_at)) as days_with_toxic_messages,
  MIN(created_at) as first_incident,
  MAX(created_at) as last_incident
FROM toxic_messages
GROUP BY game_name
ORDER BY total_toxic_messages DESC;

