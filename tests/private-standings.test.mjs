import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { admin } from '../admin.js';
import worker from '../worker.js';

const password = 'synthetic-password-for-tests-only';
const auth = 'Basic ' + btoa('admin:' + password);
function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE registered_fights(fight_code TEXT, red_fighter TEXT, white_fighter TEXT);
    CREATE TABLE mince_meet_security(fight_code TEXT, red_id INT, white_id INT);
    CREATE TABLE private_pie_assignments(fighter_id INT PRIMARY KEY, product_name TEXT);
    CREATE TABLE battle_pairs(code TEXT, red TEXT, white TEXT);
    CREATE TABLE counted_judges(code TEXT, winner TEXT, action TEXT);
    INSERT INTO registered_fights VALUES ('LIVE-1','C3-Pie0','Tom Crust'),('LIVE-2','A former fighter name','C3-Pie0'),('LIVE-3','Alan Star','Tom Crust');
    INSERT INTO mince_meet_security VALUES ('LIVE-1',4,38),('LIVE-2',44,4),('LIVE-3',1,38);
    INSERT INTO private_pie_assignments VALUES (4,'Synthetic <Pie> & Co'),(38,'Synthetic second'),(44,'Synthetic former alias');
    INSERT INTO battle_pairs VALUES ('DEMO-1','C3-Pie0','Tom Crust');
    INSERT INTO counted_judges VALUES ('LIVE-1','C3-Pie0','vote'),('LIVE-2','A former fighter name','vote'),('LIVE-3','Tom Crust','vote'),('DEMO-1','C3-Pie0','vote');
  `);
  const reads = [];
  const env = {ADMIN_PASSWORD:password, ADMIN_RATE_LIMITER:{limit:async()=>({success:true})}, ENABLE_PRACTICE:'true', DB:{prepare(sql){reads.push(sql);return {all:async()=>({results:db.prepare(sql).all()})}}}};
  return {env,db,reads};
}
const req = (path, authorization=auth, method='GET') => new Request('https://example.test'+path,{method,headers:authorization?{Authorization:authorization}:{}});

test('official admin standings display the product beside the correct fighter; scores and CSV are unchanged', async () => {
  const {env,reads,db} = fixture();
  try {
    const csvBefore = await (await admin(req('/admin/standings.csv'),env)).text();
    assert.doesNotMatch(csvBefore,/Synthetic|product_name/);
    const res = await admin(req('/admin/standings'),env);
    assert.equal(res.status,200);
    assert.equal(res.headers.get('Cache-Control'),'no-store');
    assert.equal(res.headers.get('Referrer-Policy'),'no-referrer');
    assert.match(res.headers.get('X-Robots-Tag'),/noindex/);
    const page = await res.text();
    assert.match(page,/TOP SECRET/);
    assert.match(page,/<th scope="col">Actual pie<\/th>/);
    assert.match(page,/<td>C3-Pie0<\/td><td>Synthetic &lt;Pie&gt; &amp; Co<\/td>/);
    assert.match(page,/<td>Tom Crust<\/td><td>Synthetic second<\/td>/);
    assert.match(page,/<td>A former fighter name<\/td><td>Synthetic former alias<\/td>/);
    assert.match(page,/<td>Alan Star<\/td><td>Not assigned \/ unverified<\/td>/);
    assert.equal(await (await admin(req('/admin/standings.csv'),env)).text(),csvBefore);
    assert.equal(reads.filter(x=>x.includes('private_pie_assignments')).length,1);
  } finally {db.close();}
});

test('unauthenticated requests fail closed; demo, CSV and weights never read or reveal products', async () => {
  const {env,reads,db} = fixture();
  try {
    for(const path of ['/admin/standings','/admin/standings.csv','/admin/standings?scope=demo']){
      for(const authorization of ['', 'Basic '+btoa('admin:wrong')]){
        const res=await worker.fetch(req(path,authorization),env);
        assert.equal(res.status,401);assert.doesNotMatch(await res.text(),/Synthetic/);
      }
    }
    assert.equal(reads.length,0);
    for(const path of ['/admin/standings?scope=demo','/admin/standings.csv','/admin/weights','/admin/weights.csv']){
      const res=await admin(req(path),env);
      assert.equal(res.status,200);assert.doesNotMatch(await res.text(),/Synthetic|Actual pie/);
    }
    assert.ok(reads.every(x=>!x.includes('private_pie_assignments')));
    assert.equal((await admin(req('/admin/standings',auth,'POST'),env)).status,405);
  } finally {db.close();}
});

test('conflicting registrations do not show any product for that fighter', async () => {
  const {env,db} = fixture();
  try {
    db.exec("INSERT INTO registered_fights VALUES ('LIVE-4','C3-Pie0','Tom Crust'); INSERT INTO mince_meet_security VALUES ('LIVE-4',44,38)");
    const res=await admin(req('/admin/standings'),env);
    assert.match(await res.text(),/<td>C3-Pie0<\/td><td>Not assigned \/ unverified<\/td>/);
  } finally {db.close();}
});
