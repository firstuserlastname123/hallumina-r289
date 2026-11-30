// Manual acceptance preparation only: bank the character's EXISTING bread using
// native movement and public bank actions. No food, item, XP or position grants.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime');
const {Banking}=await at('hallumina/Banking');
const {Travel}=await at('hallumina/Travel');
const {combatCircuit,combatBankPath,nearCombatGate,openPenGate}=await at('hallumina/CombatTravel');
const {cancelAction}=await at('hallumina/NativeActions');
const {nativeAttacker}=await at('hallumina/Safety');
const {default:InvType}=await at('cache/config/InvType');
const {default:ObjType}=await at('cache/config/ObjType');
const entered=runtime.entered.bind(runtime);
runtime.entered=p=>{
 if(!runtime.manages(p))return;entered(p);
 const session=runtime.players.get(p),normal=session.controller;
 assert.equal(normal.activity,'combat');
 const bread=ObjType.getId('bread'),shrimp=ObjType.getId('shrimp');
 assert(p.invTotal(InvType.INV,bread)>0&&p.invTotal(InvType.INV,shrimp)>0,'Preparation needs existing native starter bread and shrimp');
 const initialBread=p.invTotal(InvType.INV,bread),bankBread=p.invTotal(InvType.getId('bank'),bread),initialShrimp=p.invTotal(InvType.INV,shrimp);
 const circuit=combatCircuit(JSON.parse(fs.readFileSync('data/config/playerbot-activities.json')).combat.targets),budget=()=>normal.budget(),discover=()=>normal.discover();
 const travel=new Travel(budget,circuit.permitted),route=combatBankPath(p,circuit),events=[];
 let bank,next=0,done=false;
 const controller={activity:'combat',state:'TRAVEL_TO_BANK',nativeScript:(...args)=>normal.nativeScript(...args),nativeDamage:(...args)=>normal.nativeDamage(...args),stop(){cancelAction(p);},snapshot(){return {...normal.snapshot(p),state:this.state,preparation:{testOnly:true,done,breadBanked:p.invTotal(InvType.getId('bank'),bread)-bankBread,carriedBread:p.invTotal(InvType.INV,bread),carriedShrimp:p.invTotal(InvType.INV,shrimp),events}};},tick(player,tick){
  if(done)return;
  assert(!nativeAttacker(p),'Unexpected native threat during manual supply preparation');
  if(tick<next||p.delayed||p.protect||p.activeScript)return;
  if(route.length){
   if(nearCombatGate(p,circuit)&&discover()&&budget()&&openPenGate(p,circuit)){travel.cancel();next=tick+3;return;}
   const result=travel.tick(p,tick,route[0]);assert.notEqual(result,'failed','Preparation route unreachable');if(result==='arrived')route.shift();return;
  }
  bank??=new Banking(budget,discover,(name,extra)=>{if(events.length<16)events.push({name,...extra});},{resources:[bread],tools:()=>[],area:circuit.bankArea,permitted:circuit.permitted});
  this.state='DEPOSIT_ITEMS';const result=bank.tick(p,tick,false);
  assert(['working','complete'].includes(result),'Preparation bank failed: '+result);
  if(result==='complete'){assert.equal(p.invTotal(InvType.INV,bread),0);assert.equal(p.invTotal(InvType.getId('bank'),bread)-bankBread,initialBread);assert.equal(p.invTotal(InvType.INV,shrimp),initialShrimp);done=true;this.state='ACTIVITY_WAITING';}
 }};
 session.controller=controller;
};
await import('../../hallumina/gameplay-entry.mjs');
