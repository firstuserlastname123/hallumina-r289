// Test-only native observations in a marked authenticated disposable world.
// No item, XP, HP, position, collision, save or timer writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const {default:Scripts}=await at('engine/script/ScriptProvider'),{default:Runner}=await at('engine/script/ScriptRunner'),{playerVar}=await at('hallumina/CombatTargets');
const {heldAction,locationAction}=await at('hallumina/NativeActions');
const {nearbyLocations}=await at('hallumina/Resources');
const {default:LocType}=await at('cache/config/LocType');
const {NavigationExecutor}=await at('hallumina/NavigationExecutor');
const selected=JSON.parse(fs.readFileSync('../resource-test-identities.json')),frames=new WeakMap();
const observation={entries:[],saved:[],receipts:{},ticks:0,routeHistogram:{},discoveryHistogram:{},controlledEvent:null,autosaves:[],journeys:[],worldTicks:[]};
const pendingAutosaves=[],journeys=new WeakMap();let observedWorker=false;
const navigationTick=NavigationExecutor.prototype.tick;
NavigationExecutor.prototype.tick=function(p,clock){const state=navigationTick.call(this,p,clock),ordinal=character(p);if(ordinal){let row=journeys.get(this);if(!row){assert(observation.journeys.length<512);row={character:ordinal,startedTick:clock};journeys.set(this,row);observation.journeys.push(row);}Object.assign(row,{tick:clock,...this.snapshot()});
 const edge=this.currentEdge,l=edge?.transition?.loc;
 if(process.env.HALLUMINA_NAVIGATION_CLOSE_DOOR_ONCE==='1'&&!observation.dynamicObstacle&&state==='TRAVELING'&&this.metrics.transitions>0&&edge?.transition?.kind==='open'&&edge.transition.source.endsWith('/doors.rs2')&&l&&this.discover()){
  const opened=nearbyLocations(l.x-1,l.x+1,l.z-1,l.z+1).find(loc=>loc.isValid()&&loc.shape===0&&LocType.get(loc.type).op?.[0]==='Close');
  if(opened&&this.budget()){assert(locationAction(p,opened,1));observation.dynamicObstacle={character:ordinal,tick:clock,action:'Close',loc:{x:opened.x,z:opened.z,level:opened.level,type:opened.type},closedLoc:l,nativeReceipt:null};persist();}
 }
 }return state;};
