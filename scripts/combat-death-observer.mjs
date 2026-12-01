// An ordinary human observes the normal autonomous controller's NPC death.
// Start before the mixed campaign; the ready marker allows controlled admission.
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
const account=JSON.parse(fs.readFileSync(path.join(runtime,'combat-observer.json')));assert(account.password.length<=20);
const expectedAnimation=JSON.parse(fs.readFileSync(path.join(root,'docs/evidence/combat/travel-collision.json'))).chickenDeathAnimation;assert(Number.isSafeInteger(expectedAnimation)&&expectedAnimation>=0);
const dir=runtime+'-native-death-observer-'+Date.now();fs.mkdirSync(dir,{mode:0o700});const evidence={result:'RUNNING',expectedAnimation};let browser,page,inputAt=0;
async function control(){return new Promise((resolve,reject)=>{const s=net.createConnection(path.join(runtime,'playerbot-control.sock'));let text='';s.setTimeout(5000,()=>s.destroy(new Error('Control timeout')));s.on('error',reject);s.on('connect',()=>s.write('{"command":"status"}\n'));s.on('data',c=>text+=c);s.on('end',()=>{try{resolve(JSON.parse(text));}catch(e){reject(e);}});});}
async function poll(fn,ms=60000){const until=Date.now()+ms;while(Date.now()<until){if(page&&Date.now()-inputAt>20000){await page.locator('canvas#canvas').hover({position:{x:400+(Math.floor(Date.now()/20000)%2),y:100}});inputAt=Date.now();}const r=await fn();if(r)return r;await delay(100);}throw new Error('Native death observation timeout');}
async function walk(points){for(const t of points){await page.waitForFunction(()=>rs2b0t.client.sceneState===2,undefined,{timeout:30000});const p=await page.evaluate(()=>rs2b0t.reader.worldTile());if(p.x===t.x&&p.z===t.z)continue;assert(await page.evaluate(t=>{const c=rs2b0t.client;return rs2b0t.actions.walkTo(t.x-c.mapBuildBaseX,t.z-c.mapBuildBaseZ);},t));await page.waitForFunction(t=>{const p=rs2b0t.reader.worldTile();return p.x===t.x&&p.z===t.z;},t,{timeout:90000});}}
try{
 await poll(async()=>{try{return (await control()).ready;}catch{return false;}},90000);
 const {chromium}=createRequire(path.join(root,'rs2b0t/package.json'))('playwright-core');browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding']});page=await browser.newPage({viewport:{width:1100,height:760}});
 const origin=`http://127.0.0.1:${info.config.web.port}`;await page.route('**/*',r=>{const u=r.request().url();return u.startsWith(origin+'/')||u.startsWith('blob:')||u.startsWith('data:')?r.continue():r.abort();});await page.goto(origin+'/bot.html?randomevents=0&run=0');await page.waitForFunction(()=>globalThis.rs2b0t?.client.constructor.loopCycle>10,undefined,{timeout:60000});assert(await page.evaluate(a=>rs2b0t.actions.login(a.username,a.password),account));await page.waitForFunction(()=>rs2b0t.client.ingame&&rs2b0t.client.sceneState===2&&rs2b0t.reader.statsReady(),undefined,{timeout:60000});
 const p=await page.evaluate(()=>rs2b0t.reader.worldTile());
 if(p.x>3200)await walk([{x:3223,z:3237},{x:3223,z:3264},{x:3184,z:3264}]);
 else if(p.x<3160)await walk([{x:3100,z:3264},{x:3118,z:3264},{x:3142,z:3264},{x:3163,z:3264},{x:3184,z:3264}]);
 await walk([{x:3188,z:3280},{x:3186,z:3281}]);
 await page.locator('canvas#canvas').focus();assert(await page.evaluate(()=>rs2b0t.actions.setCameraYaw(1024)));await page.keyboard.down('ArrowUp');await delay(1500);await page.keyboard.up('ArrowUp');
 const baseline=await control();assert(baseline.active===0||baseline.active===25&&baseline.sessions.filter(v=>v.activity?.activity==='combat').length===3,'Viewer requires the marked zero-admission or mixed-25 world');const totals=s=>s.sessions.filter(v=>v.activity?.activity==='combat').reduce((a,v)=>({kills:a.kills+v.activity.metrics.kills,xp:a.xp+v.activity.metrics.xpTenthsEarned.hitpoints}),{kills:0,xp:0});
 fs.writeFileSync(path.join(dir,'ready.json'),JSON.stringify({ready:true}),{mode:0o600});console.log('Observer ready: ordinary human at the native chicken field');
 evidence.npc=await poll(()=>page.evaluate(expected=>rs2b0t.reader.npcs().filter(n=>n.name==='Chicken'&&n.anim===expected&&n.health===0&&n.distance<=8).map(({index,id,anim,health,totalHealth,tile})=>({index,id,anim,health,totalHealth,tile}))[0],expectedAnimation),360000);
 const box=await page.locator('canvas#canvas').boundingBox();assert(box);await page.screenshot({path:path.join(dir,'native-npc-dying.png'),clip:{x:box.x,y:box.y,width:512,height:334}});
 const killed=await poll(async()=>{const s=await control();return totals(s).kills>totals(baseline).kills?s:false;});assert(totals(killed).xp>totals(baseline).xp);evidence.nativeCombat=totals(killed);evidence.humans=killed.humans;
 await page.evaluate(async()=>{rs2b0t.setAutoLogin(false);rs2b0t.actions.closeModal();await __rs2b0t.Game.openSideTab(10);});await delay(500);assert(await page.evaluate(()=>rs2b0t.actions.ifButton(2458)));await page.waitForFunction(()=>!rs2b0t.client.ingame,undefined,{timeout:30000});await poll(async()=>(await control()).humans===0);evidence.ordinaryHumanLogout=true;evidence.result='PASS';console.log('PASS: actual native NPC death animation, zero HP, kill/XP and ordinary human logout');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{await browser?.close();fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});}
