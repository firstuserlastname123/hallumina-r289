import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import InvType from '#/cache/config/InvType.js';
import type Player from '#/engine/entity/Player.js';
import {assertAncestry} from './paths.mjs';
import {playerVar} from './CombatTargets.js';
import {eventItems,itemChanges,deathReceipt,reconcileItemReceipts,type Items,type ItemChange} from './RandomEventRecovery.js';
import type {EventKind} from './RandomEventRegistry.js';

export type EventHold={kind:EventKind;id:number;reason:string;maze?:{ticks:number;inputs:number}};
export type RecoveryRecord={schemaVersion:1;windowAt:number;attempts:number;death?:string;event?:EventHold};
// Private control intent only. Native saves remain the sole owner of gameplay
// state. An interrupted verification cannot acquire trust by restarting.
export class RecoveryRecords {
    constructor(private directory=path.resolve('../playerbots/endurance-recovery')){}
    private file(id:string){assert(/^[0-9a-f-]{36}$/i.test(id),'invalid_recovery_identity');return path.join(this.directory,id+'.json');}
    read(id:string):RecoveryRecord {
        const file=this.file(id);assertAncestry(file);
        if(!fs.existsSync(file))return {schemaVersion:1,windowAt:0,attempts:0};
        const stat=fs.lstatSync(file);assert(stat.isFile()&&stat.nlink===1&&stat.size<2048&&(stat.mode&0o077)===0&&stat.uid===process.getuid?.(),'unsafe_recovery_record');
        const r=JSON.parse(fs.readFileSync(file,'utf8')) as RecoveryRecord;
        assert(r.schemaVersion===1&&Number.isSafeInteger(r.windowAt)&&r.windowAt>=0&&Number.isSafeInteger(r.attempts)&&r.attempts>=0&&r.attempts<=2,'invalid_recovery_record');
        assert(!r.death||typeof r.death==='string'&&r.death.length<=100,'invalid_death_hold');
        assert(!r.event||typeof r.event.kind==='string'&&Number.isSafeInteger(r.event.id)&&typeof r.event.reason==='string'&&r.event.reason.length<=100,'invalid_event_hold');
        if(r.event?.maze){const m=r.event.maze;assert(r.event.kind==='maze'&&Number.isSafeInteger(m.ticks)&&m.ticks>=0&&m.ticks<=1201&&Number.isSafeInteger(m.inputs)&&m.inputs>=0&&m.inputs<=64,'invalid_maze_retry_budget');}
        return r;
    }
    write(id:string,r:RecoveryRecord){
        const file=this.file(id);assertAncestry(file);if(fs.existsSync(file))this.read(id);
        fs.mkdirSync(this.directory,{recursive:true,mode:0o700});
        const temporary=path.join(this.directory,randomUUID()+'.tmp');
        try{fs.writeFileSync(temporary,JSON.stringify(r)+'\n',{flag:'wx',mode:0o600});fs.renameSync(temporary,file);}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
    }
}
const bankItems=(p:Player):Items=>new Map((p.getInventory(InvType.getId('bank'))?.items??[]).flatMap((i,slot)=>i?[[`${slot}:${i.id}`,i.count] as const]:[]));
export const nativeDead=(p:Player)=>p.levels[3]<=0||playerVar(p,'death')===1;
export class DeathRecovery {
    state:'idle'|'waiting'|'manual'='idle';
    reason:string|null=null;
    private started=0;
    private before?:Items;
    private bank?:Items;
    private xp:number[]=[];
    private receipts:ItemChange[]=[];
    private frames:Items[]=[];
    private completed=false;
    private validated=false;
    constructor(private record:RecoveryRecord,private persist:()=>void,private event:(name:string,extra?:Record<string,unknown>)=>void,private now:()=>number){
        if(record.death){this.state='manual';this.reason=record.death==='VERIFYING_NATIVE_RESPAWN'?'RESPAWN_EVIDENCE_INTERRUPTED':record.death;}
    }
    begin(p:Player,tick:number,unsafe=false){
        if(this.state!=='idle'||!nativeDead(p))return;
        this.validated=false;this.completed=false;
        if(this.now()-this.record.windowAt>=600000){this.record.windowAt=this.now();this.record.attempts=0;}
        if(unsafe){this.block('DEATH_WITH_UNRESOLVED_SAFETY_HOLD');return;}
        if(this.record.attempts>=2){this.block('DEATH_RECOVERY_LIMIT');return;}
        this.record.attempts++;this.started=tick;this.before=eventItems(p);this.bank=bankItems(p);this.xp=[...p.stats];
        this.validated=false;this.state='waiting';this.record.death='VERIFYING_NATIVE_RESPAWN';this.persist();this.event('death_recovery_started');
    }
    beforeScript(p:Player){if(this.state==='waiting'&&this.completed&&nativeDead(p)){this.block('REPEATED_DEATH_DURING_RECOVERY');return;}if(this.state==='waiting')this.frames.push(eventItems(p));}
    script(p:Player,name:string,aborted:boolean,source?:string,completed=false){
        const before=this.frames.pop();if(this.state!=='waiting'||!before)return;
        if(source!=='death.rs2'||name!=='[queue,player_death]')return;
        if(aborted){this.block('NATIVE_DEATH_SCRIPT_ERROR');return;}
        const changes=itemChanges(before,eventItems(p));
        if(changes.length&&!deathReceipt(changes)){this.block('UNEXPLAINED_DEATH_ITEMS');return;}
        this.receipts.push(...changes);this.completed ||= completed;
    }
    block(reason:string){this.state='manual';this.reason=reason;this.record.death=reason;this.persist();this.event('death_recovery_blocked',{reason});}
    tick(p:Player,tick:number):'idle'|'waiting'|'manual'|'verified'{
        if(this.state!=='waiting')return this.state;
        if(tick-this.started>120){this.block(this.validated?'UNRESOLVED_EVENT_AFTER_RESPAWN':'NATIVE_RESPAWN_TIMEOUT');return 'manual';}
        if(this.completed&&nativeDead(p)){this.block('REPEATED_DEATH_DURING_RECOVERY');return 'manual';}
        if(nativeDead(p)||p.activeScript||p.delayed||p.protect||!this.completed)return 'waiting';
        if(!p.isActive||p.loggingOut||!p.canAccess()||p.level!==0||Math.max(Math.abs(p.x-3221),Math.abs(p.z-3218))>2||p.levels[3]!==p.baseLevels[3]){this.block('INVALID_NATIVE_RESPAWN');return 'manual';}
        if(!reconcileItemReceipts(this.before!,eventItems(p),this.receipts)||!reconcileItemReceipts(this.bank!,bankItems(p),[])||p.stats.some((n,i)=>n!==this.xp[i])){this.block('UNEXPLAINED_RESPAWN_STATE');return 'manual';}
        if(!this.validated){this.validated=true;this.event('native_respawn_state_verified');}
        return 'verified';
    }
    verifiedReceipts(){assert(this.state==='waiting'&&this.validated&&this.completed,'death_not_verified');return this.receipts.map(c=>({...c}));}
    resolve(eventPending=false){delete this.record.death;this.state='idle';this.reason=null;this.before=undefined;this.bank=undefined;this.receipts=[];this.completed=false;this.validated=false;this.persist();this.event(eventPending?'death_recovery_event_handoff':'death_recovery_verified');}
    snapshot(){return {state:this.state,reason:this.reason,attempts:this.record.attempts,windowAt:this.record.windowAt,nativeScriptCompleted:this.completed,nativeStateVerified:this.validated};}
}
