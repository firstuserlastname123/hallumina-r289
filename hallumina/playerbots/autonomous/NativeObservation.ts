import type Player from '#/engine/entity/Player.js';
import type Npc from '#/engine/entity/Npc.js';
import type ServerGameMessage from '#/network/game/server/ServerGameMessage.js';

// Keep Player independent of controller imports and their engine dependency
// graph. The ordinary login-worker/inspection entrypoints import Player too.
let observer: (player: Player,name: string,aborted: boolean,source?:string,completed?:boolean)=>void = ()=>{};
export function observeWith(callback: typeof observer) { observer=callback; }
export function observeNativeScript(player: Player,name: string,aborted: boolean,source?:string,completed?:boolean) { observer(player,name,aborted,source,completed); }
let damageObserver:(player:Player,damage:number)=>void=()=>{};
export function observeDamageWith(callback:typeof damageObserver){damageObserver=callback;}
export function observeNativeDamage(player:Player,damage:number){damageObserver(player,damage);}
let beforeObserver:(player:Player)=>void=()=>{};
let messageObserver:(player:Player,message:ServerGameMessage)=>void=()=>{};
export function observeBeforeWith(callback:typeof beforeObserver){beforeObserver=callback;}
export function observeBeforeNativeScript(player:Player){beforeObserver(player);}
export function observeMessagesWith(callback:typeof messageObserver){messageObserver=callback;}
export function observeNativeMessage(player:Player,message:ServerGameMessage){messageObserver(player,message);}
// Capture ownership before npc_del invalidates uid. The returned observer is
// read-only and runs after this exact native script segment.
let npcObserver:(npc:Npc,name:string,source:string)=>(completed:boolean)=>void=()=>()=>{};
export function observeNpcsWith(callback:typeof npcObserver){npcObserver=callback;}
export function observeBeforeNativeNpcScript(npc:Npc,name:string,source:string){return npcObserver(npc,name,source);}
