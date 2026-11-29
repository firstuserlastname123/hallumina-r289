// Endurance on an already prepared disposable acceptance world only. Never
// provisions accounts, changes saves, speeds ticks or attaches to a live server.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn,spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { root,manifest } from './verify-upstreams.mjs';
import { runtimeInfo,lock,assertStopped } from './runtime-lib.mjs';
const {runtime,engine,config}=runtimeInfo();
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const directory=runtime+'-autosave-evidence';fs.mkdirSync(directory,{mode:0o700});
const release=lock(runtime);await assertStopped(config);
const activityFile=path.join(engine,'data/config/playerbot-activities.json'),previous=fs.existsSync(activityFile)?fs.readFileSync(activityFile):null;
fs.writeFileSync(activityFile,JSON.stringify({enabled:true,woodcutting:{enabled:true,maxActive:1}}),{mode:0o600});release();
const registry=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});const bot=registry.prepare('SELECT id,username,account_id,save_ref FROM playerbot ORDER BY id LIMIT 1').get();registry.close();
const database=new DatabaseSync(path.join(engine,'db.sqlite'),{readOnly:true});
const owner=()=>database.prepare('SELECT logged_in FROM account_login WHERE account_id=? AND profile=?').get(bot.account_id,'main')?.logged_in??0;
const evidence={started:new Date().toISOString(),pins:manifest.upstreams,result:'RUNNING',samples:[]};
const persist=()=>fs.writeFileSync(path.join(directory,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
const file=path.join(directory,'server.log'),fd=fs.openSync(file,'wx',0o600);
const child=spawn(process.execPath,[path.join(root,'scripts/runtime.mjs'),'start'],{cwd:root,env:{...process.env,HALLUMINA_PLAYERBOT_POPULATION:'1',HALLUMINA_PLAYERBOT_PILOT:'0'},stdio:['ignore',fd,fd]});fs.closeSync(fd);
const closed=new Promise(resolve=>child.once('close',resolve));
async function control(command,id){return new Promise((resolve,reject)=>{let data='';const socket=net.createConnection(path.join(runtime,'playerbot-control.sock'));socket.setTimeout(5000,()=>socket.destroy(new Error('Control timeout')));socket.on('error',reject);socket.on('connect',()=>socket.write(JSON.stringify({command,...(id?{id}:{})})+'\n'));socket.on('data',chunk=>data+=chunk);socket.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});}
async function poll(label,fn,timeout){const end=Date.now()+timeout;while(Date.now()<end){assert.equal(child.exitCode,null,`World exited during ${label}`);const value=await fn();if(value)return value;await delay(1000);}throw new Error(label+' timed out');}
function inspect(){const result=spawnSync(process.execPath,['--import','tsx',path.join(root,'hallumina/inspect-save.mjs'),bot.username],{cwd:engine,env:process.env,encoding:'utf8',timeout:30000});assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout);}
try{
    await poll('native readiness',async()=>{try{return fs.existsSync(path.join(runtime,'playerbot-control.sock')) && (await control('status')).ready;}catch{return false;}},90000);
    evidence.initial=inspect();assert((await control('activate',bot.id)).ok);
    const initialMtime=fs.statSync(path.join(engine,bot.save_ref)).mtimeMs;
    await poll('native 15-minute autosave',async()=>{
        const s=await control('status');const a=s.sessions.find(s=>s.id===bot.id)?.activity;
        if(!evidence.samples.length || s.tick-evidence.samples.at(-1).tick>=10){evidence.samples.push({tick:s.tick,activity:a,performance:s.performance,failedSaves:s.metrics.failedSaves,unresolved:s.unresolvedSessions});persist();}
        assert.equal(s.metrics.failedSaves,0);assert.equal(s.unresolvedSessions,0);if(a)assert.equal(a.metrics.nativeScriptErrors,0);
        if(s.tick>=1502 && fs.statSync(path.join(engine,bot.save_ref)).mtimeMs>initialMtime){assert.equal(s.active,1);assert.equal(owner(),config.node.id);evidence.atAutosave=s;evidence.autosaved=inspect();return true;}
        return false;
    },1000000);
    assert(evidence.autosaved.xpTenths[8]>evidence.initial.xpTenths[8]);
    assert(evidence.atAutosave.sessions[0].activity.metrics.logsDeposited>0);
    evidence.result='PASS';console.log('PASS: native autosave observed after 1500 unaccelerated ticks while authenticated woodcutting ownership remained held');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{
    child.kill('SIGTERM');let timer;
    try{await Promise.race([closed,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Graceful shutdown timeout')),90000);})]);assert.equal(child.exitCode,0);assert.equal(owner(),0);evidence.afterLogout=inspect();if(evidence.autosaved)assert(evidence.afterLogout.xpTenths[8]>=evidence.autosaved.xpTenths[8]);}
    catch(error){evidence.result='FAIL';evidence.shutdownError=error.message;}
    clearTimeout(timer);database.close();
    const unlock=lock(runtime);try{await assertStopped(config);if(previous)fs.writeFileSync(activityFile,previous);else fs.unlinkSync(activityFile);}finally{unlock();}
    evidence.finished=new Date().toISOString();persist();if(evidence.result!=='PASS')process.exitCode=1;
}
