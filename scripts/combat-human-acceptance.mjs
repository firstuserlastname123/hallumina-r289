// Ordinary rs2b0t browser input, genuine human accounts and native packets only.
// Attach to the marked disposable competition fixture, never a user world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {root} from './verify-upstreams.mjs';
import {runtimeInfo,externalPath} from './runtime-lib.mjs';
const runtime=externalPath(process.env.HALLUMINA_RUNTIME_DIR),info=runtimeInfo();
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const dir=runtime+'-combat-human-'+Date.now();fs.mkdirSync(dir,{mode:0o700});
const evidence={result:'RUNNING',phases:[]};let browser;
const continueFrom=process.env.HALLUMINA_HUMAN_CONTINUE_FROM;
if(continueFrom){const previous=JSON.parse(fs.readFileSync(externalPath(continueFrom)));assert.equal(previous.result,'FAIL');assert.equal(previous.phases[0]?.name,'ordinary human native cow attack, real damage, Eat, retreat and logout');assert.equal(previous.phases[0].result,'PASS');assert(previous.food?.healed.effective>previous.food?.injured.effective);evidence.continuedFrom=continueFrom;evidence.phases.push(previous.phases[0]);evidence.food=previous.food;}
async function control(command,target){return new Promise((resolve,reject)=>{const s=net.createConnection(path.join(runtime,'playerbot-control.sock'));let t='';s.setTimeout(5000,()=>s.destroy(new Error('Control timeout')));s.on('error',reject);s.on('connect',()=>s.write(JSON.stringify({command,...(target===undefined?{}:typeof target==='string'?{id:target}:{target})})+'\n'));s.on('data',c=>t+=c);s.on('end',()=>{try{resolve(JSON.parse(t));}catch(e){reject(e);}});});}
async function poll(fn,ms=60000){const until=Date.now()+ms;while(Date.now()<until){const v=await fn();if(v)return v;await delay(200);}throw new Error('Human gameplay timeout');}
async function walk(page,points){for(const t of points){await page.waitForFunction(()=>rs2b0t.client.ingame&&rs2b0t.client.sceneState===2,undefined,{timeout:30000});const p=await page.evaluate(()=>rs2b0t.reader.worldTile());if(p.x===t.x&&p.z===t.z)continue;let next=0;await poll(async()=>{const p=await page.evaluate(()=>rs2b0t.reader.worldTile());if(p.x===t.x&&p.z===t.z)return true;if(Date.now()>=next){assert(await page.evaluate(t=>{const c=rs2b0t.client;return rs2b0t.actions.walkTo(t.x-c.mapBuildBaseX,t.z-c.mapBuildBaseZ);},t));next=Date.now()+5000;}return false;},90000);}}
async function capture(page,name){const b=await page.locator('canvas#canvas').boundingBox();assert(b);await page.screenshot({path:path.join(dir,name),clip:{x:b.x,y:b.y,width:512,height:334}});}
async function gate(page,x,z){const l=await page.evaluate(({x,z})=>rs2b0t.reader.locs().find(l=>l.tile.x===x&&l.tile.z===z&&l.ops?.[0]?.toLowerCase()==='open'),{x,z});if(l){assert(await page.evaluate(l=>{const c=rs2b0t.client;return rs2b0t.input.interactLoc(l.tile.x-c.mapBuildBaseX,l.tile.z-c.mapBuildBaseZ,l.typecode,1);},l));await delay(4000);}}
async function login(label){const a=JSON.parse(fs.readFileSync(path.join(runtime,'combat-'+label+'.json')));assert(a.password.length<=20);const p=await browser.newPage({viewport:{width:1100,height:760}}),origin=`http://127.0.0.1:${info.config.web.port}`;await p.route('**/*',r=>{const u=r.request().url();return u.startsWith(origin+'/')||u.startsWith('blob:')||u.startsWith('data:')?r.continue():r.abort();});await p.goto(origin+'/bot.html?randomevents=0&run=0');await p.waitForFunction(()=>globalThis.rs2b0t?.client.constructor.loopCycle>10,undefined,{timeout:60000});assert(await p.evaluate(a=>rs2b0t.actions.login(a.username,a.password),a));await p.waitForFunction(()=>rs2b0t.client.ingame&&rs2b0t.client.sceneState===2&&rs2b0t.reader.statsReady(),undefined,{timeout:60000});return p;}
async function logout(p){await p.evaluate(async()=>{rs2b0t.setAutoLogin(false);rs2b0t.actions.closeModal();await __rs2b0t.Game.openSideTab(10);});await delay(500);assert(await p.evaluate(()=>rs2b0t.actions.ifButton(2458)));await p.waitForFunction(()=>!rs2b0t.client.ingame,undefined,{timeout:60000});}
try{
 await poll(async()=>{try{const s=await control('status');return s.ready&&s.eligible>0;}catch{return false;}},90000);
 const {chromium}=createRequire(path.join(root,'rs2b0t/package.json'))('playwright-core');browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 assert((await control(process.env.HALLUMINA_HUMAN_RESOURCE_ID?'activate':'target',process.env.HALLUMINA_HUMAN_RESOURCE_ID??1)).ok);
 const [observer,competitor]=await Promise.all([login('observer'),continueFrom?null:login('competitor')]);
 const meal=continueFrom?Promise.resolve():(async()=>{
  await walk(competitor,[{x:3223,z:3237},{x:3240,z:3225},{x:3253,z:3225},{x:3253,z:3243},{x:3252,z:3266}]);await gate(competitor,3253,3266);await walk(competitor,[{x:3255,z:3266}]);
  const hp=await competitor.evaluate(()=>rs2b0t.reader.stat(3));
  const cow=await poll(()=>competitor.evaluate(()=>rs2b0t.reader.npcs().filter(n=>n.name==='Cow'&&!n.inCombat).sort((a,b)=>a.distance-b.distance)[0]));
  assert(await competitor.evaluate(n=>rs2b0t.input.interactNpc(n.index,2),cow));
  const hurt=await poll(()=>competitor.evaluate(()=>{const h=rs2b0t.reader.stat(3);return h.effective<h.base?h:false;}),180000);
  const food=await competitor.evaluate(()=>rs2b0t.reader.inventory().find(i=>i.id===315));assert(food);
  assert(await competitor.evaluate(i=>rs2b0t.input.heldOp(i.id,i.slot,i.comId,1),food));
  const healed=await poll(()=>competitor.evaluate(before=>{const h=rs2b0t.reader.stat(3);return !rs2b0t.reader.inventory().some(i=>i.id===315)&&h.effective>before?h:false;},hurt.effective));
  evidence.food={initial:hp,injured:hurt,healed,consumedItem:315};await capture(competitor,'human-native-food.png');
  await walk(competitor,[{x:3255,z:3266}]);await gate(competitor,3253,3266);await walk(competitor,[{x:3252,z:3266},{x:3253,z:3243}]);await delay(10000);await logout(competitor);evidence.phases.push({name:'ordinary human native cow attack, real damage, Eat, retreat and logout',result:'PASS'});
 })();
 const chicken=(async()=>{
  const position=await observer.evaluate(()=>rs2b0t.reader.worldTile());
  if(position.x>3200)await walk(observer,[{x:3223,z:3237},{x:3223,z:3264},{x:3184,z:3264}]);
  else if(position.x<3160)await walk(observer,[{x:3100,z:3264},{x:3118,z:3264},{x:3142,z:3264},{x:3163,z:3264},{x:3184,z:3264}]);
  await walk(observer,[{x:3188,z:3280}]);await gate(observer,3188,3279);await walk(observer,[{x:3188,z:3277}]);
  const xp=await observer.evaluate(()=>[rs2b0t.reader.stat(0).xp,rs2b0t.reader.stat(3).xp]);
  const area=await poll(async()=>{const s=await control('status');return s.sessions[0]?.activity?.competitionTest?.sourceArea;});
  const n=await poll(()=>observer.evaluate(area=>rs2b0t.reader.npcs().filter(n=>n.name==='Chicken'&&!n.inCombat&&n.tile.x>=area.minX&&n.tile.x<=area.maxX&&n.tile.z>=area.minZ&&n.tile.z<=area.maxZ).sort((a,b)=>a.distance-b.distance)[0],area));
  assert(await observer.evaluate(n=>rs2b0t.input.interactNpc(n.index,2),n));
  await poll(async()=>{const s=await control('status');return s.sessions[0]?.activity?.competitionTest?.contestedRejected;},120000);
  await poll(()=>observer.evaluate(xp=>rs2b0t.reader.stat(0).xp>=xp[0]+12&&rs2b0t.reader.stat(3).xp>xp[1],xp),240000);
  await poll(async()=>{const s=await control('status');return s.sessions[0]?.activity?.competitionTest?.privateRejected;});
  for(const id of [526,2138,314]){
   if(id===314&&!await observer.evaluate(()=>rs2b0t.reader.groundItems().some(o=>o.id===314)))continue;
   const o=await poll(()=>observer.evaluate(id=>rs2b0t.reader.groundItems().filter(o=>o.id===id).sort((a,b)=>a.distance-b.distance)[0],id));
   const before=await observer.evaluate(id=>rs2b0t.reader.inventory().filter(i=>i.id===id).reduce((a,i)=>a+i.count,0),id);
   assert(await observer.evaluate(o=>{const c=rs2b0t.client;return rs2b0t.input.takeObj(o.tile.x-c.mapBuildBaseX,o.tile.z-c.mapBuildBaseZ,o.id,3);},o));
   await poll(()=>observer.evaluate(({id,before})=>rs2b0t.reader.inventory().filter(i=>i.id===id).reduce((a,i)=>a+i.count,0)>before,{id,before}));
  }
  const state=await poll(async()=>{const s=await control('status');return s.sessions[0]?.activity?.competitionTest?.pickedObjectRejected?s:false;});evidence.competition=state.sessions[0].activity.competitionTest;
  evidence.humanCombat={xpBefore:xp,xpAfter:await observer.evaluate(()=>[rs2b0t.reader.stat(0).xp,rs2b0t.reader.stat(3).xp]),ownBonesAndRawChickenPickedUp:true};await capture(observer,'human-native-loot.png');
  await walk(observer,[{x:3188,z:3277}]);await gate(observer,3188,3279);await walk(observer,[{x:3188,z:3280},{x:3184,z:3264},{x:3163,z:3264},{x:3142,z:3264},{x:3118,z:3264},{x:3100,z:3264},{x:3095,z:3250},{x:3093,z:3247},{x:3092,z:3245}]);
  const booth=await observer.evaluate(()=>rs2b0t.reader.locs().filter(l=>l.id===2213).sort((a,b)=>a.distance-b.distance)[0]);assert(booth);assert(await observer.evaluate(l=>{const c=rs2b0t.client;return rs2b0t.input.interactLoc(l.tile.x-c.mapBuildBaseX,l.tile.z-c.mapBuildBaseZ,l.typecode,2);},booth));await poll(()=>observer.evaluate(()=>rs2b0t.reader.bankComId()!==-1));
  const raw=await observer.evaluate(()=>rs2b0t.reader.bankSideItems().find(i=>i.id===2138));assert(raw);const before=await observer.evaluate(()=>rs2b0t.reader.bankItems().find(i=>i.id===2138)?.count??0);assert(await observer.evaluate(i=>rs2b0t.input.invButton(i.id,i.slot,i.comId,4),raw));
  await poll(()=>observer.evaluate(before=>(rs2b0t.reader.bankItems().find(i=>i.id===2138)?.count??0)>before,before));evidence.nativeBankDeposit=true;await capture(observer,'human-native-bank.png');await logout(observer);evidence.phases.push({name:'human kill, private loot, contested target refusal, native bank deposit and logout',result:'PASS'});
 })();
 await Promise.all([meal,chicken]);
 await control('target',0);const drained=await poll(async()=>{const s=await control('status');return !s.sessions.length&&s.humans===0?s:false;},90000);assert.equal(drained.unresolvedSessions,0);assert.equal(drained.metrics.failedSaves,0);evidence.logouts=drained.metrics.completedLogouts;evidence.unresolvedSessions=drained.unresolvedSessions;evidence.result='PASS';console.log('PASS: ordinary human combat, private loot, food, banking and native competition boundaries');
}catch(error){evidence.result='FAIL';evidence.error=error.message;evidence.browser=[];for(const [i,page]of (browser?.contexts().flatMap(c=>c.pages())??[]).entries()){try{evidence.browser.push(await page.evaluate(()=>({tile:rs2b0t.reader.worldTile(),ingame:rs2b0t.client.ingame,npcs:rs2b0t.reader.npcs().slice(0,12).map(n=>({name:n.name,tile:n.tile,inCombat:n.inCombat})),stats:[rs2b0t.reader.stat(0),rs2b0t.reader.stat(3)]})));await page.screenshot({path:path.join(dir,'failure-'+i+'.png')});}catch{}}throw error;}
finally{try{await control('target',0);}catch{}await browser?.close();fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});}
