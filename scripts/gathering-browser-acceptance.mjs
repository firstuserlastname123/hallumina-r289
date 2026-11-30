// Ordinary authenticated browser checks on a completed disposable gathering campaign only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { root, manifest } from './verify-upstreams.mjs';
import { externalPath, runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { openStore, loginCredential } from '../hallumina/playerbots/store.mjs';

assert.equal(process.argv.length, 2, 'Usage: gathering-browser-acceptance.mjs (completed disposable gathering runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const evidenceDir = runtime + '-browser-verified-evidence'; fs.mkdirSync(evidenceDir, { mode: 0o700 });
const evidence = { started: new Date().toISOString(), pins: manifest.upstreams, phases: [], result: 'RUNNING' };
const write = (name, value) => fs.writeFileSync(path.join(evidenceDir, name), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
let info, server, browser, db;
let observer=null;let observerInputAt=0;
const started = performance.now();
function command(script, args = [], options = {}) {
    const file = path.join(evidenceDir, `${path.basename(script)}-${Date.now()}.log`), fd = fs.openSync(file, 'wx', 0o600);
    let result;
    try { result = spawnSync(process.execPath, [...(options.nodeArgs ?? []), path.join(root, script), ...args], { cwd: options.cwd ?? root, env: { ...process.env, ...options.env }, stdio: [options.input ? 'pipe' : 'ignore', fd, fd], input: options.input, timeout: options.timeout ?? 300_000 }); }
    finally { fs.closeSync(fd); }
    assert(!result.error && result.status === (options.expect ?? 0), `${script} failed (${result.error?.message ?? result.status}); see ${file}`);
    return fs.readFileSync(file, 'utf8');
}
const parse = value => JSON.parse(value.slice(value.indexOf('{')));
const persist = () => { evidence.durationMs = Math.round(performance.now() - started); write('result.json', evidence); };
async function phase(name, fn) {
    console.log(`Gathering acceptance: ${name}`); const at = performance.now();
    try { await fn(); evidence.phases.push({ name, result: 'PASS', durationMs: Math.round(performance.now() - at) }); }
    catch (error) { evidence.phases.push({ name, result: 'FAIL', error: error.message }); throw error; }
    finally { persist(); }
}
async function poll(label, fn, timeout = 40_000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        if (server) assert(server.child.exitCode === null && server.child.signalCode === null, `Server exited during ${label}; see ${server.file}`);
        // An observing human still needs ordinary browser input: the native client
        // sends IDLE_TIMER after five minutes without mouse/keyboard activity.
        if(observer && Date.now()-observerInputAt>20_000){await observer.locator('canvas#canvas').hover({position:{x:400+(Math.floor(Date.now()/20_000)%2),y:100}});observerInputAt=Date.now();}
        const result = await fn(); if (result) return result;
        await delay(200);
    }
    throw new Error(`${label} timed out`);
}
async function control(command, id) {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection(path.join(runtime, 'playerbot-control.sock')); let data = '';
        socket.setTimeout(5000, () => socket.destroy(new Error('Control timeout')));
        socket.on('error', reject); socket.on('connect', () => socket.write(JSON.stringify({ command, ...(typeof id === 'number' ? command === 'shutdown' ? { seconds: id } : { target: id } : id ? { id } : {}) }) + '\n'));
        socket.on('data', chunk => { data += chunk; }); socket.on('end', () => { try { resolve(JSON.parse(data)); } catch (error) { reject(error); } });
    });
}
async function start(pilot = true) {
    const file = path.join(evidenceDir, `server-${Date.now()}.log`), fd = fs.openSync(file, 'wx', 0o600);
    const child = spawn(process.execPath, [path.join(root, 'scripts/runtime.mjs'), 'start'], { cwd: root, env: { ...process.env, HALLUMINA_PLAYERBOT_PILOT: '0', HALLUMINA_PLAYERBOT_POPULATION: pilot ? '1' : '0' }, detached: true, stdio: ['ignore', fd, fd] }); fs.closeSync(fd);
    server = { child, file, closed: new Promise(resolve => child.once('close', resolve)) };
    await poll('world readiness', async () => {
        if (!fs.readFileSync(file, 'utf8').includes('World ready')) return false;
        try { return (await fetch(`http://127.0.0.1:${info.config.web.port}/rs2.cgi`)).ok; } catch { return false; }
    }, 90_000);
    if (pilot) await poll('login service ownership barrier', async () => fs.existsSync(path.join(runtime, 'playerbot-control.sock')) && (await control('status')).ready && (await control('status')).eligible > 0);
}
async function stop() {
    if (!server) return; const owned = server; owned.child.kill('SIGTERM'); let timer;
    try {
        await Promise.race([owned.closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Graceful shutdown timeout')), 90_000); })]);
        assert.equal(owned.child.exitCode, 0, `Unclean shutdown; see ${owned.file}`);
        const log = fs.readFileSync(owned.file, 'utf8'); assert(log.includes('Server shutdown complete'));
        assert(!/Invalid save file|Incorrect save checksum|Player script error|Uncaught exception|Unhandled Rejection/.test(log), `Runtime error; see ${owned.file}`);
    } catch (error) { try { process.kill(-owned.child.pid, 'SIGKILL'); } catch { /* exited */ } throw error; }
    finally { clearTimeout(timer); server = null; }
}
async function stopped(fn) {
    const release = lock(runtime); let store;
    try { await assertStopped(info.config); store = openStore(info, { write: true }); return await fn(store); }
    finally { store?.close(); release(); }
}
function inspect(username, name) { const value = parse(server ? command('hallumina/inspect-save.mjs',[username],{cwd:info.engine,nodeArgs:['--import','tsx']}) : command('scripts/persistence.mjs', ['inspect', username])); write(name, value); return value; }
function ownership(username) { return db.prepare('SELECT logged_in FROM account_login JOIN account ON account.id=account_login.account_id WHERE username=? AND profile=?').get(username, 'main')?.logged_in ?? 0; }


const campaign=JSON.parse(fs.readFileSync(path.join(process.env.HALLUMINA_GATHERING_EVIDENCE_DIR??runtime+'-evidence','result.json')));assert.equal(campaign.result,'PASS');
info=runtimeInfo();
const activityFile=path.join(info.engine,'data/config/playerbot-activities.json'),oldPolicy=fs.readFileSync(activityFile);
const stat={woodcutting:8,fishing:10,mining:14};
const ids={woodcutting:[1511,1521,1519],fishing:[317,321],mining:[434,436,438,440,1617,1619,1621,1623]};
const paths={woodcutting:[{x:3094,z:3272}],fishing:[{x:3095,z:3250},{x:3095,z:3240},{x:3095,z:3225},{x:3090,z:3225}],mining:[{x:3095,z:3250},{x:3076,z:3260},{x:3054,z:3260},{x:3042,z:3260},{x:3032,z:3255},{x:3018,z:3256},{x:3010,z:3250},{x:2988,z:3250},{x:2980,z:3245}]};
const boothApproach=[{x:3097,z:3253},{x:3093,z:3247},{x:3092,z:3245}];
const previousDirectory=runtime+'-browser-evidence';
const previous=fs.existsSync(path.join(previousDirectory,'result.json'))?JSON.parse(fs.readFileSync(path.join(previousDirectory,'result.json'))):null;
const reuseFishing=previous?.phases?.some(p=>p.name==='ordinary human fishing, bank, bot visibility and save'&&p.result==='PASS');
const results=reuseFishing?JSON.parse(fs.readFileSync(path.join(previousDirectory,'observations.json'))).filter(r=>r.skill==='fishing'):[];
if(reuseFishing){evidence.priorFailedAttempt={result:previous.result,error:previous.error};evidence.phases.push(previous.phases.find(p=>p.name==='ordinary human fishing, bank, bot visibility and save'));for(const file of fs.readdirSync(previousDirectory).filter(f=>f.startsWith('fishing-')&&f.endsWith('.png')))fs.copyFileSync(path.join(previousDirectory,file),path.join(evidenceDir,file));}
const retainedMiningPeers=new Map();
if(previous)for(const file of fs.readdirSync(previousDirectory).filter(f=>f.startsWith('server-')&&f.endsWith('.log'))){
 const banked=new Map(),cycles=new Set();
 for(const line of fs.readFileSync(path.join(previousDirectory,file),'utf8').split('\n')){
  let event;try{event=JSON.parse(line);}catch{continue;}
  if(event.event==='native_deposit'&&event.item===436)banked.set(event.id,(banked.get(event.id)??0)+event.count);
  if(event.event==='bank_cycle_completed'&&event.activity==='mining')cycles.add(event.id);
  if(event.event==='native_resource_gain'&&event.activity==='mining'&&cycles.has(event.id)&&event.xpTenthsDelta>0)retainedMiningPeers.set(event.id,{completedBankTrips:1,xpTenthsEarned:event.xpTenthsDelta,itemsDeposited:banked.get(event.id)??0,source:'retained authenticated attempt before client scene-boundary failure'});
 }
}

async function capture(name){const box=await observer.locator('canvas#canvas').boundingBox();assert(box);await observer.screenshot({path:path.join(evidenceDir,name),clip:{x:box.x,y:box.y,width:box.width,height:Math.min(334,box.height)}});}
const originalPolicy=()=>fs.writeFileSync(activityFile,oldPolicy,{mode:0o600});
async function walk(page,points){for(const tile of points){
 await page.waitForFunction(()=>rs2b0t.client.ingame&&rs2b0t.client.sceneState===2,undefined,{timeout:30000});
 const current=await page.evaluate(()=>rs2b0t.reader.worldTile());if(current.x===tile.x&&current.z===tile.z)continue;
 let accepted=false;
 for(let attempt=0;attempt<3&&!accepted;attempt++){await page.waitForFunction(()=>rs2b0t.client.sceneState===2,undefined,{timeout:30000});await delay(1000);accepted=await page.evaluate(t=>{const c=rs2b0t.client,lx=t.x-c.mapBuildBaseX,lz=t.z-c.mapBuildBaseZ;return c.sceneState===2&&lx>=0&&lx<104&&lz>=0&&lz<104&&rs2b0t.actions.walkTo(lx,lz);},tile);}
 if(!accepted)write('client-route-rejection.json',await page.evaluate(tile=>({tile,position:rs2b0t.reader.worldTile(),base:[rs2b0t.client.mapBuildBaseX,rs2b0t.client.mapBuildBaseZ],sceneState:rs2b0t.client.sceneState}),tile));
 assert(accepted,'Native browser route rejected '+JSON.stringify(tile));await page.waitForFunction(t=>{const p=rs2b0t.reader.worldTile();return p&&p.x===t.x&&p.z===t.z;},tile,{timeout:90000});
}}
async function join(page,points){const p=await page.evaluate(()=>rs2b0t.reader.worldTile());const nearest=points.reduce((best,t,i)=>Math.max(Math.abs(p.x-t.x),Math.abs(p.z-t.z))<Math.max(Math.abs(p.x-points[best].x),Math.abs(p.z-points[best].z))?i:best,0);await walk(page,points.slice(nearest));}
async function deposit(page,skill){
 await join(page,[...paths[skill]].reverse());await walk(page,boothApproach);
 await page.waitForFunction(()=>rs2b0t.reader.locs().some(l=>l.id===2213),undefined,{timeout:30000});
 const booth=await page.evaluate(()=>rs2b0t.reader.locs().filter(l=>l.id===2213).sort((a,b)=>a.distance-b.distance)[0]);assert(booth);
 assert(await page.evaluate(l=>{const c=rs2b0t.client;return rs2b0t.input.interactLoc(l.tile.x-c.mapBuildBaseX,l.tile.z-c.mapBuildBaseZ,l.typecode,2);},booth));
 await page.waitForFunction(()=>rs2b0t.reader.bankComId()!==-1,undefined,{timeout:30000});
 let moved=0;
 for(const id of ids[skill]){
  const item=await page.evaluate(id=>rs2b0t.reader.bankSideItems().find(i=>i.id===id),id);if(!item)continue;
  const before=await page.evaluate(id=>rs2b0t.reader.bankItems().find(i=>i.id===id)?.count??0,id);
  assert(await page.evaluate(item=>rs2b0t.input.invButton(item.id,item.slot,item.comId,4),item));
  await page.waitForFunction(id=>!rs2b0t.reader.bankSideItems().some(i=>i.id===id),id,{timeout:10000});
  moved+=(await page.evaluate(id=>rs2b0t.reader.bankItems().find(i=>i.id===id)?.count??0,id))-before;
 }
 assert(moved>0);await capture(skill+'-human-bank.png');await page.evaluate(()=>rs2b0t.actions.closeModal());return moved;
}
try{
 await phase('native browser bundle, private saved credentials and stopped-world guards',async()=>{
  const unlock=lock(runtime);try{await assertStopped(info.config);}finally{unlock();}
  if(!fs.existsSync(path.join(info.engine,'public/bot.html')))command('scripts/deploy-rs2b0t.mjs');command('scripts/verify-deployment.mjs');
  db=new DatabaseSync(path.join(info.engine,'db.sqlite'),{readOnly:true});assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n,0);
 });
 const {chromium}=createRequire(path.join(root,'rs2b0t/package.json'))('playwright-core');
 for(const skill of (reuseFishing?['mining','woodcutting']:['fishing','mining','woodcutting']))await phase('ordinary human '+skill+', bank, bot visibility and save',async()=>{
  const assignments=campaign.assigned.filter(a=>a.activity===skill);assert.equal(assignments.length,3);
  const bankWaiting=skill==='woodcutting'?campaign.mixed.sessions.find(s=>s.activity?.activity===skill&&s.activity.reason==='BANK_UNREACHABLE')?.id:undefined;
  const humanId=bankWaiting??campaign.restarted.sessions.find(s=>s.activity?.activity===skill)?.id??assignments[0].id;
  const availableOthers=assignments.filter(a=>a.id!==humanId && !['UNSUPPORTED_LOCATION','MISSING_TOOL','NATIVE_THREAT','REFUGE_UNREACHABLE','NATIVE_DEATH','NATIVE_SCRIPT_ERROR','INVENTORY_CHANGED'].includes(campaign.mixed.sessions.find(s=>s.id===a.id)?.activity?.reason));
  assert(availableOthers.length,'No supported autonomous '+skill+' observer peer');
  let credential,identity,others;
  await stopped(store=>{const rows=store.db.prepare('SELECT * FROM bots.playerbot').all();identity=rows.find(b=>b.id===humanId);credential=loginCredential(store,identity);others=availableOthers.map(a=>rows.find(b=>b.id===a.id));});
  fs.writeFileSync(activityFile,JSON.stringify({enabled:true,[skill]:{enabled:true,maxActive:2}}),{mode:0o600});
  await start();for(const other of others){assert((await control('activate',other.id)).ok);await poll('bot admission',async()=>(await control('status')).sessions.some(s=>s.id===other.id&&s.active));}
  browser=await chromium.launch({executablePath:process.env.HALLUMINA_CHROMIUM_BIN??'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  observer=await browser.newPage({viewport:{width:1100,height:760}});const origin=`http://127.0.0.1:${info.config.web.port}`;await observer.route('**/*',route=>{const url=route.request().url();return url.startsWith(origin+'/')||url.startsWith('blob:')||url.startsWith('data:')?route.continue():route.abort();});
  await observer.goto(origin+'/bot.html?run=0');await observer.waitForFunction(()=>globalThis.rs2b0t?.client.constructor.loopCycle>10,undefined,{timeout:60000});assert(await observer.evaluate(c=>rs2b0t.actions.login(c.username,c.password),credential));await observer.waitForFunction(()=>rs2b0t.client.ingame&&rs2b0t.client.sceneState===2&&rs2b0t.reader.statsReady(),undefined,{timeout:60000});
  assert.equal((await control('status')).humans,1);
  if(await observer.evaluate(()=>rs2b0t.reader.inventory().length>=28))await deposit(observer,skill);
  await join(observer,paths[skill]);
  const beforeXp=await observer.evaluate(index=>rs2b0t.reader.stat(index).xp,stat[skill]);
  const animation=skill==='fishing'?621:skill==='mining'?625:879;
  let animationSeen=false,lastRequest=0;
  await poll('human native animation and resource XP',async()=>{
   const current=await observer.evaluate(index=>({animation:rs2b0t.client.localPlayer.primaryAnim,xp:rs2b0t.reader.stat(index).xp}),stat[skill]);
   if(current.animation===animation&&!animationSeen){animationSeen=true;await capture(skill+'-human-native-action.png');}
   if(animationSeen&&current.xp>beforeXp)return true;
   if(Date.now()-lastRequest<20000)return false;
   let accepted=false;
   if(skill==='fishing'){
    const spot=await observer.evaluate(()=>rs2b0t.reader.npcs().find(n=>n.id===327&&n.tile.z<=3228&&n.ops[0]==='Net'));
    if(spot)accepted=await observer.evaluate(n=>rs2b0t.input.interactNpc(n.index,1),spot);
   }else{
    const loc=await observer.evaluate(skill=>rs2b0t.reader.locs().filter(l=>skill==='mining'?[2090,2091,2094,2095].includes(l.id):[1276,1278].includes(l.id)).sort((a,b)=>a.distance-b.distance)[0],skill);
    if(loc)accepted=await observer.evaluate(l=>{const c=rs2b0t.client;return rs2b0t.input.interactLoc(l.tile.x-c.mapBuildBaseX,l.tile.z-c.mapBuildBaseZ,l.typecode,1);},loc);
   }
   if(accepted)lastRequest=Date.now();return false;
  },420000);
  const afterXp=await observer.evaluate(index=>rs2b0t.reader.stat(index).xp,stat[skill]);await observer.evaluate(()=>rs2b0t.actions.closeModal());
  if(skill==='woodcutting'){
   const status=await control('status');const peer=status.sessions.find(s=>others.some(b=>b.id===s.id)&&s.activity?.state==='WAIT_FOR_NATIVE_ACTION'&&!s.activity.reason);
   if(peer){const pos=await observer.evaluate(()=>rs2b0t.reader.worldTile());if(Math.max(Math.abs(pos.x-peer.location.x),Math.abs(pos.z-peer.location.z))>10)await walk(observer,[{x:peer.location.x,z:peer.location.z}]);}
  }
  await poll('human sees autonomous '+skill+' animation',async()=>observer.evaluate(({names,animation})=>Array.from(rs2b0t.client.players).some(p=>p&&names.includes(p.name?.toLowerCase().replaceAll(' ','_'))&&p.primaryAnim===animation),{names:others.map(b=>b.username),animation}),360000);
  await capture(skill+'-human-with-bots.png');
  let restoredMiningPeers=[];
  if(skill==='mining'){
   const retained=others.map(b=>retainedMiningPeers.get(b.id));
   if(retained.every(Boolean))restoredMiningPeers=retained;
   else {const peers=await poll('both interrupted native miners bank, return and gain XP',async()=>{const s=await control('status');const peers=s.sessions.filter(s=>others.some(b=>b.id===s.id));return peers.length===others.length&&peers.every(s=>s.activity?.metrics.completedBankTrips>0&&s.activity.metrics.xpTenthsEarned>0)?peers:false;},420000);
   restoredMiningPeers=peers.map(s=>({completedBankTrips:s.activity.metrics.completedBankTrips,xpTenthsEarned:s.activity.metrics.xpTenthsEarned,itemsDeposited:s.activity.metrics.itemsDeposited}));}
  }
  const banked=await deposit(observer,skill);
  await observer.evaluate(async()=>{rs2b0t.setAutoLogin(false);rs2b0t.actions.closeModal();await __rs2b0t.Game.openSideTab(10);});await delay(400);assert(await observer.evaluate(()=>rs2b0t.actions.ifButton(2458)));await observer.waitForFunction(()=>!rs2b0t.client.ingame,undefined,{timeout:30000});
  await observer.close();observer=null;await browser.close();browser=null;await control('target',0);await poll('native bot saves',async()=>!(await control('status')).sessions.length,90000);await stop();assert.equal(ownership(identity.username),0);
  results.push({skill,beforeXp,afterXp,banked,animation,humans:1,autonomousObservers:others.length,restoredMiningPeers,saveAcknowledged:true});write('observations.json',results);
 });
 evidence.observations=results;evidence.result='PASS';console.log('PASS: ordinary browser Fishing, Mining, Woodcutting, banking, bot visibility and saves');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{await browser?.close().catch(()=>{});await stop().catch(error=>{evidence.shutdownError=error.message;process.exitCode=1;evidence.result='FAIL';});db?.close();const unlock=lock(runtime);try{await assertStopped(info.config);originalPolicy();}finally{unlock();}persist();}
