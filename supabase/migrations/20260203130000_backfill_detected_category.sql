-- Backfill rows that have no category so dashboard shows "Other" instead of Uncategorized.
UPDATE toxic_messages SET detected_category = 'Other' WHERE detected_category IS NULL;
