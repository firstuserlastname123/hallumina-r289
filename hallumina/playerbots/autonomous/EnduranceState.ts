// One observation contract for native transitions, status and anonymous exports.
// Recent productivity and sustained inactivity remain independent observations.
type State={phase?:string;deathRecovery?:{state?:string;reason?:string|null};randomEvent?:{state?:string|null;reason?:string|null};activity?:{reason?:string|null}};
const protectedReasons=new Set(['INVENTORY_CHANGED','INVENTORY_BLOCKED','NATIVE_SCRIPT_ERROR','BANK_FULL_OR_REJECTED','BANK_REJECTED']);
export function interventionReason(s:State):string|null {
    if(s.deathRecovery?.state==='manual')return s.deathRecovery.reason??'NATIVE_DEATH_INTERVENTION';
    if(s.randomEvent?.state==='MANUAL_INTERVENTION_REQUIRED')return s.randomEvent.reason??'NATIVE_EVENT_INTERVENTION';
    if(s.phase==='MANUAL_INTERVENTION_REQUIRED')return s.randomEvent?.reason??s.activity?.reason??s.phase;
    if(protectedReasons.has(s.activity?.reason??''))return s.activity!.reason!;
    return null;
}
