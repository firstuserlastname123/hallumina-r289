// Explicit fault/progression fixtures in memory only. Generated inventory and XP
// here are setup, NOT evidence of autonomous collection. Original files stay
// byte-identical; authenticated full-loop acceptance has no such mutation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=p=>import(pathToFileURL(`${process.cwd()}/src/${p}.ts`));
const {default:World}=await at('engine/World');const {default:Font}=await at('cache/config/FontType');
const {PlayerLoading}=await at('engine/entity/PlayerLoading');const {default:Packet}=await at('io/Packet');
const {getExpByLevel}=await at('engine/entity/Player');
const {default:Inv}=await at('cache/config/InvType');const {default:Obj}=await at('cache/config/ObjType');const {default:Loc}=await at('cache/config/LocType');
const {Woodcutting}=await at('hallumina/Woodcutting');const {Banking}=await at('hallumina/Banking');
const {activityDefaults}=await at('hallumina/ActivityConfig');
const {nearbyLocations,treeMetadata,resourceIds}=await at('hallumina/Resources');
const {locationAction,cancelAction}=await at('hallumina/NativeActions');
const {inTraining,Travel,approach,training}=await at('hallumina/Travel');
const {safeTile}=await at('hallumina/Safety');
const {default:VarPlayer}=await at('cache/config/VarPlayerType');
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});const bot=db.prepare('SELECT username,save_ref FROM playerbot LIMIT 1').get();db.close();
const raw=fs.readFileSync(bot.save_ref),results=[];let p;
try {
    Font.load('data/pack');World.reload();World.gameMap.init();World.loginThread.postMessage=()=>{};
    function make() {
        if(p){World.removePlayer(p);World.logoutRequests.clear();p.cleanup();}
        p=PlayerLoading.load(bot.username,new Packet(raw),null);p.members=true;World.newPlayers.add(p);World.processLogins();assert(p.isActive);
        return p;
    }
    const controller=()=>new Woodcutting(p,{...activityDefaults.woodcutting,enabled:true},()=>true,()=>true,()=>{},()=>0,World.currentTick);
    function tick(c,count=1){for(let i=0;i<count;i++){World.currentTick++;p.resetEntity(false);c?.tick(p,World.currentTick);World.processPlayers();World.processZones();}}
    function arrive(){const travel=new Travel(()=>true);for(const point of approach){for(let i=0;i<120;i++){const result=travel.tick(p,World.currentTick,point);assert.notEqual(result,'failed');if(result==='arrived')break;tick(null);}assert.equal(p.x,point.x);assert.equal(p.z,point.z);}assert(inTraining(p));}
    const axe=Obj.getId('bronze_axe'),logs=Obj.getId('logs'),bank=Inv.getId('bank');
    make();p.invDel(Inv.INV,axe,1);let c=controller();tick(c,100);assert.equal(c.reason,'MISSING_TOOL');assert.equal(p.stats[8],0);results.push('missing tool waits without native cutting or item grants');
    make();while(p.invFreeSpace(Inv.INV))p.invAdd(Inv.INV,Obj.getId('bronze_dagger'),1);c=controller();tick(c,500);assert.equal(c.reason,'INVENTORY_BLOCKED');assert.equal(p.invTotal(Inv.INV,axe),1);results.push('inventory full of unrelated items stops safely');
    make();arrive();p.invDel(Inv.INV,axe,1);p.invAdd(bank,axe,1);c=controller();for(let i=0;i<200 && !p.invTotal(Inv.INV,axe);i++)tick(c);assert.equal(p.invTotal(Inv.INV,axe),1);assert.equal(p.invTotal(bank,axe),0);results.push('missing inventory axe is withdrawn once through native bank interface');
    make();arrive();while(p.invFreeSpace(Inv.INV))p.invAdd(Inv.INV,logs,1);
    const protectedItems=p.invTotal(Inv.INV,axe),fixtureLogs=p.invTotal(Inv.INV,logs);const excluded=new Set([...resourceIds(),axe]);let id=1;
    for(let slot=0;slot<p.invSize(bank);slot++){while(excluded.has(id)||!Obj.get(id))id++;p.invSet(bank,id++,1,slot);}
    c=controller();tick(c,200);assert.equal(c.reason,'BANK_FULL_OR_REJECTED');assert.equal(p.invTotal(Inv.INV,logs),fixtureLogs);assert.equal(p.invTotal(Inv.INV,axe),protectedItems);assert.equal(p.invTotal(bank,logs),0);results.push('native bank capacity rejection preserves all inventory logs and axe');
    make();arrive();const oak=nearbyLocations(training.minX,training.maxX,training.minZ,training.maxZ).find(l=>Loc.get(l.type).debugname==='oaktree');assert(oak);
    assert(locationAction(p,oak,1));tick(null,100);assert.equal(p.stats[8],0);assert.equal(p.invTotal(Inv.INV,Obj.getId('oak_logs')),0);cancelAction(p);results.push('native oak interaction rejects insufficient Woodcutting level');
    make();arrive();p.addXp(8,getExpByLevel(15)-250,false);p.closeModal();p.queue.clear();p.engineQueue.clear(); // documented native progression fixture, just below 15
    c=controller();let selectedOak=false;
    for(let i=0;i<1200;i++){tick(c);if(c.target && treeMetadata().get(c.target.type)?.level===15){selectedOak=true;break;}}
    assert(p.baseLevels[8]>=15);assert(selectedOak);results.push('native normal-tree gain crosses level 15; level-up acknowledgement permits oak selection');
    make();arrive();for(const stat of [0,1,2])p.addXp(stat,getExpByLevel(30),false);p.addXp(8,getExpByLevel(30)-250,false);p.closeModal();p.queue.clear();p.engineQueue.clear();
    c=controller();let selectedWillow=false;
    for(let i=0;i<1600;i++){tick(c);if(c.target && treeMetadata().get(c.target.type)?.level===30){selectedWillow=true;break;}}
    assert(p.baseLevels[8]>=30);assert(selectedWillow);results.push('native gain crosses level 30; controller selects actual Draynor willow after native unlock dialogue');
    // Wrong plane is an externally relocated character, never a teleport recovery.
    make();p.level=1;c=controller();tick(c,100);assert.equal(c.reason,'UNSUPPORTED_LOCATION');assert.equal(p.stats[8],0);results.push('unsupported relocated character waits with progression intact');
    make();arrive();const rejected=new Banking(()=>true,()=>true,()=>{});rejected.booth={x:3091,z:3243,type:-1};assert.equal(rejected.tick(p,World.currentTick,false),'BANK_REJECTED');results.push('invalid location identity is never converted into a bank transaction');
    make();arrive();c=controller();for(let i=0;i<20&&!c.target;i++)tick(c);assert(c.target);const oldKey=c.target.key;World.removeLoc(c.target.loc,1000);tick(c,2);assert(!c.target || c.target.key!==oldKey);assert(c.cooldown.has(oldKey));results.push('another player depleting/removing a shared tree forces reselection and cooldown');
    c.stop(p);for(const loc of nearbyLocations(training.minX,training.maxX,training.minZ,training.maxZ))if(treeMetadata().has(loc.type))World.removeLoc(loc,1000);
    c=controller();tick(c,50);assert.equal(c.reason,'NO_SUITABLE_RESOURCE');assert.equal(p.invTotal(Inv.INV,logs),0);results.push('no real available resources yields a reported cooldown without fake logs');
    make();assert(!safeTile({x:3120,z:3238,level:0},p));assert(safeTile({x:3100,z:3264,level:0},p));results.push('beginner safety rejects native jail-guard hunting space and permits northern refuge');
    arrive();c=controller();p.invAdd(Inv.INV,Obj.getId('coins'),1);tick(c,2);assert.equal(c.reason,'INVENTORY_CHANGED');assert.equal(p.stats[8],0);results.push('unexpected unrelated inventory change stops without dropping or depositing it');
    assert(fs.readFileSync(bot.save_ref).equals(raw));console.log(JSON.stringify({type:'synthetic-native-fault-and-progression-fixtures',results,originalSaveUnchanged:true}));process.exit(0);
}catch(error){console.error(error);process.exit(1);}
