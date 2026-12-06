import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {manualProof,syncDistinctChoices} from '../fighter-verification.mjs';
const candidates=[{name:'C3-Pie0',id:4},{name:'Cakey Rosberg',id:32},{name:'Bruno Marzipan',id:36}];
const select = value => ({value,options:['',...candidates.map(f=>f.name)].map(value=>({value,disabled:false}))});
const blocked=(control,name)=>control.options.find(o=>o.value===name).disabled;
test('one dropdown per corner and a single verification button linked to code form',()=>{
 const markup=readFileSync(new URL('../arena-preview.html',import.meta.url),'utf8');
 assert.equal((markup.match(/<select\b[^>]*id="(?:redFighter|whiteFighter)"/g)||[]).length,2);
 assert.doesNotMatch(markup,/id="verifyRed"|id="verifyWhite"/);
 assert.match(markup,/<button type="submit" form="loadBattle" id="verifyFight"/);
});
test('selection in either corner disables its option on the other, and re-enables old choices',()=>{
 const red=select('C3-Pie0'),white=select('');syncDistinctChoices(red,white,red);
 assert.equal(blocked(white,'C3-Pie0'),true);
 white.value='Cakey Rosberg';syncDistinctChoices(red,white,white);
 assert.equal(blocked(red,'Cakey Rosberg'),true);
 assert.equal(blocked(white,'C3-Pie0'),true);
 red.value='Bruno Marzipan';syncDistinctChoices(red,white,red);
 assert.equal(blocked(white,'C3-Pie0'),false);
 assert.equal(blocked(white,'Bruno Marzipan'),true);
});
test('duplicate selections are cleared in either direction; forged or unknown choices cannot produce a proof',()=>{
 const red=select('C3-Pie0'),white=select('C3-Pie0');
 syncDistinctChoices(red,white,white);assert.equal(white.value,'');assert.equal(red.value,'C3-Pie0');
 white.value=red.value='Cakey Rosberg';
 syncDistinctChoices(red,white,red);assert.equal(red.value,'');assert.equal(white.value,'Cakey Rosberg');
 assert.equal(manualProof('C3-Pie0','C3-Pie0',candidates),null);
 assert.equal(manualProof('C3-Pie0','',candidates),null);
 assert.equal(manualProof('C3-Pie0','Invalid Fighter',candidates),null);
 assert.deepEqual(manualProof('Cakey Rosberg','Bruno Marzipan',candidates),{redId:32,whiteId:36});
});
