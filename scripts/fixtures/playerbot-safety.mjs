// Captured login/save transport with native Players, routes, inventories and
// serialization. Combat variables and blocked/relocated positions are explicit
// in-memory fault setup; this does not claim an authenticated combat encounter.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=p=>import(pathToFileURL(`${process.cwd()}/src/${p}.ts`));
const {default:World}=await at('engine/World');const {default:Font}=await at('cache/config/FontType');
const {default:runtime}=await at('hallumina/PlayerbotRuntime');const {validateActivities}=await at('hallumina/ActivityConfig');
const {default:Packet}=await at('io/Packet');const {PlayerLoading}=await at('engine/entity/PlayerLoading');
const {default:Inv}=await at('cache/config/InvType');const {default:Obj}=await at('cache/config/ObjType');
const {default:Var}=await at('cache/config/VarPlayerType');const {default:NpcType}=await at('cache/config/NpcType');
const {nativeAttacker,safeTile}=await at('hallumina/Safety');const {Travel,approach}=await at('hallumina/Travel');
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});const bot=db.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY id LIMIT 1').get();db.close();
const original=fs.readFileSync(bot.save_ref),traffic=[],results=[];let clock=Date.now(),s,p;
function snapshot(player){return {xp:[...player.stats],levels:[...player.baseLevels],location:[player.x,player.z,player.level],inventories:[...player.invs].map(([id,inv])=>[id,inv.items.flatMap((item,slot)=>item?[{slot,id:item.id,count:item.count}]:[])]).filter(([,items])=>items.length).sort((a,b)=>a[0]-b[0]),permanent:[...player.vars.entries()].filter(([id])=>Var.get(id)?.scope===Var.SCOPE_PERM)};}
function admit(save=original){clock+=runtime.config.retryCooldownSeconds*1000+1;runtime.control({command:'activate',id:bot.id});s=runtime.sessions.get(bot.id);runtime.onMessage(World,{type:'headless_login',token:s.token,username:bot.username,reply:0,save,staffmodlevel:0,members:true});World.processLogins();p=s.player;assert(p?.isActive);return p;}
function tick(controller=true){World.currentTick++;clock+=600;if(controller)runtime.tick(World);World.processPlayers();World.processZones();World.processCleanup();}
function arrive(){const travel=new Travel(()=>true);for(const point of approach){let done=false;for(let i=0;i<120;i++){const result=travel.tick(p,World.currentTick,point);assert.notEqual(result,'failed');if(result==='arrived'){done=true;break;}tick(false);}assert(done);}s.controller.stop(p);}
function drain(){const expected=snapshot(p),token=s.token;runtime.control({command:'deactivate',id:bot.id});for(let i=0;i<30&&p.isActive;i++){tick();World.processLogouts();}assert(!p.isActive);const request=traffic.filter(m=>m.type==='player_logout'&&m.headlessSession===token).at(-1);assert(request?.save);const saved=Buffer.from(request.save);assert(PlayerLoading.verify(new Packet(saved)));const loaded=PlayerLoading.load(bot.username,new Packet(saved),null);const atSave=snapshot(p);assert.deepEqual(snapshot(loaded),atSave,'native serialization differs at the logout save boundary');
    // Pinned logout.rs2 legitimately writes last_logout and converts antifire's
    // map-clock deadline to dragonresist's remaining-duration representation.
    const logoutVars=new Set(['last_logout','dragonresist'].map(name=>Var.getId(name)));
    assert.deepEqual({...atSave,permanent:atSave.permanent.filter(([id])=>!logoutVars.has(id))},{...expected,permanent:expected.permanent.filter(([id])=>!logoutVars.has(id))},'progression changed while draining');
    assert.equal(p.vars[Var.getId('last_logout')],World.currentTick);World.onLoginMessage({type:'player_logout',username:bot.username,headlessSession:token,success:true});assert(!runtime.sessions.has(bot.id));loaded.cleanup();return saved;}
