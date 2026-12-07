// Planning vocabulary only. There is deliberately no execution or inventory API.
export const cooperativeCapabilities=Object.freeze({nativeEssenceAcquisition:false,nativeLawCrafting:false,entranaAccess:false,questProgression:false,authenticatedTrade:false,tradeCancellation:false,disconnectRecovery:false,receiptPersistence:false});
export type CooperativeCapability=keyof typeof cooperativeCapabilities;
export type ResourceDemand={item:string;quantity:number;destination:{x:number;z:number;level:number};requires:CooperativeCapability[]};
export type AvailableSupply={participant:string;item:string;quantity:number;capabilities:CooperativeCapability[];available:boolean};
export type ResourceContract={state:'blocked'|'proposed'|'cancelled';demand:ResourceDemand;providers:string[];missing:CooperativeCapability[];cancellation?:string};
export function proposeContract(demand:ResourceDemand,supply:readonly AvailableSupply[]):ResourceContract{
 if(!/^[a-z0-9_]{1,80}$/.test(demand.item)||!Number.isSafeInteger(demand.quantity)||demand.quantity<=0||demand.requires.length>8||demand.requires.some(c=>!Object.hasOwn(cooperativeCapabilities,c))||supply.length>100)throw Error('invalid_cooperative_demand');
 const missing=demand.requires.filter(c=>!cooperativeCapabilities[c]);
 const providers=supply.filter(s=>s.available&&s.item===demand.item&&Number.isSafeInteger(s.quantity)&&s.quantity>=demand.quantity&&demand.requires.every(c=>s.capabilities.includes(c))).sort((a,b)=>a.participant.localeCompare(b.participant)).map(s=>s.participant).slice(0,8);
 // Even an empty caller-provided requirement list cannot authorize cooperation.
 return {state:'blocked',demand,providers,missing:missing.length?missing:['authenticatedTrade','receiptPersistence']};
}
export function cancelContract(contract:ResourceContract,reason:string):ResourceContract{if(!reason||reason.length>120)throw Error('invalid_cancellation_reason');return {...contract,state:'cancelled',cancellation:reason};}
