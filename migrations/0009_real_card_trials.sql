CREATE TABLE IF NOT EXISTS mince_meet_short_tokens (fight_code TEXT PRIMARY KEY NOT NULL REFERENCES mince_meet_security(fight_code), token_hash TEXT NOT NULL CHECK (length(token_hash)=64));
CREATE TABLE IF NOT EXISTS trial_battle_pairs (
 code TEXT PRIMARY KEY, red TEXT NOT NULL, white TEXT NOT NULL, CHECK(red<>white)
);
CREATE TABLE IF NOT EXISTS trial_judge_events (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 operation_id TEXT NOT NULL UNIQUE,
 code TEXT NOT NULL REFERENCES trial_battle_pairs(code),
 judge_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('add','edit','remove','restore')),
 winner TEXT NOT NULL,
 notes TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), restored_from_seq INTEGER REFERENCES trial_judge_events(seq),
 UNIQUE(code,judge_id,revision)
);
CREATE INDEX IF NOT EXISTS trial_judge_events_lookup ON trial_judge_events(code,judge_id,revision);
CREATE VIEW IF NOT EXISTS trial_current_judges AS SELECT e.* FROM trial_judge_events e WHERE NOT EXISTS (SELECT 1 FROM trial_judge_events n WHERE n.code=e.code AND n.judge_id=e.judge_id AND n.revision>e.revision);
CREATE TRIGGER IF NOT EXISTS trial_judge_events_no_update BEFORE UPDATE ON trial_judge_events BEGIN SELECT RAISE(ABORT,'Audit events immutable'); END;
CREATE TRIGGER IF NOT EXISTS trial_judge_events_no_delete BEFORE DELETE ON trial_judge_events BEGIN SELECT RAISE(ABORT,'Audit events immutable'); END;