try{
    Font.load('data/pack');World.reload();World.gameMap.init();World.loginThread.postMessage=m=>traffic.push(m);
    runtime.world=World;runtime.ready=true;runtime.now=()=>clock;runtime.inventory=[bot];runtime.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:1}});
    const guard=Array.from(World.npcs).find(n=>NpcType.get(n.type).debugname==='jailguard');assert(guard);
    const signal=()=>{p.vars[Var.getId('lastcombat')]=World.currentTick;p.vars[Var.getId('aggressive_npc')]=guard.uid;};
    admit();arrive();p.teleJump(3103,3245,0);signal();assert.equal(nativeAttacker(p),guard);const before=snapshot(p);let moved=false;
    for(let i=0;i<120;i++){tick();moved ||= p.x!==before.location[0]||p.z!==before.location[1];if(s.controller.state==='ACTIVITY_WAITING')break;}
    assert(moved);assert.equal(s.controller.reason,'NATIVE_THREAT');assert(safeTile(p,p));assert.equal(s.controller.metrics.treesSelected,0);assert.deepEqual(snapshot(p).xp,before.xp);assert.deepEqual(snapshot(p).inventories,before.inventories);const refugeSave=drain();admit(refugeSave);assert(safeTile(p,p));assert.deepEqual(snapshot(p).xp,before.xp);assert.deepEqual(snapshot(p).inventories,before.inventories);drain();results.push('native combat variables stop resource requests; ordinary collision movement reaches a refuge and acknowledged logout preserves state');
    admit();arrive();assert.equal(new Travel(()=>true).tick(p,World.currentTick,{x:3120,z:3238,level:0},true),'failed');assert(!p.hasWaypoints());
    // This blocked approach requires the native route to move closer to a hunt
    // center. Seed only this fault fixture there; unsafe escape must be refused.
    p.teleJump(3104,3242,0);signal();for(let i=0;i<120;i++){tick();if(s.controller.state==='ACTIVITY_WAITING')break;}
    assert.equal(s.controller.reason,'REFUGE_UNREACHABLE');assert(!p.hasWaypoints());const refusedSave=drain();const refusedPosition=[p.x,p.z,p.level];admit(refusedSave);assert.deepEqual([p.x,p.z,p.level],refusedPosition);for(let i=0;i<120;i++){tick();if(s.controller.state==='ACTIVITY_WAITING')break;}assert.equal(s.controller.reason,'REFUGE_UNREACHABLE');drain();results.push('unsafe or blocked retreat is refused without teleport, item creation or resource requests');
    const missing=PlayerLoading.load(bot.username,new Packet(original),null);missing.invDel(Inv.INV,Obj.getId('bronze_axe'),1);missing.addXp(8,1000,false);missing.vars[Var.getId('cookquest')]=1;const postDeath=Buffer.from(missing.save());missing.cleanup();
    admit(postDeath);for(let i=0;i<25;i++)tick();assert.equal(s.controller.reason,'MISSING_TOOL');assert.equal(p.invTotal(Inv.INV,Obj.getId('bronze_axe')),0);const savedMissing=drain();admit(savedMissing);for(let i=0;i<25;i++)tick();assert.equal(s.controller.reason,'MISSING_TOOL');assert.equal(p.stats[8],1000);assert.equal(p.vars[Var.getId('cookquest')],1);drain();results.push('post-loss missing-tool state logs out and reactivates with XP, quest progress and absence of axe intact');
    admit();p.invAdd(Inv.INV,Obj.getId('coins'),1);tick();assert.equal(s.controller.reason,'INVENTORY_CHANGED');const savedChanged=drain();admit(savedChanged);assert(p.isActive);assert.equal(p.invTotal(Inv.INV,Obj.getId('bronze_axe')),1);assert.equal(p.invTotal(Inv.INV,Obj.getId('coins')),1);drain();results.push('unexpected inventory state has acknowledged logout and clean reactivation');
    admit();p.teleJump(2008,4764,0);tick();assert.equal(s.controller.reason,'UNSUPPORTED_LOCATION');const relocated=drain();
    clock+=runtime.config.retryCooldownSeconds*1000+1;runtime.control({command:'activate',id:bot.id});const blocked=runtime.sessions.get(bot.id);runtime.onMessage(World,{type:'headless_login',token:blocked.token,username:bot.username,reply:0,save:relocated,staffmodlevel:0,members:true});assert(blocked.aborting);assert(!blocked.player?.isActive);runtime.onMessage(World,{type:'headless_abort',token:blocked.token,success:true});assert(!runtime.sessions.has(bot.id));results.push('unsupported native relocation is saved intact; managed reactivation refuses the region pending legitimate human recovery');
    assert(fs.readFileSync(bot.save_ref).equals(original));assert(runtime.settled());console.log(JSON.stringify({type:'captured-transport-native-safety-and-persistence',results,unresolvedSessions:0,originalSaveUnchanged:true}));process.exit(0);
}catch(error){console.error(error);process.exit(1);}
