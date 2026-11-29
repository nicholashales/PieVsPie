CREATE TABLE qualifying_votes (
  round_id TEXT PRIMARY KEY NOT NULL,
  red_id INTEGER NOT NULL,
  white_id INTEGER NOT NULL,
  winner_id INTEGER NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (red_id <> white_id),
  CHECK (winner_id IN (red_id, white_id))
);
