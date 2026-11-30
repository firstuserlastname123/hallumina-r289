// Milestone-only fixture in a fresh authenticated runtime. Movement and inputs
// are native; no item, XP, position, clock or NPC state is injected.
import {isMainThread} from 'node:worker_threads';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
if (isMainThread) {
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime');
const {default:World}=await at('engine/World');
const {default:NpcType}=await at('cache/config/NpcType');
const {default:InvType}=await at('cache/config/InvType');
const {default:ObjType}=await at('cache/config/ObjType');
const {default:SeqType}=await at('cache/config/SeqType');
const {default:ParamType}=await at('cache/config/ParamType');
const {findPath}=await at('engine/GameMap');
const {CoordGrid}=await at('engine/CoordGrid');
const {npcAction,locationAction,cancelAction,acknowledgeWoodcuttingLevel}=await at('hallumina/NativeActions');
const {nearbyLocations}=await at('hallumina/Resources');
const {safeTile}=await at('hallumina/Safety');
const {default:LocType}=await at('cache/config/LocType');
const entered=runtime.entered.bind(runtime);
runtime.entered=player=>{
 entered(player);
 const skill=process.env.HALLUMINA_GATHERING_MILESTONE;
 assert(['fishing','mining'].includes(skill));
 const stat=skill==='fishing'?10:14,product=ObjType.getId(skill==='fishing'?'raw_shrimp':'copper_ore');
 const initial=player.stats[stat],count=player.invTotal(InvType.INV,product);
 const route=[...[{x:3223,z:3237},{x:3201,z:3237},{x:3184,z:3236},{x:3163,z:3238},{x:3142,z:3238},{x:3142,z:3264},{x:3118,z:3264},{x:3100,z:3264}],...(skill==='fishing'?[{x:3095,z:3250},{x:3095,z:3240},{x:3095,z:3225},{x:3090,z:3225}]:[{x:3076,z:3260},{x:3054,z:3260},{x:3032,z:3255},{x:3010,z:3250},{x:2988,z:3250},{x:2980,z:3245}])];
 const nearest=route.reduce((best,t,i)=>Math.max(Math.abs(player.x-t.x),Math.abs(player.z-t.z))<Math.max(Math.abs(player.x-route[best].x),Math.abs(player.z-route[best].z))?i:best,0);route.splice(0,nearest);
 if(skill==='mining' && player.x>=3080 && player.x<=3095 && player.z<3240)route.unshift({x:3095,z:3225},{x:3095,z:3240},{x:3095,z:3250});
 let target,requested=false,animation=false,moves=0,last='',done=false,deadline=0;
 const expectedAnimation=skill==='fishing'?SeqType.getId('human_smallnet'):ObjType.get(ObjType.getId('bronze_pickaxe')).params.get(ParamType.getId('mining_animation'));
 const animations=new Set();
 const scripts=new Set();
 const controller={activity:skill,state:'TRAVEL_TO_RESOURCE',nativeScript(name,aborted){assert(!aborted,`Native script aborted ${name}`);scripts.add(name);if(player.animId>=0)animations.add(player.animId);animation ||= player.animId===expectedAnimation;},snapshot(){return {activity:skill,state:this.state,xpTenths:player.stats[stat],metrics:{xpTenthsEarned:player.stats[stat]-initial},milestone:{done,animation,expectedAnimation,animations:[...animations],moves,items:player.invTotal(InvType.INV,product)-count,scripts:[...scripts]}};},stop(){cancelAction(player);},tick(p,tick){
  const pos=`${p.x},${p.z}`;if(pos!==last){moves++;last=pos;}
  animation ||= p.animId>=0;
  if(done)return;
  if(p.stats[stat]>initial){assert.equal(p.stats[stat]-initial,skill==='fishing'?100:175);assert.equal(p.invTotal(InvType.INV,product)-count,1);assert(animation&&moves>1);assert(scripts.has(skill==='fishing'?'[opnpc1,_saltfish]':'[oploc1,_mining_rock_normal]'));done=true;cancelAction(p);this.state='ACTIVITY_WAITING';console.log(JSON.stringify({event:'authenticated_native_milestone',...this.snapshot()}));return;}
  if(acknowledgeWoodcuttingLevel(p)||!p.canAccess()||p.activeScript)return;
  if(route.length){const point=route[0];if(p.x===point.x&&p.z===point.z){route.shift();deadline=0;return;}if(p.hasWaypoints())return;const path=findPath(p.level,p.x,p.z,point.x,point.z);const end=path.length?CoordGrid.unpackCoord(path[path.length-1]):null;assert(end&&end.x===point.x&&end.z===point.z,`Milestone route unreachable ${JSON.stringify(point)}`);let previous=p;for(const packed of path){const next=CoordGrid.unpackCoord(packed);let x=previous.x,z=previous.z;while(x!==next.x||z!==next.z){x+=Math.sign(next.x-x);z+=Math.sign(next.z-z);assert(safeTile({x,z,level:p.level},p),'Unsafe milestone route');}previous=next;}p.clearPendingAction();p.run=0;p.queueWaypoints(path);return;}
  if(requested&&(p.target||p.hasWaypoints()))return;
  if(tick<deadline)return;
  target=skill==='fishing'?[...World.npcs].find(n=>n.isActive&&NpcType.get(n.type).debugname==='0_48_50_saltfish'&&n.z<=3228):nearbyLocations(2970,2980,3240,3250).find(l=>LocType.get(l.type).debugname==='copperrock1'&&l.isValid());
  if(!target){deadline=tick+5;return;}
  requested=skill==='fishing'?npcAction(p,target,1):locationAction(p,target,1);deadline=tick+10;this.state='WAIT_FOR_NATIVE_ACTION';
 }};
 runtime.sessions.get(runtime.players.get(player).id).controller=controller;
};

}
