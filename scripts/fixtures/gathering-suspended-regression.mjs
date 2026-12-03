// Synthetic in-memory regression for native result attribution, never saved.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:ScriptState}=await at('engine/script/ScriptState');
const {Gathering}=await at('hallumina/Gathering'),{miningMethod}=await at('hallumina/Mining');
World.reload();World.gameMap.init();
const p=new Player('pendingmodel',1n,1n);p.x=2977;p.z=3247;p.level=0;p.levels[3]=10;
const c=new Gathering(p,{...miningMethod(),valid:()=>false},{bankWhenFull:true},()=>false,()=>false,()=>{},()=>0,100);
const target={entity:{},key:'synthetic-depleted-rock',type:2090,x:p.x,z:p.z+1,level:0,requiredLevel:1};
c.target=target;
p.activeScript={execution:ScriptState.SUSPENDED};p.protect=true;
c.tick(p,101);assert.equal(c.target,target,'Pending protected action lost its attribution context');
// Model the ore/XP delivered by the already suspended native script. This is
// explicitly a synthetic test, not authenticated progression or a native roll.
p.activeScript=null;p.protect=false;p.invAdd(Inv.INV,Obj.getId('copper_ore'),1);p.stats[14]+=175;
c.tick(p,102);assert.notEqual(c.reason,'INVENTORY_CHANGED');assert.equal(c.metrics.itemsCollected.copper_ore,1);assert.equal(c.metrics.xpTenthsEarned,175);assert.equal(c.target,undefined);assert.equal(c.metrics.depletions,1);
// An unexplained gain with no pending action must still be refused, even if XP
// also changes. Neither matching XP nor a recently completed action is a bypass.
p.invAdd(Inv.INV,Obj.getId('copper_ore'),1);p.stats[14]+=175;c.tick(p,103);assert.equal(c.reason,'INVENTORY_CHANGED');
console.log('HALLUMINA_SUSPENDED_GATHERING='+JSON.stringify({result:'PASS',synthetic:true,pendingProtectedResultRetained:true,invalidTargetCancelledAfterResult:true,unexplainedGainStillRefused:true}));process.exit(0);
