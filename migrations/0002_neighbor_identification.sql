ALTER TABLE neighbor_trivia
ADD COLUMN question_type TEXT NOT NULL DEFAULT 'fact'
CHECK (question_type IN ('fact', 'identification'));

ALTER TABLE neighbor_trivia
ADD COLUMN photo_object_key TEXT;

ALTER TABLE neighbor_trivia
ADD COLUMN photo_consent INTEGER NOT NULL DEFAULT 0
CHECK (photo_consent IN (0, 1));
