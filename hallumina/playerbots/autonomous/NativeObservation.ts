import type Player from '#/engine/entity/Player.js';

// Keep Player independent of controller imports and their engine dependency
// graph. The ordinary login-worker/inspection entrypoints import Player too.
let observer: (player: Player,name: string,aborted: boolean)=>void = ()=>{};
export function observeWith(callback: typeof observer) { observer=callback; }
export function observeNativeScript(player: Player,name: string,aborted: boolean) { observer(player,name,aborted); }
let damageObserver:(player:Player,damage:number)=>void=()=>{};
export function observeDamageWith(callback:typeof damageObserver){damageObserver=callback;}
export function observeNativeDamage(player:Player,damage:number){damageObserver(player,damage);}
