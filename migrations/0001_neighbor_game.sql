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

INSERT OR IGNORE INTO neighbor_trivia
  (id, display_name, organization, prompt, answer_options, correct_answer, fact, status, consent)
VALUES
  ('sample-maria', 'Maria', 'Primary', 'What makes Maria especially happy?', '["A good neighborhood walk","Fixing a bicycle","Learning a new recipe"]', 'A good neighborhood walk', 'Maria loves long walks outside and always notices seasonal flowers.', 'approved', 1),
  ('sample-daniel', 'Daniel', 'Elders Quorum', 'What is Daniel learning to do?', '["Paint portraits","Make sourdough bread","Restore old radios"]', 'Make sourdough bread', 'Daniel is on a friendly mission to perfect a sourdough loaf.', 'approved', 1),
  ('sample-leah', 'Leah', 'Young Women', 'What does Leah enjoy collecting?', '["Postcards from friends","Small maps","Board game pieces"]', 'Postcards from friends', 'Leah keeps postcards from friends and loves hearing where they were sent.', 'approved', 1);
