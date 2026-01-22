-- Create feedback table for Escalation Radar
CREATE TABLE IF NOT EXISTS feedback (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	source TEXT NOT NULL,
	message TEXT NOT NULL,
	escalation TEXT NOT NULL CHECK(escalation IN ('RED', 'YELLOW', 'GREEN')),
	blurb TEXT NOT NULL,
	easy_win INTEGER NOT NULL DEFAULT 0 CHECK(easy_win IN (0, 1)),
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create index for escalation level queries
CREATE INDEX IF NOT EXISTS idx_escalation ON feedback(escalation);

-- Create index for easy wins
CREATE INDEX IF NOT EXISTS idx_easy_win ON feedback(easy_win);
