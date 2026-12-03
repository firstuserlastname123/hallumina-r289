// Synthetic native-model test only. No authenticated progression or saved edits.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Var}=await at('cache/config/VarPlayerType'),{default:GroundObj}=await at('engine/entity/Obj');
const {Combat}=await at('hallumina/Combat'),{validateActivities}=await at('hallumina/ActivityConfig'),{ResourceGoals}=await at('hallumina/ResourceGoals'),{Looting}=await at('hallumina/Looting');
World.reload();World.gameMap.init();World.currentTick=100;
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'committed-loot-')),store=new ResourceGoals(directory),id=randomUUID();
try{
 const record={schemaVersion:1,revision:0,enabled:true,goals:[{id:'feathers',item:'feather',targetQuantity:5,priority:1,countEquipment:false,state:'pending'}],reservations:[]};store.write(id,record,null);
 const p=new Player('committed',4n,4n);p.x=3188;p.z=3277;p.level=0;p.members=true;p.baseLevels[0]=p.baseLevels[1]=p.baseLevels[2]=1;p.baseLevels[3]=p.levels[3]=10;p.vars[Var.getId('damagetype')]=2;p.vars[Var.getId('autocast_spell')]=-1;p.invAdd(Inv.INV,Obj.getId('shrimp'),2);
 const c=new Combat(p,validateActivities({}).combat,()=>true,()=>true,()=>{},()=>0,100,{id,record,store,secondaryLoot:'none'});
 c.tick(p,101);assert(c.target,'Native bounded target not selected');const policy=c.target.lootPolicy;assert(policy?.allowedIds.includes(Obj.getId('feather')),'Committed encounter did not retain its resource loot policy');
 p.invDel(Inv.INV,Obj.getId('shrimp'),1);c.resources.refresh(p,132,c.circuit,2);
 assert.equal(c.resources.plan,undefined,'Insufficient food must still block another fight');assert(c.resources.candidates.some(v=>v.reasons.includes('INSUFFICIENT_FOOD')));assert.deepEqual(c.target.lootPolicy,policy);
 World.currentTick=132;const drop=new GroundObj(0,p.x,p.z,2,Obj.getId('feather'),5);World.addObj(drop,p.hash64,200);
 const metrics={dropsObserved:0,pickupAttempts:0,successfulPickups:0,itemsCollected:{},lootDisappeared:0,bonesBuried:0,failedInteractions:0};
 const looter=new Looting({x:p.x,z:p.z,level:0},132,false,false,c.circuit.permitted,()=>false,()=>true,metrics,()=>{},policy);assert.equal(looter.tick(p,132),'working');assert.equal(metrics.dropsObserved,1,'Legitimate private drop must remain eligible with low food');assert.equal(metrics.pickupAttempts,0,'No synthetic input is authorized in this test');
 console.log('HALLUMINA_COMMITTED_LOOT='+JSON.stringify({result:'PASS',synthetic:true,committedPolicyRetained:true,insufficientFoodStillBlocksNewFight:true,privateDropStillEligible:true}));
}finally{fs.rmSync(directory,{recursive:true,force:true});}process.exit(0);
