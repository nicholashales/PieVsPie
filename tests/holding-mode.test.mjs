import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';
const env={SITE_MODE:'holding',DB:{prepare(){throw Error('Public requests must not touch private DB')}},ADMIN_RATE_LIMITER:{limit:async()=>({success:true})},ADMIN_PASSWORD:'fixture-admin-password-123456'};
const request=(path,method='GET')=>new Request('https://example.test'+path,{method});
test('holding mode redirects homepage, qualifying and printed QR arena to no-store holding page',async()=>{
 for(const path of ['/','/qualifying/','/arena/?code=0000&red=1&white=2','/rules','/arena/index.html','/test']){
  const r=await worker.fetch(request(path),env);assert.equal(r.status,302);assert.equal(r.headers.get('Location'),'/coming-soon/');assert.equal(r.headers.get('Cache-Control'),'no-store');
 }
 const r=await worker.fetch(request('/coming-soon/'),env);assert.equal(r.status,200);assert.match(await r.text(),/Coming soon/);assert.equal(r.headers.get('Cache-Control'),'no-store');
});
test('all public voting GETs and POSTs blocked while holding',async()=>{
 for(const path of ['/api/qualifying','/api/battle','/api/results','/api/test-count']){
  for(const m of ['GET','POST']){let r=await worker.fetch(request(path,m),env);assert.equal(r.status,503);}
 }
});
test('admin authentication remains enabled',async()=>{
 const r=await worker.fetch(request('/admin/inventory'),env);assert.equal(r.status,401);
});
test('qualifying and competition routing still available when explicitly selected',async()=>{
 const q=await worker.fetch(request('/'),{...env,SITE_MODE:'qualifying'});assert.equal(q.status,302);assert.match(q.headers.get('Location'),/qualifying/);
 const c=await worker.fetch(request('/'),{...env,SITE_MODE:'competition'});assert.equal(c.status,302);assert.match(c.headers.get('Location'),/arena/);
});
