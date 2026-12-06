import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import worker from '../worker.js';
const migration = new URL('../migrations/0009_real_card_trials.sql',import.meta.url);
test('actual registered pair; QR and manual verification, add/edit/remove, separate ledger and late retries',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE registered_fights (
 fight_code TEXT PRIMARY KEY NOT NULL CHECK(length(fight_code) BETWEEN 1 AND 100),
 red_fighter TEXT NOT NULL,
 white_fighter TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 CHECK(red_fighter <> white_fighter)
);
CREATE TABLE battle_pairs (
 code TEXT PRIMARY KEY, red TEXT NOT NULL, white TEXT NOT NULL, CHECK(red<>white)
);
CREATE TABLE judge_events (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 operation_id TEXT NOT NULL UNIQUE,
 code TEXT NOT NULL REFERENCES battle_pairs(code),
 judge_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('add','edit','remove','restore')),
 winner TEXT NOT NULL,
 notes TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), restored_from_seq INTEGER REFERENCES judge_events(seq),
 UNIQUE(code,judge_id,revision)
);
CREATE VIEW current_judges AS SELECT e.* FROM judge_events e WHERE NOT EXISTS (SELECT 1 FROM judge_events n WHERE n.code=e.code AND n.judge_id=e.judge_id AND n.revision>e.revision);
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
`);
 db.exec(readFileSync(migration,'utf8'));
 db.exec(readFileSync(new URL('../migrations/0010_vote_integrity.sql',import.meta.url),'utf8'));
 const fixture={code:'0123',red:'Fixture Red',white:'Fixture White',redId:1,whiteId:2,token:'a'.repeat(16)};
 db.prepare('insert into registered_fights(fight_code,red_fighter,white_fighter,active) values(?,?,?,1)').run(fixture.code,fixture.red,fixture.white);
 db.prepare('insert into mince_meet_security(fight_code,red_id,white_id,token_hash) values(?,?,?,?)').run(fixture.code,1,2,'a'.repeat(64));
 db.prepare('insert into mince_meet_short_tokens values(?,?)').run(fixture.code,createHash('sha256').update(fixture.token).digest('hex'));
 const adapter={prepare(sql){return {bind(...args){const s=db.prepare(sql);return {first:async()=>s.get(...args),all:async()=>({results:s.all(...args)}),run:async()=>s.run(...args)}}}},async batch(ss){db.exec('begin');try{for(const s of ss)await s.run();db.exec('commit')}catch(e){db.exec('rollback');throw e}}};
 const env={SITE_MODE:'test',DB:adapter,BATTLE_RATE_LIMITER:{limit:async()=>({success:true})},ASSETS:{fetch:async()=>new Response('<html><head></head><body><script src="/arena/arena.js"></script></body></html>')}};
 const post=(body,path='/api/trial-battle',mode='test')=>worker.fetch(new Request('https://example.test'+path,{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify(body)}),{...env,SITE_MODE:mode});
 const proof={redId:1,whiteId:2,token:fixture.token};const manual={redId:1,whiteId:2};
 for (const verification of [proof,manual]){const r=await post({action:'verify',code:fixture.code,verification});assert.equal(r.status,200);assert.equal((await r.json()).pair.code,fixture.code)}
 const bad=await post({action:'verify',code:fixture.code,verification:{...proof,token:'b'.repeat(16)}});assert.equal(bad.status,403);
 for(const verification of [{redId:1,whiteId:1},{redId:2,whiteId:2},{redId:2,whiteId:1}]) {
   const invalid=await post({action:'verify',code:fixture.code,verification});assert.equal(invalid.status,403);
 }
 const judgeId=randomUUID();const base={code:fixture.code,judgeId,verification:proof,notes:'Trial',winner:fixture.red};
 for(const [action,revision,winner] of [['add',1,fixture.red],['edit',2,fixture.white],['remove',3,fixture.white]]){
  const p={...base,action,revision,winner,operationId:randomUUID()};
  assert.equal((await post(p)).status,200);assert.equal((await post(p)).status,200);
  assert.equal((await post(p,'/api/battle')).status,409);assert.equal((await post(p,'/api/trial-battle','competition')).status,409);
 }
 assert.equal(db.prepare('select count(*) n from trial_judge_events').get().n,3);
 assert.equal(db.prepare('select count(*) n from judge_events').get().n,0);
 assert.equal(db.prepare('select count(*) n from battle_pairs').get().n,0);
 const r=await worker.fetch(new Request('https://example.test/m?m=0123&r=1&w=2'),env);assert.match(await r.text(),/TEST MODE/);
 db.close();
});
