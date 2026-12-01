// Native simulation with captured login/save transport. No authentication or
// wall-clock performance claim; actual acceptance uses a separate fresh world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=p=>import(pathToFileURL(`${process.cwd()}/src/${p}.ts`));
const {default:World}=await at('engine/World');
const {default:Font}=await at('cache/config/FontType');
const {default:runtime}=await at('hallumina/PlayerbotRuntime');
const {validateActivities}=await at('hallumina/ActivityConfig');
const {default:InvType}=await at('cache/config/InvType');
const {default:ObjType}=await at('cache/config/ObjType');
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});
const bot=db.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY id LIMIT 1').get();db.close();
const nativeErrors=[];const reportError=console.error.bind(console);
console.error=(...args)=>{nativeErrors.push(args.map(String).join(' '));reportError(...args);};
try {
    Font.load('data/pack');World.reload();World.gameMap.init();
    const traffic=[];
    World.loginThread.postMessage=m=>traffic.push(m);
    // Captured fixture profession context; never rewrite a real durable goal.
    runtime.assignments={read:()=>({activity:'woodcutting',region:'lumbridge'}),remember:()=>{}};
    runtime.world=World;runtime.ready=true;runtime.inventory=[bot];runtime.target=1;
    runtime.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:1}});
    runtime.control({command:'activate',id:bot.id});
    const s=runtime.sessions.get(bot.id);
    runtime.onMessage(World,{type:'headless_login',token:s.token,username:bot.username,reply:0,save:fs.readFileSync(bot.save_ref),staffmodlevel:0,members:true});World.processLogins();
    const p=s.player;assert(p?.isActive);assert.equal(s.controller.activity,'woodcutting');
    const initialXp=p.stats[8];let banked=false,returned=false;
    for(let i=0;i<5000;i++){
        World.currentTick++;p.resetEntity(false);World.processNpcs();runtime.tick(World);World.processPlayers();World.processZones();World.processCleanup();
        const snapshot=s.controller.snapshot(p);
        if (process.env.HALLUMINA_FIXTURE_TRACE==='1' && i%50===0) console.log(JSON.stringify({trace:i,x:p.x,z:p.z,waypointIndex:p.waypointIndex,waypoints:p.waypoints,canAccess:p.canAccess(),busy:p.busy(),protect:p.protect,delayed:p.delayed,script:p.activeScript?.script.name,state:snapshot.state,reason:snapshot.reason}));
        if(snapshot.metrics.logsDeposited>0)banked=true;
        if(banked && snapshot.metrics.logsCollected>snapshot.metrics.logsDeposited){returned=true;break;}
        if(snapshot.reason && !Number.isFinite(s.controller.next))throw new Error(JSON.stringify({tick:World.currentTick,location:{x:p.x,z:p.z},snapshot}));
    }
    assert(banked && returned,JSON.stringify(s.controller.snapshot(p)));
    const snapshot=s.controller.snapshot(p);assert.equal(p.stats[8]-initialXp,snapshot.metrics.logsCollected*250);
    assert(p.invTotal(InvType.INV,ObjType.getId('bronze_axe'))===1);
    assert(snapshot.metrics.nativeScriptErrors===0);
    assert.equal(snapshot.metrics.nativeThreats,0,'Validated route entered native combat');
    assert.equal(snapshot.metrics.completedBankTrips,1);
    assert.deepEqual(nativeErrors,[],'Native simulation logged an engine error');
    // Focused native autosave dispatch while a real activity is running.
    World.savePlayers();assert(traffic.some(m=>m.type==='player_autosave' && m.headlessSession===s.token));
    runtime.control({command:'activity-pause',id:bot.id});runtime.tick(World);assert.equal(p.target,null);assert.equal(s.controller.reason,'PAUSED');
    runtime.control({command:'activity-resume',id:bot.id});assert(!s.controller.paused);
    for(const config of [{enabled:'true'},{woodcutting:{maxActive:1.5}},{woodcutting:{enabled:1}},{discoveryBudgetPerTick:0},{woodcutting:{unknown:true}},JSON.parse('{"__proto__":{}}')])assert.throws(()=>validateActivities(config));
    console.log(JSON.stringify({type:'captured-transport-native-full-loop',tick:World.currentTick,location:{x:p.x,z:p.z},snapshot,autosave:true,paused:true,configuration:true}));process.exit(0);
} catch(e){console.error(e);process.exit(1);}
