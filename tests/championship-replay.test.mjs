import test from 'node:test';
import assert from 'node:assert/strict';
import {replay,publicReplay,auditEvents,storedReplay} from '../championship-replay.js';
import {standings,battleQuery} from '../standings.js';
import {chromium} from 'playwright';
import {startWorker,basic} from './local-worker.mjs';
const day='2026-12-01';
const event=(seq,code,judge_id,action='add',winner='A',revision=1,kind='vote')=>({seq,code,judge_id,action,winner,revision,kind,red:'A',white:'B',created_at:day+'T10:'+String(seq).padStart(2,'0')+':00.000Z',detail:'SECRET'});
test('weighted edits, removal, restore, moderation and simultaneous events',()=>{
 const events=[event(1,'private-code','judge-a'),event(2,'private-code','judge-b','add','B'),event(3,'private-code','judge-a','edit','B',2),event(4,'private-code','judge-b','remove','B',2),event(5,'private-code','judge-b','restore','A',3),event(6,'private-code','judge-a','exclude',null,2,'moderation'),event(7,'private-code','judge-a','reinstate',null,2,'moderation')];
 const f=replay(events);
 assert.deepEqual(f.map(x=>x.weights[0].red_weight),[1,.5,0,0,.5,1,.5]);
 assert.deepEqual(f.at(-1).ratings.map(({rank,...r})=>r),standings([{code:'private-code',red:'A',white:'B',red_votes:1,white_votes:1}]));
 events[1].created_at=events[0].created_at;
 assert.equal(replay(events).length,7);
 assert.equal(replay(events)[0].time,replay(events)[1].time);
 assert.deepEqual(replay(events).map(f=>f.eventNumber),[1,2,3,4,5,6,7]);
});
test('public release strips every identifier and exact detail, delayed and thresholded',()=>{
 const events=Array.from({length:40},(_,i)=>({...event(i+1,'SECRET_CODE_'+i,'SECRET_JUDGE_'+i),red:'SECRET_FIGHTER_'+i%20,white:'SECRET_FIGHTER_'+(i+1)%20,winner:'SECRET_FIGHTER_'+i%20}));
 assert.deepEqual(publicReplay(events,Date.parse('2026-12-03T23:59:59Z')),[]);
 assert.deepEqual(publicReplay(events.slice(0,19),Date.parse('2026-12-05')),[]);
 const result=publicReplay(events,Date.parse('2026-12-05'));
 assert.equal(result.length,1);
 assert.deepEqual(Object.keys(result[0]),['day','lower','middle','upper']);
 assert.doesNotMatch(JSON.stringify(result),/SECRET/);
});
test('D1 replay agrees with live scoring and admin route rejects unauthenticated requests',async()=>{
 const {worker,db,base}=await startWorker({});
 try{
 await db.prepare("INSERT INTO registered_fights(fight_code,red_fighter,white_fighter) VALUES ('SECRET_CODE','Alan Star','Billie Pieper')").run();
 await db.prepare("INSERT INTO battle_pairs VALUES ('SECRET_CODE','Alan Star','Billie Pieper')").run();
 await db.prepare("INSERT INTO judge_events(operation_id,code,judge_id,revision,action,winner,created_at) VALUES ('op','SECRET_CODE','SECRET_JUDGE',1,'add','Alan Star','2026-12-01T10:00:00.000Z')").run();
 const f=replay(await auditEvents(db)).at(-1);
 assert.deepEqual(f.ratings.map(({rank,...r})=>r),standings((await db.prepare(battleQuery()).all()).results));
 const [firstRead,secondRead]=await Promise.all([storedReplay(db),storedReplay(db)]);
 assert.deepEqual(firstRead,secondRead);
 const saved=await db.prepare('SELECT ratings FROM btl_history').first();
 assert.deepEqual(JSON.parse(saved.ratings),f.ratings);
 await db.prepare("INSERT INTO judge_events(operation_id,code,judge_id,revision,action,winner) VALUES ('edit','SECRET_CODE','SECRET_JUDGE',2,'edit','Billie Pieper')").run();
 await db.prepare("INSERT INTO integrity_actions(scope,code,judge_id,revision,action,reason,batch_id) VALUES ('official','SECRET_CODE','SECRET_JUDGE',2,'exclude','test','batch')").run();
 const refreshed=await storedReplay(db);
 assert.deepEqual(refreshed.map(frame=>frame.ratings[0]?.name),['Alan Star','Billie Pieper',undefined]);
 assert.deepEqual(refreshed,await storedReplay(db));
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM btl_history WHERE ratings IS NOT NULL').first()).n,3);
 const pub=await fetch(base+'/championship-preview/?scope=official&admin=true');
 assert.equal(pub.status,200);
 assert.doesNotMatch(await pub.text(),/SECRET_CODE|SECRET_JUDGE/);
 assert.equal((await fetch(base+'/admin/championship-preview')).status,401);
 const admin=await fetch(base+'/admin/championship-preview',{headers:{Authorization:basic}});
 assert.equal(admin.status,200);
 const adminHtml=await admin.text();
 assert.match(adminHtml,/SECRET_CODE/);
 const script=adminHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
 assert.doesNotThrow(()=>new Function(script));
 if(process.env.PVP_CHROME){
   const browser=await chromium.launch({executablePath:process.env.PVP_CHROME,headless:true});
   try{
     const page=await browser.newPage({httpCredentials:{username:'admin',password:'local-only-test-password-123'}});
     const errors=[];page.on('pageerror',e=>errors.push(e.message));
     await page.goto(base+'/admin/championship-replay');
     await page.locator('#details table').first().waitFor({timeout:5000});
     assert.deepEqual(errors,[]);
     assert.match(await page.locator('#details').innerText(),/exclude/);
     assert.ok(await page.locator('#chart').evaluate(el=>el.clientHeight>=460));
     assert.equal(await page.locator('#chart image').count(),2);
     const portraitURL=await page.locator('#chart image').first().getAttribute('href');
     assert.equal((await page.request.get(base+portraitURL)).status(),200);
     await page.locator('#speed').selectOption('.5');
     await page.locator('#play').click();
     await page.locator('#speed').selectOption('2');
     await page.waitForFunction(()=>Number(document.querySelector('#position').value)>0);
     await page.locator('#play').click();
     assert.equal(await page.locator('#play').innerText(),'Play');
     const progress=await page.locator('#position').evaluate(el=>Number(el.value)/Number(el.max));
     assert.ok(progress>0&&progress<0.1);
     await page.locator('#next').click();
     assert.match(await page.locator('#stamp').innerText(),/Action 2/);
     await page.goto(base+'/championship-preview/');
     assert.equal(await page.getByRole('link',{name:'ENTER THE ARENA →'}).getAttribute('href'),'/arena/');
   }finally{await browser.close()}
 }
 }finally{await worker.dispose()}
});
