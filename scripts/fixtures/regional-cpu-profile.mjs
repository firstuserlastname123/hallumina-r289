// Bounded, read-only V8 diagnostic on a marked disposable world. No game setters.
// Usage: node regional-cpu-profile.mjs /abs/runtime /abs/evidence label seconds [uptime] [poll]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
const [runtime,directory,label,duration,start='0',poll='0']=process.argv.slice(2),seconds=Number(duration),startUptime=Number(start);
assert(path.isAbsolute(runtime)&&path.isAbsolute(directory)&&/^[a-z][a-z0-9-]{0,40}$/.test(label)&&seconds>=1&&seconds<=300&&Number.isFinite(startUptime)&&startUptime>=0&&startUptime<=14400&&['0','1'].includes(poll));
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-disposable.json'))),{schemaVersion:1});
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const output=path.join(directory,label+'.cpuprofile');assert(!fs.existsSync(output));
let world,origin;
for(let n=0;n<120&&!world;n++){
 for(const f of fs.readdirSync(directory).filter(f=>f.startsWith('bounded-profile.json.')&&f.endsWith('.json'))){
  try{const file=path.join(directory,f),v=JSON.parse(fs.readFileSync(file));if(v.threadId===0&&v.metrics['engine/World.cycle']){world=v;origin=fs.statSync(file).mtimeMs/1000-v.uptime;break;}}catch{}
 }
 if(!world)await delay(1000);
}
assert(world,'world profile not ready');
assert.equal(fs.realpathSync(`/proc/${world.pid}/cwd`),fs.realpathSync(path.join(runtime,'engine')),'wrong world process');
const processStart=()=>fs.readFileSync(`/proc/${world.pid}/stat`,'utf8').split(') ').at(-1).split(' ')[19];
const identity=processStart();
// Defer inspector creation until near the requested window, preserving startup.
await delay(Math.max(0,(startUptime-5-(Date.now()/1000-origin))*1000));
assert.equal(processStart(),identity,'world process identity changed while waiting');
assert.equal(fs.realpathSync(`/proc/${world.pid}/cwd`),fs.realpathSync(path.join(runtime,'engine')));
process.kill(world.pid,'SIGUSR1');await delay(250);
const urls=await fetch('http://127.0.0.1:9229/json/list').then(r=>r.json()),ws=new WebSocket(urls[0].webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
let id=0;const pending=new Map();
ws.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(m.error):p.resolve(m.result);}});
const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(new Error('inspector timeout'));},20000);pending.set(n,{resolve,reject,timer});ws.send(JSON.stringify({id:n,method,params}));});
const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value;
assert.equal(await evaluate('process.pid'),world.pid,'inspector belongs to another process');
await delay(Math.max(0,(startUptime-await evaluate('process.uptime()'))*1000));
const started=new Date().toISOString(),actualStartUptime=await evaluate('process.uptime()');
await call('Profiler.enable');await call('Profiler.setSamplingInterval',{interval:1000});await call('Profiler.start');
const at=performance.now();
const status=()=>new Promise((resolve,reject)=>{const s=net.createConnection(path.join(runtime,'playerbot-control.sock'));let b='';s.setTimeout(20000,()=>s.destroy(new Error('status timeout')));s.on('error',reject);s.on('connect',()=>s.write('{"command":"status"}\n'));s.on('data',c=>b+=c);s.on('end',()=>resolve(JSON.parse(b)));});
try{
 while(performance.now()-at<seconds*1000){await delay(Math.min(1000,seconds*1000-(performance.now()-at)));if(poll==='1')await status();}
 const {profile}=await call('Profiler.stop');fs.writeFileSync(output,JSON.stringify(profile),{mode:0o600,flag:'wx'});
 const metadata={category:'V8 sampled wall-time diagnostic; weights are not exclusive CPU time',started,finished:new Date().toISOString(),requestedSeconds:seconds,requestedStartUptime:startUptime,actualStartUptime,actualEndUptime:await evaluate('process.uptime()'),samplingIntervalUs:1000,statusPolling:poll==='1',samples:profile.samples.length};
 fs.writeFileSync(path.join(directory,label+'.meta.json'),JSON.stringify(metadata,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(JSON.stringify(metadata));
}finally{await call('Profiler.disable');ws.close();}
