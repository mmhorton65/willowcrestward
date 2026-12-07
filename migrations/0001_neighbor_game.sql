CREATE TABLE IF NOT EXISTS neighbor_trivia (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  organization TEXT NOT NULL DEFAULT '',
  prompt TEXT NOT NULL,
  answer_options TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  fact TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  consent INTEGER NOT NULL DEFAULT 0 CHECK (consent IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_neighbor_trivia_status ON neighbor_trivia(status);