// Test-only retained-state preparation: real cow damage and legitimate retreat.
// Bread must already be natively banked; no HP, item, XP or position writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime');
const {default:World}=await at('engine/World');
const {default:NpcType}=await at('cache/config/NpcType');
const {default:ObjType}=await at('cache/config/ObjType');
const {default:InvType}=await at('cache/config/InvType');
const {Travel}=await at('hallumina/Travel');
const {joinPath}=await at('hallumina/GatheringTravel');
const {cowCircuit,combatTrainingPath,nearCombatGate,openPenGate}=await at('hallumina/CombatTravel');
const {Retreat}=await at('hallumina/CombatRecovery');
const {attackMonster,unclaimed}=await at('hallumina/CombatTargets');
const {cancelAction}=await at('hallumina/NativeActions');
const entered=runtime.entered.bind(runtime);
runtime.entered=p=>{
 if(!runtime.manages(p))return;entered(p);const session=runtime.players.get(p),normal=session.controller;assert.equal(normal.activity,'combat');
 const bread=ObjType.getId('bread'),shrimp=ObjType.getId('shrimp');assert.equal(p.invTotal(InvType.getId('bank'),bread),1);assert.equal(p.invTotal(InvType.INV,shrimp),1);
 const budget=()=>normal.budget(),discover=()=>normal.discover(),travel=new Travel(budget,cowCircuit.permitted);
 let route=combatTrainingPath(p,cowCircuit),phase='travel',target,retreat,next=0,done=false,started=0;const history=[];
 const controller={activity:'combat',state:'TRAVEL_TO_MONSTER',stop(){cancelAction(p);},nativeDamage(player,damage){normal.nativeDamage(player,damage);if(damage>0){history.push({tick:World.currentTick,damage,hp:p.levels[3]});assert(history.length<=32);}},nativeScript:(...a)=>normal.nativeScript(...a),snapshot(){return {...normal.snapshot(p),state:this.state,injuryPreparation:{testOnly:true,done,phase,history,breadBanked:p.invTotal(InvType.getId('bank'),bread),carriedShrimp:p.invTotal(InvType.INV,shrimp)}};},tick(player,tick){
  assert(p.levels[3]>0&&normal.metrics.deaths===0,'Native preparation encounter was lethal; preserve the failure');
  assert.equal(p.invTotal(InvType.INV,shrimp),1);assert.equal(p.invTotal(InvType.getId('bank'),bread),1);
  if(done)return;if(tick<next||p.delayed||p.protect||p.activeScript)return;
  if(phase==='fight'&&p.levels[3]<=6){cancelAction(p);travel.cancel();retreat=new Retreat(p,cowCircuit,target,tick,budget,discover);phase='retreat';this.state='RETREAT';}
  if(phase==='retreat'){
   const result=retreat.tick(tick);assert.notEqual(result,'REFUGE_UNREACHABLE');if(result==='complete'){route=joinPath(p,[...cowCircuit.entry].reverse());phase='return';this.state='TRAVEL_TO_MONSTER';}return;
  }
  if(route.length){if(nearCombatGate(p,cowCircuit)&&discover()&&budget()&&openPenGate(p,cowCircuit)){travel.cancel();next=tick+3;return;}const result=travel.tick(p,tick,route[0]);assert.notEqual(result,'failed','Native injury preparation route failed');if(result==='arrived')route.shift();return;}
  if(phase==='return'){assert(p.levels[3]<9,'Natural regeneration removed the required injury; preserve this precondition failure');assert(normal.metrics.damageReceived>0);done=true;phase='complete';this.state='ACTIVITY_WAITING';cancelAction(p);return;}
  if(phase==='fight'&&(!target.isActive||target.levels[3]===0)){target=undefined;phase='travel';next=tick+10;return;}
  if(phase==='travel'){
   target=[...World.npcs].filter(n=>n.isActive&&n.levels[3]>0&&NpcType.get(n.type).debugname==='cow'&&unclaimed(p,n)&&Math.max(Math.abs(n.x-3253),Math.abs(n.z-3266))<=5).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];if(!target)return;
   if(!discover()||!budget())return;const t={entity:target,uid:target.uid,type:target.type,selectedAt:tick,heroPoints:0,lastProgress:tick};if(!attackMonster(p,t,cowCircuit)){target=undefined;next=tick+3;return;}phase='fight';started=tick;this.state='FIGHTING';return;
  }
  assert(tick-started<400,'No required real cow injury before native deadline');
 }};session.controller=controller;
};
await import('../../hallumina/gameplay-entry.mjs');
