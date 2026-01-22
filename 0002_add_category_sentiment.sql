-- Add category and sentiment fields to feedback table
ALTER TABLE feedback ADD COLUMN category TEXT CHECK(category IN ('bug', 'feature_request', 'review', 'other'));
ALTER TABLE feedback ADD COLUMN sentiment TEXT CHECK(sentiment IN ('positive', 'negative', 'neutral'));

-- Create indexes for new fields
CREATE INDEX IF NOT EXISTS idx_category ON feedback(category);
CREATE INDEX IF NOT EXISTS idx_sentiment ON feedback(sentiment);
CREATE INDEX IF NOT EXISTS idx_created_at ON feedback(created_at);
