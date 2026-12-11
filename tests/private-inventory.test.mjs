import test from 'node:test';
import assert from 'node:assert/strict';
import {admin} from '../admin.js';
const password='synthetic-password-for-tests-only';
const auth='Basic '+btoa('admin:'+password);
function setup(rows=[{fighter_id:1,product_name:'Synthetic <Pie> & Co',quantity:8,pies_per_pack:6,regular_pack_price:4,allergens:'Wheat & <milk>',ingredient_source:'https://example.com/source',verification_notes:'Check packaging',website:'https://example.com/pie?q=a&b=c'}]) {
 let reads=0;
 const env={ADMIN_PASSWORD:password,ADMIN_RATE_LIMITER:{limit:async()=>({success:true})},DB:{prepare(sql){assert.equal(sql,'SELECT fighter_id, product_name, quantity, website, pies_per_pack, regular_pack_price, regular_price_per_pie, offer_pack_price, offer_price_per_pie, vegetarian, vegan, allergens, warnings, ingredients, ingredient_source, price_source, verification_notes FROM private_pie_assignments ORDER BY inventory_order');reads++;return {all:async()=>({results:rows})}}}};
 return {env,reads:()=>reads};
}
const request=(path,authorization,method='GET')=>new Request('https://example.test'+path,{method,headers:authorization?{Authorization:authorization}:{}});
test('private inventory and variants require admin auth before DB read',async()=>{
 const {env,reads}=setup();
 for (const path of ['/admin/inventory','/admin/inventory/','/admin/inventory.csv']) {
  let res=await admin(request(path),env);assert.equal(res.status,401);assert.equal(res.headers.get('Cache-Control'),'no-store');assert.doesNotMatch(await res.text(),/Synthetic/);
 }
 assert.equal(reads(),0);
 let res=await admin(request('/admin/inventory','Basic '+btoa('admin:incorrect')),env);assert.equal(res.status,401);assert.equal(reads(),0);
});
test('authenticated page shows private inventory, real totals, escaped values, safe links',async()=>{
 const {env,reads}=setup();
 const res=await admin(request('/admin/inventory',auth),env);
 assert.equal(res.status,200);assert.equal(reads(),1);
 assert.equal(res.headers.get('Cache-Control'),'no-store');assert.equal(res.headers.get('Referrer-Policy'),'no-referrer');
 assert.match(res.headers.get('X-Robots-Tag'),/noindex/);assert.match(res.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
 const body=await res.text();assert.match(body,/£4\.00/);assert.match(body,/Wheat &amp; &lt;milk&gt;/);assert.match(body,/Check packaging/);assert.match(body,/https:\/\/example.com\/source/);assert.match(body,/Synthetic &lt;Pie&gt; &amp; Co/);assert.match(body,/Alan Star/);assert.match(body,/https:\/\/example.com\/pie\?q=a&amp;b=c/);assert.match(body,/noopener noreferrer/);assert.match(body,/<strong>8<\/strong>Pies/);assert.match(body,/<strong>4<\/strong>Potential Mince Meets/);
});
test('CSV, writes and an unsafe external URL do not create alternative data leaks',async()=>{
 const {env,reads}=setup([{fighter_id:1,product_name:'Synthetic',quantity:0,website:'javascript:alert(1)'}]);
 assert.equal((await admin(request('/admin/inventory.csv',auth),env)).status,404);
 assert.equal((await admin(request('/admin/inventory',auth,'POST'),env)).status,405);assert.equal(reads(),0);
 const res=await admin(request('/admin/inventory/',auth),env);assert.equal(res.status,200);assert.doesNotMatch(await res.text(),/href="javascript:/);
});
test('disabled admin credentials fail closed',async()=>{
 const {env,reads}=setup();delete env.ADMIN_PASSWORD;
 assert.equal((await admin(request('/admin/inventory',auth),env)).status,503);assert.equal(reads(),0);
});
