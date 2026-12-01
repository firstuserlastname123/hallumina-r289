// Ordinary browser observation of the native-kill gate. Disposable marked world only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {root} from './verify-upstreams.mjs';
import {externalPath,runtimeInfo} from './runtime-lib.mjs';
const runtime=externalPath(process.env.HALLUMINA_RUNTIME_DIR),info=runtimeInfo();
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const account=JSON.parse(fs.readFileSync(path.join(runtime,'combat-observer.json')));
const evidenceDir=runtime+'-native-observer-evidence-'+Date.now();fs.mkdirSync(evidenceDir,{mode:0o700});
const evidence={result:'RUNNING',phases:[]};
const persist=()=>fs.writeFileSync(path.join(evidenceDir,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
async function control(command,target){return new Promise((resolve,reject)=>{const socket=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';socket.setTimeout(5000,()=>socket.destroy(new Error('timeout')));socket.on('error',reject);socket.on('connect',()=>socket.write(JSON.stringify({command,...(target===undefined?{}:{target})})+'\n'));socket.on('data',c=>data+=c);socket.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});}
async function poll(fn,ms=60000){const until=Date.now()+ms;while(Date.now()<until){const value=await fn();if(value)return value;await delay(100);}throw new Error('Browser observation timeout');}
const {chromium}=createRequire(path.join(root,'rs2b0t/package.json'))('playwright-core');
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
try{
 const page=await browser.newPage({viewport:{width:1100,height:760}}),origin=`http://127.0.0.1:${info.config.web.port}`;
 await poll(async()=>{try{return (await fetch(origin+'/rs2.cgi')).ok;}catch{return false;}},90000);
 await page.route('**/*',r=>{const u=r.request().url();return u.startsWith(origin+'/')||u.startsWith('blob:')||u.startsWith('data:')?r.continue():r.abort();});
 await page.goto(origin+'/bot.html?randomevents=0&run=0');
 await page.waitForFunction(()=>globalThis.rs2b0t?.client.constructor.loopCycle>10,undefined,{timeout:60000});
 assert(await page.evaluate(c=>rs2b0t.actions.login(c.username,c.password),account));
 await page.waitForFunction(()=>rs2b0t.client.ingame&&rs2b0t.client.sceneState===2&&rs2b0t.reader.statsReady(),undefined,{timeout:60000});
 console.log('Authenticated ordinary browser; walking measured farm approach');
 const route=[{x:3223,z:3237},{x:3223,z:3264},{x:3184,z:3264},{x:3188,z:3280}];
 const saved=await page.evaluate(()=>rs2b0t.reader.worldTile());const nearest=route.reduce((best,t,i)=>Math.hypot(saved.x-t.x,saved.z-t.z)<Math.hypot(saved.x-route[best].x,saved.z-route[best].z)?i:best,0);route.splice(0,nearest);
 for(const tile of route){
  await page.waitForFunction(()=>rs2b0t.client.sceneState===2,undefined,{timeout:30000});
  assert(await page.evaluate(t=>{const c=rs2b0t.client;return rs2b0t.actions.walkTo(t.x-c.mapBuildBaseX,t.z-c.mapBuildBaseZ);},tile));
  await page.waitForFunction(t=>{const p=rs2b0t.reader.worldTile();return p?.x===t.x&&p.z===t.z;},tile,{timeout:90000});
 }
 const viewingTile={x:3186,z:3281};
 assert(await page.evaluate(t=>{const c=rs2b0t.client;return rs2b0t.actions.walkTo(t.x-c.mapBuildBaseX,t.z-c.mapBuildBaseZ);},viewingTile));
 await page.waitForFunction(t=>{const p=rs2b0t.reader.worldTile();return p?.x===t.x&&p.z===t.z;},viewingTile,{timeout:30000});
 const capture=async name=>{const box=await page.locator('canvas#canvas').boundingBox();assert(box);await page.screenshot({path:path.join(evidenceDir,name),clip:{x:box.x,y:box.y,width:512,height:334}});};
 evidence.phases.push({name:'authenticated human walks native farm route',result:'PASS'});persist();
 await page.locator('canvas#canvas').focus();
 assert(await page.evaluate(()=>rs2b0t.actions.setCameraYaw(1024)));
 await page.keyboard.down('ArrowUp');await delay(1500);await page.keyboard.up('ArrowUp');
 assert((await control('target',1)).ok);
 await poll(async()=>{const s=await control('status');assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedActivations,0,'Native admission refused');return s.sessions[0]?.activity?.milestone?.requested;},90000);
 let animationSeen=false;
 const completed=await poll(async()=>{
  const s=await control('status');assert.equal(s.metrics.controllerErrors,0);
  const name=s.sessions[0]?.username;
  const peer=await page.evaluate(name=>{const p=Array.from(rs2b0t.client.players).find(p=>p&&p.name?.toLowerCase().replaceAll(' ','_')===name);return p?{animation:p.primaryAnim,x:p.x,z:p.z}:null;},name);
  if(peer&&peer.animation>=0&&!animationSeen){animationSeen=true;evidence.peer=peer;await capture('native-combat.png');}
  const m=s.sessions[0]?.activity?.milestone;
  if(m?.done){assert(animationSeen,'Human did not observe native attack animation');assert(m.barrierChecked,'Authenticated fence rejection was not observed');evidence.milestone=m;evidence.humans=s.humans;await capture('native-death.png');return m;}
  return false;
 },360000);
 assert(completed.done);evidence.phases.push({name:'human observes native autonomous melee and genuine kill',result:'PASS'});
 await control('target',0);const drained=await poll(async()=>{const s=await control('status');return !s.sessions.length?s:false;},90000);
 evidence.logouts=drained.metrics.completedLogouts;evidence.unresolvedSessions=drained.unresolvedSessions;assert.equal(evidence.unresolvedSessions,0);
 await page.evaluate(async()=>{rs2b0t.setAutoLogin(false);rs2b0t.actions.closeModal();await __rs2b0t.Game.openSideTab(10);});await delay(500);assert(await page.evaluate(()=>rs2b0t.actions.ifButton(2458)));await page.waitForFunction(()=>!rs2b0t.client.ingame,undefined,{timeout:30000});
 evidence.result='PASS';console.log('PASS: native combat, XP, death and ordinary browser peer animation');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{persist();await browser.close();}
