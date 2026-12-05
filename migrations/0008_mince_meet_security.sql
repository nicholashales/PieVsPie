CREATE TABLE IF NOT EXISTS mince_meet_security (
 fight_code TEXT PRIMARY KEY NOT NULL REFERENCES registered_fights(fight_code),
 red_id INTEGER NOT NULL CHECK (red_id BETWEEN 1 AND 50),
 white_id INTEGER NOT NULL CHECK (white_id BETWEEN 1 AND 50),
 token_hash TEXT NOT NULL CHECK (length(token_hash)=64),
 CHECK(red_id <> white_id)
);
CREATE TRIGGER IF NOT EXISTS mince_meet_security_fixed
BEFORE UPDATE ON mince_meet_security
WHEN OLD.fight_code <> NEW.fight_code OR OLD.red_id <> NEW.red_id OR OLD.white_id <> NEW.white_id OR OLD.token_hash <> NEW.token_hash
BEGIN SELECT RAISE(ABORT,'Mince Meet security registration is permanent'); END;
