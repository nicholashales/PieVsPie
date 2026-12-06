import test from 'node:test';import assert from 'node:assert/strict';
import {parseFightLink} from '../fight-link.mjs';
import worker from '../worker.js';
const synthetic='a'.repeat(32);const expected={code:'0007',qrLink:true,proof:{redId:4,whiteId:38,token:synthetic}};
test('long and compact URLs resolve to identical verification credentials',()=>{
 assert.deepEqual(parseFightLink('?code=0007&red=4&white=38','#token='+synthetic),expected);
 assert.deepEqual(parseFightLink('?m=0007&r=4&w=38','#t='+synthetic),expected);
 assert.deepEqual(parseFightLink('?code=0007',''),{code:'0007',qrLink:false,proof:null});
});
test('reject incomplete, duplicate or ambiguous QR fields',()=>{
 for(const [q,h] of [['?m=0007&r=4&w=38',''],['?m=0007&r=4&red=4&w=38','#t='+synthetic],['?m=0007&r=4&w=38','#t='+synthetic+'&token='+synthetic],['?m=0007&code=0008&r=4&w=38','#t='+synthetic]]) assert.equal(parseFightLink(q,h).proof,null);
});
test('short URL serves same arena in competition and remains closed during holding',async()=>{
 const request=new Request('https://example.test/m?m=0007&r=4&w=38');
 let calls=0;const assets={fetch:async req=>{calls++;assert.equal(new URL(req.url).pathname,'/arena/');return new Response('arena fixture')}};
 const r=await worker.fetch(request,{SITE_MODE:'competition',ASSETS:assets});assert.equal(r.status,200);assert.equal(await r.text(),'arena fixture');assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');
 const h=await worker.fetch(request,{SITE_MODE:'holding',ASSETS:assets});assert.equal(h.status,302);assert.equal(h.headers.get('Location'),'/coming-soon/');assert.equal(calls,1);
 const q=await worker.fetch(request,{SITE_MODE:'qualifying',ASSETS:assets});assert.equal(q.status,302);assert.match(q.headers.get('Location'),/qualifying/);
});

test('supports 16-character tokens and rejects all other non-legacy lengths',()=>{
 const token='a'.repeat(16);assert.deepEqual(parseFightLink('?m=0007&r=4&w=38','#t='+token),{...expected,proof:{...expected.proof,token}});
 for(const length of [0,15,17,31,33])assert.equal(parseFightLink('?m=0007&r=4&w=38','#t='+'a'.repeat(length)).proof,null);
});
