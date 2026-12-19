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
type Pending={door?:Door;from:number;to:number;at:number;loc:Loc;identity:NonNullable<ScriptContext['loc']>;done:boolean;refused?:boolean};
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
    private moving?:{to:number;at:number};
    private rootDone=false;
    private exited=false;
    private operations=0;
    private rewardPotential?:number;
    private returnTo:{x:number;z:number;level:number};
    private bank:Items;
    private xp:number[];
    reason:string|null=null;
    readonly metrics={observations:0,walks:0,doorInputs:0,doorCrossings:0,rejections:0,interruptedInputs:0,shrineInputs:0,rewardOperations:0};
    constructor(p:Player,private started:number,private budget:()=>boolean,private discover:()=>boolean,private input:()=>void){
        this.returnTo=CoordGrid.unpackCoord(playerVar(p,'macro_event_target_coord'));this.bank=bankItems(p);this.xp=[...p.stats];
    }
    snapshot(){return {...this.metrics,observedTiles:this.seen.size,rejectedSides:this.rejected.size,nativeShrineCompleted:this.rootDone,nativeExitCompleted:this.exited,reason:this.reason};}
    message(message:ServerGameMessage){
        if(this.pending?.door&&message instanceof IfSetText&&message.text==="I don't think that's the right way.")this.pending.refused=true;
    }
    beforeScript(p:Player,context?:ScriptContext){
        if(this.pending&&!this.pending.door&&sameLoc(context?.loc,this.pending.identity)&&context?.calls.some(c=>c.name==='[oploc1,macro_maze_complete]'&&c.source==='macro_event_maze.rs2'))this.rewardPotential=playerVar(p,'xplamp');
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
            if(inMaze(p)&&key(p.x,p.z)===pending.to){this.metrics.doorCrossings++;pending.done=true;}
            else {const id=pending.door.id+':'+pending.from;if(pending.refused){this.rejected.add(id);this.metrics.rejections++;}else {this.metrics.interruptedInputs++;if((this.attempts.get(id)??0)>=2)this.rejected.add(id);}pending.done=true;}
        }else if(!pending.door&&name==='[oploc1,macro_maze_complete]'&&!inMaze(p)){
            if(this.rewardPotential===undefined||this.operations!==(this.rewardPotential>0?3:0)){this.reason='NATIVE_MAZE_REWARD_UNVERIFIED';return;}
            this.rootDone=true;pending.done=true;
        }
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
    private route(p:Player):Edge[]|null {
        const start=key(p.x,p.z),queue=[start],parent=new Map<number,{from:number;edge:Edge}>(),dist=new Map([[start,0]]),doorEdges=new Map<number,Edge[]>();
        for(const d of this.doors.values())for(const [from,to] of [[d.a,d.b],[d.b,d.a]]){
            if(!this.seen.has(from)||!this.seen.has(to)||this.rejected.has(d.id+':'+from)||(this.attempts.get(d.id+':'+from)??0)>=2)continue;
            const es=doorEdges.get(from)??[];es.push({to,door:d});doorEdges.set(from,es);
        }
        let goal:number|undefined,frontier:number|undefined,best=Infinity;
        for(let i=0;i<queue.length&&i<4096;i++){
            const n=queue[i],t=tile(n);
            if(this.shrine&&reachedLoc(0,t.x,t.z,this.shrine.x,this.shrine.z,this.shrine.width,this.shrine.length,1,this.shrine.angle,this.shrine.shape,LocType.get(this.shrine.type).forceapproach)){goal=n;break;}
            if(directions.some(([dx,dz])=>inMaze({x:t.x+dx,z:t.z+dz,level:0})&&!this.seen.has(key(t.x+dx,t.z+dz)))){
                const score=Math.abs(t.x-2912)+Math.abs(t.z-4576)+(dist.get(n)??0)*0.05;
                if(score<best){best=score;frontier=n;}
            }
            for(const e of [...(this.walks.get(n)??[]).map(to=>({to} as Edge)),...(doorEdges.get(n)??[])])if(!dist.has(e.to)){
                dist.set(e.to,(dist.get(n)??0)+1);parent.set(e.to,{from:n,edge:e});queue.push(e.to);
            }
        }
        goal??=frontier;if(goal===undefined)return null;
        const edges:Edge[]=[];while(goal!==start){const q=parent.get(goal);if(!q)return null;edges.push(q.edge);goal=q.from;}return edges.reverse();
    }
    tick(p:Player,tick:number):'working'|'complete'|'failed'{
        if(this.reason)return 'failed';
        if(tick-this.started>1200)return this.fail('NATIVE_MAZE_DEADLINE');
        if(!inMaze(p)){
            if(!this.rootDone)return this.fail('NATIVE_MAZE_COMPLETION_UNVERIFIED');
            if(p.activeScript||p.protect||p.delayed||!this.exited||playerVar(p,'macro_event')!==0)return 'working';
            if(p.x!==this.returnTo.x||p.z!==this.returnTo.z||p.level!==this.returnTo.level||!reconcileItemReceipts(this.bank,bankItems(p),[])||p.stats.some((n,i)=>n!==this.xp[i]))return this.fail('INVALID_NATIVE_MAZE_RETURN');
            return 'complete';
        }
        if(p.activeScript||p.protect||p.delayed)return 'working';
        if(this.pending){
            if(this.pending.done){this.pending=undefined;}
            else if(tick-this.pending.at>30){cancelAction(p);const q=this.pending;if(q.door){this.metrics.interruptedInputs++;const id=q.door.id+':'+q.from;if((this.attempts.get(id)??0)>=2)this.rejected.add(id);}else return this.fail('NATIVE_MAZE_COMPLETION_UNVERIFIED');this.pending=undefined;}
            else return 'working';
        }
        if(this.moving){if(key(p.x,p.z)===this.moving.to)this.moving=undefined;else if(p.hasWaypoints()&&tick-this.moving.at<30)return 'working';else {cancelAction(p);this.moving=undefined;}}
        if(!this.discover())return 'working';this.observe(p);
        const route=this.route(p);if(!route)return this.fail('NO_OBSERVED_MAZE_ROUTE');
        const first=route[0];
        if(!first){
            if(!this.shrine||!this.budget())return 'working';
            if(this.metrics.shrineInputs>=2)return this.fail('NATIVE_MAZE_INTERACTION_LIMIT');
            this.pending={from:key(p.x,p.z),to:-1,at:tick,loc:this.shrine,identity:{x:this.shrine.x,z:this.shrine.z,level:0,type:this.shrine.type,angle:this.shrine.angle,shape:this.shrine.shape},done:false};this.operations=0;this.input();this.metrics.shrineInputs++;
            if(!locationAction(p,this.shrine,1,true))this.pending=undefined;
        }else if(first.door){
            const d=first.door,from=key(p.x,p.z),id=d.id+':'+from;
            const loc=World.getLoc(d.loc.x,d.loc.z,0,d.type);if(!loc){return 'working';}
            if(!this.budget())return 'working';this.attempts.set(id,(this.attempts.get(id)??0)+1);this.input();this.metrics.doorInputs++;
            this.pending={door:d,from,to:first.to,at:tick,loc,identity:{x:loc.x,z:loc.z,level:0,type:loc.type,angle:loc.angle,shape:loc.shape},done:false};
            if(!locationAction(p,loc,1,true)){this.rejected.add(id);this.pending=undefined;}
        }else {
            if(!this.budget())return 'working';const coords:number[]=[];let from:{x:number;z:number}=p;
            for(const e of route.slice(0,8)){if(e.door)break;const t=tile(e.to);if(!canTravel(0,from.x,from.z,t.x-from.x,t.z-from.z,1,0,CollisionType.NORMAL))break;coords.push(CoordGrid.packCoord(0,t.x,t.z));from=t;}
            if(!coords.length)return 'working';cancelAction(p);p.run=0;p.queueWaypoints(coords);this.moving={to:key(from.x,from.z),at:tick};this.metrics.walks++;
        }
        return 'working';
    }
    private fail(reason:string):'failed'{this.reason=reason;return 'failed';}
}
