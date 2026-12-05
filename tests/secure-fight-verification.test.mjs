import test from 'node:test';
import assert from 'node:assert/strict';
import {battle} from '../battle.js';
const code='0000',token='a'.repeat(32); // synthetic fixture, not any event registration
const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),v=>v.toString(16).padStart(2,'0')).join('');
function setup({limited=false}={}){
 let reads=0;
 const env={BATTLE_RATE_LIMITER:{limit:async()=>({success:!limited})},DB:{prepare(sql){reads++;return {bind(value){return {
 first:async()=>sql.includes('mince_meet_security')?(value===code?{red_id:1,white_id:2,token_hash:digest}:null):{code,red:'Fixture Red',white:'Fixture White'},
 all:async()=>({results:[]})
 }}}}}};
 return {env,reads:()=>reads};
}
function post(env,verification,value=code){
 return battle(new Request('https://example.test/api/battle',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify({action:'verify',code:value,verification})}),env);
}
test('four-digit code-only GET denies before database lookup',async()=>{const {env,reads}=setup();let r=await battle(new Request('https://example.test/api/battle?code='+code),env);assert.equal(r.status,403);assert.equal(reads(),0)});
test('manual ordered pair or QR token validates with leading zero code',async()=>{const {env}=setup();for(const proof of [{redId:1,whiteId:2},{redId:1,whiteId:2,token}]){let r=await post(env,proof);assert.equal(r.status,200);let body=await r.json();assert.deepEqual(body.art,{red:1,white:2});assert.equal(body.pair.code,code)}});
test('invalid QR token, missing proof, malformed token, swapped corners and unknown code fail generically',async()=>{const {env}=setup();for(const proof of [undefined,{redId:2,whiteId:1},{redId:1,whiteId:2,token:'b'.repeat(32)},{redId:1,whiteId:2,token:null}]){let r=await post(env,proof);assert.equal(r.status,403);const body=await r.json();assert.ok(!body.pair)}assert.equal((await post(env,{redId:1,whiteId:2},'9999')).status,403)});
test('rate limit and missing binding fail closed',async()=>{const {env}=setup({limited:true});assert.equal((await post(env,{redId:1,whiteId:2})).status,429);delete env.BATTLE_RATE_LIMITER;assert.equal((await post(env,{redId:1,whiteId:2,token})).status,503)});
