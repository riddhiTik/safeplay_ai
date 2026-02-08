-- Add detected_category for LLM categorization (Sexual content, Suicidal, Drugs, Watch for Predator, Porn, Violence, Hate speech, Other).
ALTER TABLE toxic_messages ADD COLUMN IF NOT EXISTS detected_category TEXT;
CREATE INDEX IF NOT EXISTS idx_toxic_messages_detected_category ON toxic_messages(detected_category);
COMMENT ON COLUMN toxic_messages.detected_category IS 'LLM category: Sexual content, Suicidal, Drugs, Watch for Predator, Porn, Violence, Hate speech, Other';
