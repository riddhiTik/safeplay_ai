-- SafePlayAI Toxic Messages Schema
-- Run this in your Supabase SQL Editor

-- Create toxic_messages table
CREATE TABLE IF NOT EXISTS toxic_messages (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    message_content TEXT NOT NULL,
    detected_word TEXT,
    confidence DECIMAL(3,2),
    detection_method TEXT,
    game TEXT,
    source_url TEXT NOT NULL,
    username TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_toxic_messages_game ON toxic_messages(game);
CREATE INDEX IF NOT EXISTS idx_toxic_messages_created_at ON toxic_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_toxic_messages_game_date ON toxic_messages(game, created_at);

-- Enable Row Level Security
ALTER TABLE toxic_messages ENABLE ROW LEVEL SECURITY;

-- Create policy to allow anonymous inserts (for extension)
CREATE POLICY "Allow anonymous inserts" ON toxic_messages
    FOR INSERT
    TO anon
    WITH CHECK (true);

-- Create policy to allow anonymous reads (for dashboard)
CREATE POLICY "Allow anonymous reads" ON toxic_messages
    FOR SELECT
    TO anon
    USING (true);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger to auto-update updated_at
CREATE TRIGGER update_toxic_messages_updated_at
    BEFORE UPDATE ON toxic_messages
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
