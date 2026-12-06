import test from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { ensureRatings, fighterRatings, ratingFields } from '../qualifying.js';
test('ratings schema is repeatable and aggregates only supplied scores', async () => {
 const mf = new Miniflare(convertV4MiniflareOptions({cf:false,compatibilityDate:"2026-11-27",modules:true,script:'export default {fetch(){return new Response("ok")}}',d1Databases:['DB']}));
 try {
 const db=await mf.getD1Database('DB');
 await db.prepare('CREATE TABLE qualifying_votes(round_id TEXT PRIMARY KEY)').run();
 await db.prepare("INSERT INTO qualifying_votes VALUES ('a'),('b')").run();
 await ensureRatings(db); await ensureRatings(db);
 await db.prepare('INSERT INTO qualifying_ratings(round_id,fighter_id,pun_quality,style) VALUES (?,?,?,?)').bind('a',1,80,null).run();
 await db.prepare('INSERT INTO qualifying_ratings(round_id,fighter_id,pun_quality,style) VALUES (?,?,?,?)').bind('b',1,100,60).run();
 const row=(await fighterRatings(db)).find(r=>r.id===1);
 assert.equal(row.pun_quality,90); assert.equal(row.pun_quality_count,2);
 assert.equal(row.style,60); assert.equal(row.style_count,1);
 assert.equal(row.humour,null); assert.equal(row.humour_count,0);
 await assert.rejects(db.prepare('INSERT INTO qualifying_ratings(round_id,fighter_id,pun_quality) VALUES (?,?,?)').bind('a',2,101).run());
 } finally {await mf.dispose();}
});
