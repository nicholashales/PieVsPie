CREATE TABLE IF NOT EXISTS vote_provenance (
 scope TEXT NOT NULL CHECK(scope IN ('trial','official')),
 operation_id TEXT NOT NULL,
 method TEXT NOT NULL CHECK(method IN ('qr','manual','unknown')),
 browser_id TEXT NOT NULL,
 ip_id TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(scope,operation_id)
);
CREATE INDEX IF NOT EXISTS provenance_browser ON vote_provenance(scope,browser_id,created_at);
CREATE INDEX IF NOT EXISTS provenance_ip ON vote_provenance(scope,ip_id,created_at);
CREATE TABLE IF NOT EXISTS integrity_actions (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 scope TEXT NOT NULL CHECK(scope IN ('trial','official')),
 code TEXT NOT NULL, judge_id TEXT NOT NULL, revision INTEGER NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('exclude','reinstate')),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
 actor TEXT NOT NULL DEFAULT 'admin',
 batch_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(scope,batch_id,code,judge_id)
);
CREATE INDEX IF NOT EXISTS integrity_vote ON integrity_actions(scope,code,judge_id,seq DESC);
CREATE VIEW IF NOT EXISTS counted_judges AS SELECT j.* FROM current_judges j WHERE COALESCE((SELECT action FROM integrity_actions a WHERE a.scope='official' AND a.code=j.code AND a.judge_id=j.judge_id ORDER BY seq DESC LIMIT 1),'reinstate')<>'exclude';
CREATE VIEW IF NOT EXISTS trial_counted_judges AS SELECT j.* FROM trial_current_judges j WHERE COALESCE((SELECT action FROM integrity_actions a WHERE a.scope='trial' AND a.code=j.code AND a.judge_id=j.judge_id ORDER BY seq DESC LIMIT 1),'reinstate')<>'exclude';
CREATE TRIGGER IF NOT EXISTS provenance_fixed BEFORE UPDATE ON vote_provenance BEGIN SELECT RAISE(ABORT,'Immutable provenance'); END;
CREATE TRIGGER IF NOT EXISTS provenance_retained BEFORE DELETE ON vote_provenance BEGIN SELECT RAISE(ABORT,'Immutable provenance'); END;
CREATE TRIGGER IF NOT EXISTS integrity_fixed BEFORE UPDATE ON integrity_actions BEGIN SELECT RAISE(ABORT,'Immutable action'); END;
CREATE TRIGGER IF NOT EXISTS integrity_retained BEFORE DELETE ON integrity_actions BEGIN SELECT RAISE(ABORT,'Immutable action'); END;
