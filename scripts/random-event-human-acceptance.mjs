// Ordinary browser clients and native inputs in a marked disposable test world.
// No server-side correct-answer variable is read by this driver.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {root} from './verify-upstreams.mjs';
import {runtimeInfo} from './runtime-lib.mjs';
const info=runtimeInfo(),runtime=info.runtime;
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const output=runtime+'-human-events-'+Date.now();fs.mkdirSync(output,{mode:0o700});
const evidence={result:'RUNNING',phases:[]};let browser;
const save=()=>fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
async function poll(fn,ms=90000){const end=Date.now()+ms;while(Date.now()<end){const v=await fn();if(v)return v;await delay(150);}throw new Error('Browser event acceptance timeout');}
async function control(command,id){return new Promise((resolve,reject)=>{const s=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';s.setTimeout(7000,()=>s.destroy(new Error('control timeout')));s.on('error',reject);s.on('connect',()=>s.write(JSON.stringify({command,...(id?{id}:{})})+'\n'));s.on('data',b=>data+=b);s.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});}
async function login(label){const account=JSON.parse(fs.readFileSync(path.join(runtime,'combat-'+label+'.json'))),page=await browser.newPage({viewport:{width:1100,height:760}}),origin=`http://127.0.0.1:${info.config.web.port}`;await page.route('**/*',r=>{const u=r.request().url();return u.startsWith(origin+'/')||u.startsWith('blob:')||u.startsWith('data:')?r.continue():r.abort();});await page.goto(origin+'/bot.html?randomevents=0&run=0');await page.waitForFunction(()=>globalThis.rs2b0t?.client.constructor.loopCycle>10,undefined,{timeout:60000});assert(await page.evaluate(a=>rs2b0t.actions.login(a.username,a.password),account));await page.waitForFunction(()=>rs2b0t.client.ingame&&rs2b0t.client.sceneState===2&&rs2b0t.reader.statsReady(),undefined,{timeout:60000});return page;}
async function continueChat(p){for(let i=0;i<12;i++){const yes=await p.evaluate(()=>rs2b0t.actions.continueDialog());if(!yes)return;await delay(800);}}
async function logout(p){await p.evaluate(async()=>{rs2b0t.setAutoLogin(false);rs2b0t.actions.closeModal();await __rs2b0t.Game.openSideTab(10);});await delay(500);assert(await p.evaluate(()=>rs2b0t.actions.ifButton(2458)));await p.waitForFunction(()=>!rs2b0t.client.ingame,undefined,{timeout:60000});}
try{
 await poll(async()=>{try{return (await control('status')).ready;}catch{return false;}});
 const goalDirectory=path.join(runtime,'playerbots/activity-assignments');
 const wanderId=fs.readdirSync(goalDirectory).filter(f=>f.endsWith('.json')).find(f=>JSON.parse(fs.readFileSync(path.join(goalDirectory,f))).activity==='wander')?.replace('.json','');assert(wanderId,'Existing disposable Wander identity required');assert((await control('activate',wanderId)).ok);
 const {chromium}=createRequire(path.join(root,'rs2b0t/package.json'))('playwright-core');browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const [owner,peer]=await Promise.all([login('observer'),login('competitor')]);
 const box=await poll(()=>peer.evaluate(()=>rs2b0t.reader.inventory().find(i=>i.id===3062)));await continueChat(peer);assert(await peer.evaluate(i=>rs2b0t.input.heldOp(i.id,i.slot,i.comId,1),box));
 await poll(()=>peer.evaluate(()=>rs2b0t.reader.modals().main===6554));
 const puzzle=await peer.evaluate(()=>({question:rs2b0t.reader.ifText(6561),models:[6555,6557,6559].map(id=>rs2b0t.reader.ifModelObjId(id))}));
 const parts={3063:['triangle','red'],3065:['triangle','blue'],3067:['triangle','yellow'],3069:['square','red'],3071:['square','blue'],3073:['square','yellow'],3075:['circle','red'],3077:['circle','blue'],3079:['circle','yellow'],3081:['star','red'],3083:['star','blue'],3085:['star','yellow'],3087:['halfmoon','red'],3089:['halfmoon','blue'],3091:['halfmoon','yellow']};
 const question=puzzle.question.toLowerCase(),colour=/what colour is the (.+)\?/.exec(question),shape=/which shape is (.+)\?/.exec(question);const expected=(colour??shape)?.[1].replaceAll(' ','');assert(expected);const answer=puzzle.models.findIndex(id=>parts[id]?.[colour?0:1]===expected);assert(answer>=0);
 const bounds=await peer.locator('canvas#canvas').boundingBox();await peer.screenshot({path:path.join(output,'native-box.png'),clip:{x:bounds.x,y:bounds.y,width:512,height:334}});
 assert(await peer.evaluate(id=>rs2b0t.actions.ifButton(id),[6562,6563,6564][answer]));await poll(()=>peer.evaluate(()=>!rs2b0t.reader.inventory().some(i=>i.id===3062)));
 evidence.phases.push({name:'ordinary human visible Strange Box and native answer removal',result:'PASS',question:puzzle.question,renderedObjectIds:puzzle.models});save();
 const foreignGenie=await poll(()=>peer.evaluate(()=>rs2b0t.reader.npcs().find(n=>n.name==='Genie')));assert(await peer.evaluate(n=>rs2b0t.input.interactNpc(n.index,1),foreignGenie));
 await delay(1800);assert(!await peer.evaluate(()=>rs2b0t.reader.inventory().some(i=>i.name==='Lamp')));await continueChat(peer);
 const ownGenie=await poll(()=>owner.evaluate(()=>rs2b0t.reader.npcs().find(n=>n.name==='Genie')));assert(await owner.evaluate(n=>rs2b0t.input.interactNpc(n.index,1),ownGenie));await poll(()=>owner.evaluate(()=>rs2b0t.reader.inventory().some(i=>i.name==='Lamp')));await continueChat(owner);
 const status=await control('status');assert.equal(status.humans,2);const bot=status.sessions.find(s=>s.id===wanderId);assert(bot?.active);assert.equal(bot.randomEvent.metrics.encountered,0,'Managed bot must not claim either human-owned event');
 evidence.phases.push({name:'foreign human denied Genie reward, owner rewarded, managed bot ignored human events',result:'PASS',twoNativeHumanSessions:true,managedBotEncountered:0});save();
 await logout(peer);await logout(owner);await control('deactivate',wanderId);await poll(async()=>{const s=await control('status');return s.active===0&&s.sessions.length===0&&s.unresolvedSessions===0&&s.metrics.failedSaves===0;});
 evidence.result='PASS';evidence.nativeLogoutAcknowledged=true;save();console.log('PASS: '+output);
}catch(error){evidence.result='FAIL';evidence.error=error.message;save();throw error;}finally{await browser?.close();}
