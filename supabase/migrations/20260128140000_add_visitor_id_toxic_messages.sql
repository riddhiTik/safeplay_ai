-- Add visitor_id for anonymous users (FingerprintJS). When user_id is null, visitor_id identifies the device.
ALTER TABLE toxic_messages ADD COLUMN IF NOT EXISTS visitor_id TEXT;
CREATE INDEX IF NOT EXISTS idx_toxic_messages_visitor_id ON toxic_messages(visitor_id);
COMMENT ON COLUMN toxic_messages.visitor_id IS 'FingerprintJS visitor id for anonymous users; null when user_id is set';
