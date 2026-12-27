/*
Adapted from rs2b0t mazeGraph.ts, mazeWalk.ts and solveMaze.ts at
27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb. Scene/learned edges replace its
precomputed map and direction table; native receipts remain Hallumina-owned.

MIT License

Copyright (c) 2026 N64Jive

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import ScriptState from '#/engine/script/ScriptState.js';
import {eventContinue} from './RandomEventInteractions.js';
import {observedMazeRoute,MazeWalkProgress} from './MazeRouting.js';
import IfSetText from '#/network/game/server/model/IfSetText.js';
import type ServerGameMessage from '#/network/game/server/ServerGameMessage.js';
import World from '#/engine/World.js';
import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import LocType from '#/cache/config/LocType.js';
import ObjType from '#/cache/config/ObjType.js';
import InvType from '#/cache/config/InvType.js';
import {CoordGrid} from '#/engine/CoordGrid.js';
import {canTravel,reachedLoc} from '#/engine/GameMap.js';
import {CollisionType} from '#/engine/routefinder/index.js';
import {locationAction,cancelAction} from './NativeActions.js';
import {playerVar} from './CombatTargets.js';
import type {ScriptContext,InventoryObservation} from './NativeObservation.js';
import {reconcileItemReceipts,type Items,type ItemChange} from './RandomEventRecovery.js';
export const inMaze=(p:{x:number;z:number;level:number})=>p.level===0&&(p.x>>6)===45&&(p.z>>6)===71;
const key=(x:number,z:number)=>((x-2880)<<6)|(z-4544);
const tile=(n:number)=>({x:2880+(n>>6),z:4544+(n&63),level:0});
const directions=[[-1,0],[0,1],[1,0],[0,-1]];
const bankItems=(p:Player):Items=>new Map((p.getInventory(InvType.getId('bank'))?.items??[]).flatMap((i,slot)=>i?[[`${slot}:${i.id}`,i.count] as const]:[]));
type Door={loc:Loc;type:number;a:number;b:number;id:string};
type Edge={to:number;door?:Door};
type Pending={door?:Door;from:number;to:number;at:number;loc:Loc;identity:NonNullable<ScriptContext['loc']>;done:boolean;started?:boolean;refused?:boolean};
const sameLoc=(a:ScriptContext['loc'],b:{x:number;z:number;level:number;type:number;angle:number;shape:number})=>Boolean(a&&a.x===b.x&&a.z===b.z&&a.level===b.level&&a.type===b.type&&a.angle===b.angle&&a.shape===b.shape);
// Scene observation and native inputs only. No private door-direction parameter,
// reward roll, map edit or position assignment enters navigation.
export class MazeRecovery {
    private seen=new Set<number>();
    private walks=new Map<number,number[]>();
    private doors=new Map<string,Door>();
    private rejected=new Set<string>();
    private attempts=new Map<string,number>();
    private shrine?:Loc;
    private pending?:Pending;
    private moving?:{to:number;at:number;coords:number[];progress:MazeWalkProgress};
    private cooldowns=new Map<string,number>();
    private backtracked=new Set<string>();
    private backtrackPlan?:{door:Door;entry:number;exit:number};
    private resyncs=0;
    private stillLegs=0;
    private lastTile?:number;
    private lastProgressTick?:number;
    private stage='entry';
    private routeLength:number|null=null;
    private busySince?:number;
    private settleUntil=0;
    private failedStands=new Set<number>();
    private lastDoor?:{id:string;from:number;to:number};
    private rootDone=false;
    private exited=false;
    private operations=0;
    private rewardPotential?:number;
    private returnTo:{x:number;z:number;level:number};
    private bank:Items;
    private xp:number[];
    reason:string|null=null;
    lastAttempt:string|null=null;
    lastSuccess:string|null=null;
    readonly metrics={observations:0,walks:0,doorInputs:0,doorCrossings:0,rejections:0,interruptedInputs:0,shrineInputs:0,rewardOperations:0,dialogues:0,budgetWaits:0,discoveryDenied:0,actionDenied:0,resyncs:0,backtracks:0,backtrackAttempts:0,walkRetries:0,shrineRetries:0};
    constructor(p:Player,private started:number,private budget:()=>boolean,private discover:()=>boolean,private input:()=>void){
        this.returnTo=CoordGrid.unpackCoord(playerVar(p,'macro_event_target_coord'));this.bank=bankItems(p);this.xp=[...p.stats];
    }
    private action(){
        if(this.budget())return true;
        this.stage='action_budget';this.metrics.actionDenied++;this.metrics.budgetWaits++;
        return false;
    }
    private routeState(){
        const m=this.metrics,q=this.pending;
        return {stage:this.stage,tile:this.lastTile??null,destination:this.moving?.to??q?.to??null,
            pending:q&&!q.done?q.door?.id??'shrine':null,pendingSince:q&&!q.done?q.at:null,
            lastProgressTick:this.lastProgressTick??null,observations:m.observations,walks:m.walks,
            crossings:m.doorCrossings,rejections:m.rejections,discoveryDenied:m.discoveryDenied,actionDenied:m.actionDenied,
            cooldowns:this.cooldowns.size,resyncs:m.resyncs,routeLength:this.routeLength};
    }
    snapshot(){return {route:this.routeState(),...this.metrics,observedTiles:this.seen.size,rejectedSides:this.rejected.size,coolingSides:this.cooldowns.size,nativeShrineCompleted:this.rootDone,nativeExitCompleted:this.exited,reason:this.reason,lastAttempt:this.lastAttempt,lastSuccess:this.lastSuccess};}
    message(message:ServerGameMessage){
        if(this.pending?.door&&message instanceof IfSetText&&message.text==="I don't think that's the right way.")this.pending.refused=true;
    }
    beforeScript(p:Player,context?:ScriptContext){
        if(this.pending&&!this.pending.door&&sameLoc(context?.loc,this.pending.identity)&&context?.calls.some(c=>c.name==='[oploc1,macro_maze_complete]'&&c.source==='macro_event_maze.rs2')){this.rewardPotential=playerVar(p,'xplamp');this.pending.started=true;}
    }
    inventory(o:InventoryObservation):ItemChange[]|null {
        const p=this.pending;
        if(!p||p.done||p.door||!sameLoc(o.context.loc,p.identity)||o.operation!=='add'||o.inventory!==InvType.INV||
            !o.context.calls.some(c=>c.name==='[oploc1,macro_maze_complete]'&&c.source==='macro_event_maze.rs2')||
            !o.context.calls.some(c=>c.name==='[proc,macro_maze_calc_reward]'&&c.source==='macro_event_maze.rs2'))return null;
        const allowed=['coins','feather','iron_arrow','chaosrune','steel_arrow','deathrune','cert_coal','cert_mithril_ore','naturerune'];
        if(!allowed.includes(ObjType.get(o.item).debugname??'')||o.requested<1||o.delta<0||o.delta>o.requested||++this.operations>3){this.reason='INVALID_NATIVE_MAZE_REWARD';return null;}
        this.metrics.rewardOperations++;return o.delta?[{inventory:o.inventory,id:o.item,count:o.delta}]:[];
    }
    script(p:Player,name:string,source:string|undefined,completed:boolean,context?:ScriptContext){
        if(source!=='macro_event_maze.rs2'||!completed)return;
        if(name==='[mapzoneexit,0_45_71]'&&!inMaze(p)){this.exited=true;return;}
        const pending=this.pending;if(!pending||pending.done||!sameLoc(context?.loc,pending.identity))return;
        if(pending.door&&name==='[oploc1,_macro_maze_wall_door]'){
            if(this.backtrackPlan?.door.id===pending.door.id)this.backtrackPlan=undefined;
            if(inMaze(p)&&key(p.x,p.z)===pending.to){this.lastSuccess=`Maze door ${pending.door.id}`;this.metrics.doorCrossings++;if(this.lastDoor?.id===pending.door.id&&this.lastDoor.to===pending.from)this.metrics.backtracks++;this.lastDoor={id:pending.door.id,from:pending.from,to:pending.to};this.resyncs=0;pending.done=true;}
            else {const id=pending.door.id+':'+pending.from;if(pending.refused){this.rejected.add(id);this.metrics.rejections++;}else {this.metrics.interruptedInputs++;if((this.attempts.get(id)??0)>=2)this.cooldowns.set(id,World.currentTick+12);}pending.done=true;}
        }else if(!pending.door&&name==='[oploc1,macro_maze_complete]'&&!inMaze(p)){
            if(this.rewardPotential===undefined||this.operations!==(this.rewardPotential>0?3:0)){this.reason='NATIVE_MAZE_REWARD_UNVERIFIED';return;}
            this.lastSuccess='Maze shrine';this.rootDone=true;pending.done=true;
        }else if(!pending.door&&name==='[oploc1,macro_maze_complete]'){this.reason='NATIVE_MAZE_COMPLETION_UNVERIFIED';}
    }
    private observe(p:Player){
        const minX=Math.max(2880,p.x-15),maxX=Math.min(2943,p.x+15),minZ=Math.max(4544,p.z-15),maxZ=Math.min(4607,p.z+15);
        for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++)this.seen.add(key(x,z));
        for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){
            const edges:number[]=[];
            for(const [dx,dz] of directions){const t={x:x+dx,z:z+dz,level:0};if(inMaze(t)&&this.seen.has(key(t.x,t.z))&&canTravel(0,x,z,dx,dz,1,0,CollisionType.NORMAL))edges.push(key(t.x,t.z));}
            this.walks.set(key(x,z),edges);
        }
        for(let x=minX&~7;x<=maxX;x+=8)for(let z=minZ&~7;z<=maxZ;z+=8)for(const loc of World.gameMap.getZone(x,z,0).getAllLocsSafe()){
            if(loc.x<minX||loc.x>maxX||loc.z<minZ||loc.z>maxZ||!loc.isValid())continue;
            const type=LocType.get(loc.type),name=type.debugname??'';
            if(name==='macro_maze_complete')this.shrine=loc;
            if(type.op?.[0]?.toLowerCase()!=='open'||!['macro_maze_walllow','macro_maze_walllow_safe1','macro_maze_walllow_safe2','macro_maze_walllow_safe3','macor_maze_walllow_safe4'].includes(name))continue;
            if(loc.shape!==0&&loc.shape!==9)continue;
            const offset=directions[(loc.angle+(loc.shape===9?1:0))%4];
            const other={x:loc.x+offset[0],z:loc.z+offset[1],level:0};if(!inMaze(other))continue;
            const id=`${loc.x}:${loc.z}:${loc.angle}:${loc.shape}`;
            this.doors.set(id,{loc,type:loc.type,a:key(loc.x,loc.z),b:key(other.x,other.z),id});
        }
        this.metrics.observations++;
    }
    private doorAvailable(door:Door,from:number,tick:number){
        const id=door.id+':'+from;
        return !this.rejected.has(id)&&(this.cooldowns.get(id)??0)<=tick;
    }
    private route(p:Player):Edge[]|null {
        const start=key(p.x,p.z),doorEdges=new Map<number,Edge[]>();
        for(const d of this.doors.values())for(const [from,to] of [[d.a,d.b],[d.b,d.a]]){
            if(!this.seen.has(from)||!this.seen.has(to)||!this.doorAvailable(d,from,World.currentTick))continue;
            const es=doorEdges.get(from)??[];es.push({to,door:d});doorEdges.set(from,es);
        }
        return observedMazeRoute<Edge>(start,n=>[...(this.walks.get(n)??[]).map(to=>({to})),...(doorEdges.get(n)??[])],n=>{
            const t=tile(n);return !this.failedStands.has(n)&&Boolean(this.shrine&&reachedLoc(0,t.x,t.z,this.shrine.x,this.shrine.z,this.shrine.width,this.shrine.length,1,this.shrine.angle,this.shrine.shape,LocType.get(this.shrine.type).forceapproach));
        },(n,dist)=>{const t=tile(n);return directions.some(([dx,dz])=>inMaze({x:t.x+dx,z:t.z+dz,level:0})&&!this.seen.has(key(t.x+dx,t.z+dz)))?Math.abs(t.x-2912)+Math.abs(t.z-4576)+dist*0.05:null;});
    }
    private backtrackRoute(p:Player,plan:{door:Door;entry:number;exit:number}):Edge[]|null {
        const walk=observedMazeRoute<Edge>(key(p.x,p.z),n=>(this.walks.get(n)??[]).map(to=>({to})),n=>n===plan.entry,()=>null);
        return walk?[...walk,{to:plan.exit,door:plan.door}]:null;
    }
    private resync(){this.metrics.resyncs++;this.moving=undefined;return ++this.resyncs<=3;}

    tick(p:Player,tick:number):'working'|'complete'|'failed'{
        if(this.reason)return 'failed';
        this.stage='native_script';
        if(inMaze(p)&&this.lastTile!==key(p.x,p.z)){
            this.lastTile=key(p.x,p.z);this.stillLegs=0;this.lastProgressTick=tick;
        }
        if(tick-this.started>1200)return this.fail('NATIVE_MAZE_DEADLINE');
        if(!inMaze(p)){
            this.stage='verify_return';
            if(!this.rootDone)return this.fail('NATIVE_MAZE_COMPLETION_UNVERIFIED');
            if(p.activeScript||p.protect||p.delayed||!this.exited||playerVar(p,'macro_event')!==0)return 'working';
            if(p.x!==this.returnTo.x||p.z!==this.returnTo.z||p.level!==this.returnTo.level||!reconcileItemReceipts(this.bank,bankItems(p),[])||p.stats.some((n,i)=>n!==this.xp[i]))return this.fail('INVALID_NATIVE_MAZE_RETURN');
            return 'complete';
        }
        // Guardian-style event input stays alive independently of the paused
        // activity. Never advance unrelated dialogue or force a delayed input.
        if(p.activeScript?.execution===ScriptState.PAUSEBUTTON){
            const script=p.activeScript,scripts=[script.script,...script.frames.slice(0,script.fp).map(f=>f.script)];
            if(!scripts.some(s=>s.fileName==='macro_event_maze.rs2'))return this.fail('NATIVE_MAZE_UNRELATED_DIALOGUE');
            if(!this.action())return 'working';
            if(eventContinue(p)){this.lastAttempt='Continue Maze dialogue';this.input();this.metrics.dialogues++;this.busySince=undefined;return 'working';}
        }
        if(p.activeScript||p.protect||p.delayed){this.busySince??=tick;if(tick-this.busySince>60)return this.fail('NATIVE_MAZE_ACTION_TIMEOUT');return 'working';}
        this.busySince=undefined;
        this.stage='settle';
        if(tick<this.settleUntil)return 'working';
        for(const [id,until] of this.cooldowns)if(tick>=until){this.cooldowns.delete(id);this.attempts.delete(id);}
        if(this.pending){
            this.stage='pending_input';
            if(this.pending.done){this.pending=undefined;}
            else if(tick-this.pending.at>30){
                cancelAction(p);const q=this.pending;
                if(q.door){this.metrics.interruptedInputs++;const id=q.door.id+':'+q.from;if((this.attempts.get(id)??0)>=2)this.cooldowns.set(id,tick+12);if(!this.resync())return this.fail('NATIVE_MAZE_RESYNC_LIMIT');}
                else {if(q.started||this.operations)return this.fail('NATIVE_MAZE_COMPLETION_UNVERIFIED');this.failedStands.add(q.from);this.metrics.shrineRetries++;}
                this.pending=undefined;this.settleUntil=tick+1;
            }else return 'working';
        }
        if(this.moving){
            this.stage='walking';
            const m=this.moving;
            if(key(p.x,p.z)===m.to){this.moving=undefined;this.settleUntil=tick+1;return 'working';}
            const progress=m.progress.observe(key(p.x,p.z),tick,p.hasWaypoints());
            if(progress==='moving')return 'working';
            if(progress==='retry'&&this.action()){
                // Replan from the actual tile. Replaying stale waypoints could
                // send a relogged/bounced actor back into the wrong cell.
                this.metrics.walkRetries++;cancelAction(p);this.moving=undefined;if(++this.stillLegs>=3){this.stillLegs=0;if(!this.resync())return this.fail('NATIVE_MAZE_RESYNC_LIMIT');}
            }else if(progress==='retry')return 'working';
            else {cancelAction(p);if(!this.resync())return this.fail('NATIVE_MAZE_RESYNC_LIMIT');}
        }
        this.stage='cooldown';
        if(this.backtrackPlan&&!this.doorAvailable(this.backtrackPlan.door,this.backtrackPlan.entry,tick))return 'working';
        if(!this.discover()){
            this.stage='discovery_budget';this.metrics.discoveryDenied++;this.metrics.budgetWaits++;
            return 'working';
        }
        this.stage='observe';this.observe(p);
        let route=this.backtrackPlan?this.backtrackRoute(p,this.backtrackPlan):this.route(p);
        if(!route&&!this.backtrackPlan&&this.lastDoor){
            // solveMaze's bounded previous-door step-back, rebuilt from the
            // observed position. A learned wrong-side edge is never retried.
            const last=this.lastDoor,d=this.doors.get(last.id),id=last.id+':'+last.to;
            if(d&&this.doorAvailable(d,last.to,tick)&&!this.backtracked.has(id)){
                const back=observedMazeRoute<Edge>(key(p.x,p.z),n=>(this.walks.get(n)??[]).map(to=>({to})),n=>n===last.to,()=>null);
                if(back&&this.resync()){this.backtracked.add(id);this.metrics.backtrackAttempts++;this.backtrackPlan={door:d,entry:last.to,exit:last.from};route=[...back,{to:last.from,door:d}];}
            }
        }
        this.routeLength=route?.length??null;
        if(!route){this.stage='no_route';if(this.cooldowns.size)return 'working';if(this.failedStands.size&&this.metrics.shrineInputs<6){this.failedStands.clear();this.settleUntil=tick+2;return 'working';}return this.fail('NO_OBSERVED_MAZE_ROUTE');}
        const first=route[0];
        if(!first){
            this.stage='shrine';
            if(!this.shrine||!this.action())return 'working';
            if(this.metrics.shrineInputs>=6)return this.fail('NATIVE_MAZE_INTERACTION_LIMIT');
            this.lastAttempt='Maze shrine';this.pending={from:key(p.x,p.z),to:-1,at:tick,loc:this.shrine,identity:{x:this.shrine.x,z:this.shrine.z,level:0,type:this.shrine.type,angle:this.shrine.angle,shape:this.shrine.shape},done:false};this.operations=0;this.input();this.metrics.shrineInputs++;
            if(!locationAction(p,this.shrine,1,true)){this.failedStands.add(key(p.x,p.z));this.metrics.shrineRetries++;this.pending=undefined;this.settleUntil=tick+1;}
        }else if(first.door){
            this.stage='door';
            const d=first.door,from=key(p.x,p.z),id=d.id+':'+from;
            if(!this.doorAvailable(d,from,tick))return 'working';
            const loc=World.getLoc(d.loc.x,d.loc.z,0,d.type);if(!loc){this.stage='shared_door_unavailable';return 'working';}
            if(!this.action())return 'working';this.lastAttempt=`Maze door ${d.id}`;this.attempts.set(id,(this.attempts.get(id)??0)+1);this.input();this.metrics.doorInputs++;
            this.pending={door:d,from,to:first.to,at:tick,loc,identity:{x:loc.x,z:loc.z,level:0,type:loc.type,angle:loc.angle,shape:loc.shape},done:false};
            if(!locationAction(p,loc,1,true)){if((this.attempts.get(id)??0)>=2)this.cooldowns.set(id,tick+12);this.metrics.interruptedInputs++;this.pending=undefined;this.settleUntil=tick+1;}
        }else {
            if(!this.action())return 'working';const coords:number[]=[];let from:{x:number;z:number}=p;
            for(const e of route.slice(0,8)){if(e.door)break;const t=tile(e.to);if(!canTravel(0,from.x,from.z,t.x-from.x,t.z-from.z,1,0,CollisionType.NORMAL))break;coords.push(CoordGrid.packCoord(0,t.x,t.z));from=t;}
            if(!coords.length){this.stage='walk_obstructed';return 'working';}
            this.stage='walking';cancelAction(p);p.run=0;p.queueWaypoints(coords);this.moving={to:key(from.x,from.z),at:tick,coords,progress:new MazeWalkProgress(key(p.x,p.z),tick)};this.metrics.walks++;
        }
        return 'working';
    }
    private fail(reason:string):'failed'{this.reason=reason;return 'failed';}
}
