import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {assertAncestry} from './paths.mjs';
import type {RecoveryHistory} from './Productivity.js';
const uuid=(id:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export type Assignment={activity:'woodcutting'|'fishing'|'mining'|'combat'|'wander';region?:string;stalled?:boolean;productivityRecovery?:RecoveryHistory;approach?:boolean;routeRetryAfter?:number;cooldowns?:Partial<Record<'woodcutting'|'fishing'|'mining'|'combat',number>>};

// Private orchestration metadata, never part of or a replacement for the native
// save. Remembering a goal grants no travel permission at its saved location.
export class ActivityAssignments {
    constructor(private directory=path.resolve(process.cwd(),'../playerbots/activity-assignments')){}
    read(id:string):Assignment|undefined {
        assert(uuid(id),'invalid_assignment_identity');
        const file=path.join(this.directory,id+'.json');assertAncestry(file);
        if(!fs.existsSync(file))return undefined;
        const stat=fs.lstatSync(file);assert(stat.isFile()&&stat.nlink===1&&stat.size<1024,'unsafe_activity_assignment');
        const value=JSON.parse(fs.readFileSync(file,'utf8'));
        assert(value&&Object.keys(value).every(k=>['activity','region','stalled','productivityRecovery','approach','routeRetryAfter','cooldowns'].includes(k))&&['woodcutting','fishing','mining','combat','wander'].includes(value.activity)&&(!value.region||typeof value.region==='string'&&/^[a-z0-9-]{1,40}$/.test(value.region)),'invalid_activity_assignment');
        assert(value.approach === undefined || typeof value.approach === 'boolean' && value.activity !== 'wander', 'invalid_activity_approach');
        assert(value.cooldowns === undefined || value.cooldowns && typeof value.cooldowns === 'object' && !Array.isArray(value.cooldowns) &&
            Object.entries(value.cooldowns).every(([activity, until]) => ['woodcutting','fishing','mining','combat'].includes(activity) && Number.isSafeInteger(until) && Number(until) >= 0), 'invalid_activity_cooldowns');
        assert(value.routeRetryAfter === undefined || Number.isSafeInteger(value.routeRetryAfter) && value.routeRetryAfter >= 0, 'invalid_activity_route_retry');
        assert(value.stalled === undefined || typeof value.stalled === 'boolean', 'invalid_stalled_assignment');
        const recovery = value.productivityRecovery;
        assert(recovery === undefined || recovery && typeof recovery === 'object' && !Array.isArray(recovery) &&
            Object.keys(recovery).every(key => ['windowAt','attempts','switches','confirmed','pendingActivity'].includes(key)) &&
            ['windowAt','attempts','switches','confirmed'].every(key => Number.isSafeInteger(recovery[key]) && recovery[key] >= 0) &&
            (recovery.pendingActivity === undefined || ['woodcutting','fishing','mining','combat'].includes(recovery.pendingActivity)), 'invalid_productivity_recovery');
        return value;
    }
    remember(id:string,assignment:Assignment){
        const previous=this.read(id);if(previous){assert.deepEqual(previous,assignment,'activity_assignment_conflict');return;}
        this.write(id, assignment);
    }
    replace(id: string, assignment: Assignment) {
        assert(this.read(id), 'missing_activity_assignment');
        this.write(id, assignment);
    }
    private write(id: string, assignment: Assignment) {
        assertAncestry(this.directory);fs.mkdirSync(this.directory,{recursive:true,mode:0o700});
        const file=path.join(this.directory,id+'.json'),temporary=path.join(this.directory,randomUUID()+'.tmp');
        try{fs.writeFileSync(temporary,JSON.stringify(assignment)+'\n',{flag:'wx',mode:0o600});fs.renameSync(temporary,file);}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
    }
}
