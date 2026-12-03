import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {Parser,tokens,sections} from './lib/npc-drop-analysis.mjs';
const x=JSON.parse(fs.readFileSync(new URL('../hallumina/playerbots/autonomous/npc-drop-index.json',import.meta.url)));
const rows=(npc,item)=>x.entries.filter(e=>e.npc===npc&&e.item===item&&e.confidence==='structured_exact');
const near=(actual,expected)=>assert(Math.abs(actual-expected)<1e-12,`${actual} != ${expected}`);
const mean=(npc,item,members=true)=>rows(npc,item).filter(e=>e.conditions.every(c=>c==='map_members='+members)).reduce((s,e)=>s+e.expectedQuantityPerKill,0);
test('pinned native IDs and type/category/global dispatch',()=>{
 assert.equal(x.contentCommit,'a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe');assert.equal(x.statistics.npcDefinitions,1596);assert.equal(x.statistics.deathEntryPoints,234);assert.equal(x.statistics.missingMappings,0);
 for(const [npc,entry]of [['chicken','ai_queue3,_chicken'],['cow','ai_queue3,_cow'],['man','ai_queue3,_citizen'],['chaos_druid','ai_queue3,chaos_druid']])assert.equal(x.mappings.find(m=>m.npc===npc).handler.entryPoint,entry);
 const ids=new Map(fs.readFileSync(new URL('../content/pack/obj.pack',import.meta.url),'utf8').trim().split('\n').map(s=>s.split('=').reverse()));
 for(const r of rows('chicken','feather'))assert.equal(r.itemId,Number(ids.get('feather')));
});
test('independent arithmetic oracle for ordered chicken branches and cow guarantees',()=>{
 const feather=rows('chicken','feather');assert.equal(feather.length,2);near(feather.reduce((s,r)=>s+r.probability,0),1/2);near(mean('chicken','feather'),5);assert.deepEqual(feather.map(r=>r.quantity.minimum).sort((a,b)=>a-b),[5,15]);near(mean('cow','cow_hide'),1);near(mean('cow','raw_beef'),1);near(mean('chicken','bones'),1);
});
test('shared herb distribution and two independent druid rolls retain member/free differences',()=>{
 near(mean('man','unidentified_guam'),23/512);near(mean('chaos_druid','unidentified_guam'),57/512);assert.equal(rows('chaos_druid','unidentified_guam').length,3);assert.equal(x.entries.filter(e=>e.npc==='man'&&e.item==='unidentified_guam').length,1,'Resolved helper must not also appear as an unknown duplicate');assert.equal(mean('man','unidentified_guam',false),0);assert(!x.entries.some(e=>e.npc==='man'&&e.item==='guam_leaf'));
 const shared=fs.readFileSync(new URL('../content/scripts/drop tables/scripts/shared_droptables.rs2',import.meta.url),'utf8');assert(shared.includes('return (coins, 10)'));
});
test('quest/inventory predicates and unresolved rates are never assigned unconditional scores',()=>{
 const tail=x.entries.filter(r=>r.npc==='rat'&&r.item==='rats_tail');assert(tail.some(r=>r.classification==='CONDITIONAL'&&r.probability===null&&r.conditions.join().includes('%hetty')&&r.conditions.join().includes('bank')));
 const mould=x.entries.filter(r=>r.npc==='chaos_druid'&&r.item==='unholy_symbol_mould');assert(mould.some(r=>r.probability===null&&r.conditions.join().includes('%itgronigen')));
 assert(x.unresolved.length>0&&x.parseFailures.length>0);for(const r of x.entries.filter(r=>r.confidence==='possible')){assert.equal(r.probability,null);assert.equal(r.expectedQuantityPerKill,null);}
});
test('lexer and restricted AST preserve comments, quoted delimiters, ordered branches and digit-leading item names',()=>{
 assert.deepEqual(tokens('/* if(x) */ obj_add(npc_coord, 4dose2attack, 1, 200); // x'),['obj_add','(','npc_coord',',','4dose2attack',',','1',',','200',')',';']);
 const ast=new Parser('if($r<32){return(15);}else if($r<64){return(5);}').parse();assert.equal(ast[0].kind,'if');assert.equal(ast[0].no.kind,'if');assert.equal(sections('[proc,a]()() mes("[not,a] // text");','fixture').length,1);
 assert.throws(()=>new Parser('if(x){obj_add(').parse());
});
