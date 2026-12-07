CREATE TABLE IF NOT EXISTS btl_history (
  frame_id INTEGER PRIMARY KEY,
  source_key TEXT NOT NULL UNIQUE,
  occurred_at TEXT NOT NULL,
  ratings TEXT CHECK(ratings IS NULL OR json_valid(ratings)),
  weights TEXT CHECK(weights IS NULL OR json_valid(weights)),
  CHECK ((ratings IS NULL) = (weights IS NULL))
);
CREATE INDEX IF NOT EXISTS btl_history_pending ON btl_history(frame_id) WHERE ratings IS NULL;
INSERT OR IGNORE INTO btl_history(source_key, occurred_at)
SELECT source_key, occurred_at FROM (
  SELECT 'v:' || e.seq source_key, e.created_at occurred_at, 0 stream, e.seq sequence
  FROM judge_events e JOIN registered_fights r ON r.fight_code=e.code
  UNION ALL
  SELECT 'm:' || a.created_at || ':' || a.batch_id, a.created_at, 1, MIN(a.seq)
  FROM integrity_actions a JOIN registered_fights r ON r.fight_code=a.code
  WHERE a.scope='official' GROUP BY a.created_at,a.batch_id
) ORDER BY occurred_at,stream,sequence;
CREATE TRIGGER IF NOT EXISTS btl_history_vote AFTER INSERT ON judge_events
WHEN EXISTS (SELECT 1 FROM registered_fights WHERE fight_code=NEW.code)
BEGIN
  INSERT INTO btl_history(source_key,occurred_at) VALUES ('v:' || NEW.seq,NEW.created_at);
END;
CREATE TRIGGER IF NOT EXISTS btl_history_moderation AFTER INSERT ON integrity_actions
WHEN NEW.scope='official' AND EXISTS (SELECT 1 FROM registered_fights WHERE fight_code=NEW.code)
BEGIN
  INSERT INTO btl_history(source_key,occurred_at)
  VALUES ('m:' || NEW.created_at || ':' || NEW.batch_id,NEW.created_at)
  ON CONFLICT(source_key) DO NOTHING;
END;
