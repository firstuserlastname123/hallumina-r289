import type Player from '#/engine/entity/Player.js';
import type ScriptState from '#/engine/script/ScriptState.js';
import type Npc from '#/engine/entity/Npc.js';
import type ServerGameMessage from '#/network/game/server/ServerGameMessage.js';

// Keep Player independent of controller imports and their engine dependency
// graph. The ordinary login-worker/inspection entrypoints import Player too.
export type ScriptContext={calls:readonly {name:string;source:string}[];loc?:{x:number;z:number;level:number;type:number;angle:number;shape:number}};
export function scriptContext(s:ScriptState):ScriptContext {
    const loc=s._activeLoc;
    return {calls:[...s.frames.slice(0,s.fp).map(f=>f.script),s.script].map(f=>({name:f.name,source:f.fileName})),...(loc?{loc:{x:loc.x,z:loc.z,level:loc.level,type:loc.type,angle:loc.angle,shape:loc.shape}}:{})};
}
export type InventoryObservation={inventory:number;item:number;requested:number;delta:number;operation:'add'|'del';context:ScriptContext};
let inventoryObserver:(p:Player,o:InventoryObservation)=>void=()=>{};
export function observeInventoryWith(callback:typeof inventoryObserver){inventoryObserver=callback;}
export function observeNativeInventory(p:Player,o:InventoryObservation){inventoryObserver(p,o);}
let observer: (player: Player,name: string,aborted: boolean,source?:string,completed?:boolean,context?:ScriptContext)=>void = ()=>{};
export function observeWith(callback: typeof observer) { observer=callback; }
export function observeNativeScript(player: Player,name: string,aborted: boolean,source?:string,completed?:boolean,context?:ScriptContext) { observer(player,name,aborted,source,completed,context); }
let damageObserver:(player:Player,damage:number)=>void=()=>{};
export function observeDamageWith(callback:typeof damageObserver){damageObserver=callback;}
export function observeNativeDamage(player:Player,damage:number){damageObserver(player,damage);}
let beforeObserver:(player:Player,context?:ScriptContext)=>void=()=>{};
let messageObserver:(player:Player,message:ServerGameMessage)=>void=()=>{};
export function observeBeforeWith(callback:typeof beforeObserver){beforeObserver=callback;}
export function observeBeforeNativeScript(player:Player,context?:ScriptContext){beforeObserver(player,context);}
export function observeMessagesWith(callback:typeof messageObserver){messageObserver=callback;}
export function observeNativeMessage(player:Player,message:ServerGameMessage){messageObserver(player,message);}
// Capture ownership before npc_del invalidates uid. The returned observer is
// read-only and runs after this exact native script segment.
let npcObserver:(npc:Npc,name:string,source:string)=>(completed:boolean)=>void=()=>()=>{};
export function observeNpcsWith(callback:typeof npcObserver){npcObserver=callback;}
export function observeBeforeNativeNpcScript(npc:Npc,name:string,source:string){return npcObserver(npc,name,source);}