const items=p=>{const counts={};for(const type of [Inv.INV,Inv.WORN,Inv.getId('bank')])for(const item of p.getInventory(type)?.items??[])if(item){const name=Obj.get(item.id).debugname;counts[name]=(counts[name]??0)+item.count;}return counts;};
const inventories=p=>Object.fromEntries([['inventory',Inv.INV],['equipment',Inv.WORN],['bank',Inv.getId('bank')]].map(([name,type])=>[name,p.getInventory(type)?.items.flatMap(item=>item?[{item:Obj.get(item.id).debugname,count:item.count}]:[])??[]]));
const snapshot=p=>({items:items(p),inventories:inventories(p),xpTenths:[...p.stats],location:{x:p.x,z:p.z,level:p.level}});
const character=p=>{const s=runtime.players.get(p);return s?selected.indexOf(s.id)+1:0;};
const persist=()=>fs.writeFileSync('../navigation-native-observation.json',JSON.stringify(observation)+'\n',{mode:0o600});persist();
const recordTick=runtime.recordWorldTick.bind(runtime);runtime.recordWorldTick=duration=>{recordTick(duration);if(runtime.sessions.size){assert(observation.worldTicks.length<10000);observation.worldTicks.push(duration);}};
const entered=runtime.entered.bind(runtime);runtime.entered=p=>{entered(p);const ordinal=character(p);if(ordinal){observation.entries.push({character:ordinal,...snapshot(p)});assert(observation.entries.length<=100);persist();}};
const save=runtime.saveSubmitted.bind(runtime);runtime.saveSubmitted=p=>{const ordinal=character(p);if(ordinal){observation.saved.push({character:ordinal,...snapshot(p)});assert(observation.saved.length<=100);persist();}save(p);};
const before=runtime.beforeScript.bind(runtime);runtime.beforeScript=p=>{before(p);if(character(p)){const stack=frames.get(p)??[];stack.push(snapshot(p));frames.set(p,stack);}};
const script=runtime.nativeScript.bind(runtime);runtime.nativeScript=(p,name,aborted,source)=>{
 script(p,name,aborted,source);const ordinal=character(p);if(!ordinal)return;const stack=frames.get(p),initial=stack?.pop();if(!initial||stack.length)return;
 if(observation.dynamicObstacle?.character===ordinal&&name.startsWith('[oploc1,')&&source?.split('/').at(-1)==='doors.rs2'&&!aborted){const l=observation.dynamicObstacle.closedLoc;if(runtime.world.getLoc(l.x,l.z,l.level,l.type)){observation.dynamicObstacle.nativeReceipt={script:name,source,tick:runtime.world.currentTick};persist();}}
 const result=observation.receipts[ordinal]??={items:{},xpTenths:Array(p.stats.length).fill(0),scripts:0,aborted:0,teleports:[]};result.scripts++;if(aborted)result.aborted++;
 const after=items(p);for(const item of new Set([...Object.keys(initial.items),...Object.keys(after)]))result.items[item]=(result.items[item]??0)+(after[item]??0)-(initial.items[item]??0);
 for(let i=0;i<p.stats.length;i++)result.xpTenths[i]+=p.stats[i]-initial.xpTenths[i];
 const to={x:p.x,z:p.z,level:p.level};if(to.level!==initial.location.level||Math.max(Math.abs(to.x-initial.location.x),Math.abs(to.z-initial.location.z))>2){assert(result.teleports.length<64);result.teleports.push({tick:runtime.world.currentTick,from:initial.location,to,script:name,source,aborted});persist();}
};
const event=process.env.HALLUMINA_NAVIGATION_EVENT??'none';assert(['none','genie'].includes(event));let triggered=false;
const gearIdentity=JSON.parse(fs.readFileSync('../navigation-test-identity.json')),gear=['bronze_sword','wooden_shield'];let gearIndex=0,gearPending=false,gearAttempts=0;
const tick=runtime.tick.bind(runtime);runtime.tick=world=>{
 if(!observedWorker&&world.loginThread){const post=world.loginThread.postMessage.bind(world.loginThread);world.loginThread.postMessage=(message,...args)=>{if(message.type==='player_autosave'){const session=[...runtime.sessions.values()].find(s=>s.username===message.username);if(session){assert(observation.autosaves.length<100);const row={character:selected.indexOf(session.id)+1,tick:world.currentTick,sha256:createHash('sha256').update(message.save).digest('hex'),verifiedTick:null};observation.autosaves.push(row);pendingAutosaves.push({row,file:`data/players/main/${message.username}.sav`});}}return post(message,...args);};observedWorker=true;}
 for(let i=pendingAutosaves.length-1;i>=0;i--){const {row,file}=pendingAutosaves[i];if(fs.existsSync(file)&&createHash('sha256').update(fs.readFileSync(file)).digest('hex')===row.sha256){row.verifiedTick=world.currentTick;pendingAutosaves.splice(i,1);persist();}else assert(world.currentTick-row.tick<50,'native_autosave_not_persisted');}
 if(process.env.HALLUMINA_NAVIGATION_EQUIP==='1'&&gearIndex<gear.length){const s=runtime.sessions.get(gearIdentity),p=s?.player;if(p?.isActive&&s.desired&&p.canAccess()&&!p.activeScript&&!p.delayed&&!p.protect){assert.equal(runtime.sessions.size,1,'Owned-equipment preparation requires one isolated character');const obj=Obj.getId(gear[gearIndex]);if(p.invTotal(Inv.WORN,obj)===1){if(gearPending){assert.equal(p.invTotal(Inv.INV,obj),0);s.controller.resume(world.currentTick,p);s.events.capture(p);}gearIndex++;gearPending=false;gearAttempts=0;}else{assert.equal(p.invTotal(Inv.INV,obj),1,'Only an existing owned starter item may be wielded');assert(++gearAttempts<=3,'native_wield_retry_limit');const slot=p.getInventory(Inv.INV).items.findIndex(i=>i?.id===obj);assert(heldAction(p,slot,obj,2));gearPending=true;}return;}}
 if(event==='genie'&&!triggered)for(const s of runtime.sessions.values()){
  const p=s.player;if(!p?.isActive||!s.desired||p.loggingOut||!p.canAccess()||p.activeScript||p.delayed||p.protect)continue;
  const journey=s.controller?.snapshot?.(p)?.navigation;if(!journey||journey.metrics.routeAttempts<4||s.events.snapshot(world.currentTick).kind||playerVar(p,'macro_event')>0)continue;
  const native=Scripts.getByName('[proc,macro_event_general_spawn]');assert(native);p.executeScript(Runner.init(native,p,null,[2]),true);triggered=true;observation.controlledEvent={kind:'genie',tick:world.currentTick,character:character(p),destination:journey.destination};persist();break;
 }
 tick(world);
};
const scene=runtime.nativeScene.bind(runtime);runtime.nativeScene=world=>{
 scene(world);if(!runtime.sessions.size)return;
 const route=runtime.config.routeBudgetPerTick-runtime.routesLeft,discovery=runtime.activities.discoveryBudgetPerTick-runtime.discoveriesLeft;assert(route>=0&&route<=runtime.config.routeBudgetPerTick);assert(discovery>=0&&discovery<=runtime.activities.discoveryBudgetPerTick);
 observation.ticks++;observation.routeHistogram[route]=(observation.routeHistogram[route]??0)+1;observation.discoveryHistogram[discovery]=(observation.discoveryHistogram[discovery]??0)+1;if(world.currentTick%50===0)persist();
};
await import('../../hallumina/gameplay-entry.mjs');
