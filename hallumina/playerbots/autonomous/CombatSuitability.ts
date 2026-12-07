import InvType from '#/cache/config/InvType.js';
import NpcType from '#/cache/config/NpcType.js';
import ObjType from '#/cache/config/ObjType.js';
import ParamType from '#/cache/config/ParamType.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import {ParamHelper} from '#/cache/config/ParamHelper.js';
import type Player from '#/engine/entity/Player.js';
import type Npc from '#/engine/entity/Npc.js';

export type RiskPreference='cautious'|'balanced'|'adventurous';
export const verifiedMeleeTargets=['chicken','cow','goblin','man','man2','man3','woman','woman2','woman3','guard1'] as const;
const value=(p:Player,name:string)=>p.vars[VarPlayerType.getId(name)];
const param=(holder:NpcType|ObjType,name:string)=>{const t=ParamType.getByName(name);if(!t)throw Error('missing_combat_param:'+name);return ParamHelper.getIntParam(t.id,holder,t.defaultInt);};
// Pinned scripts compare independent randominc rolls with strict >, not the
// modern OSRS combat formula. This is an expectation, never a damage promise.
export function nativeAccuracy(attack:number,defence:number){
 if(attack<0||defence<0)return 0;
 return attack<=defence?attack/(2*(defence+1)):1-(defence+2)/(2*(attack+1));
}
export function combatSuitability(p:Player,n:Npc,risk:RiskPreference='balanced',healing=0){
 const type=NpcType.get(n.type),style=value(p,'damagetype'),enemyStyle=param(type,'damagetype');
 const maxHit=value(p,'com_maxhit'),attack=value(p,['com_stabattack','com_slashattack','com_crushattack'][style]??'com_stabattack');
 const weapon=p.invGetSlot(InvType.WORN,3),period=weapon?param(ObjType.get(weapon.id),'attackrate'):4;
 const enemyMaxHit=Math.floor(((n.levels[2]+9)*(param(type,'strengthbonus')+64)+320)/640);
 const enemyAttack=(n.levels[0]+9)*(param(type,'attackbonus')+64),enemyDefence=(n.levels[1]+9)*(param(type,['stabdefence','slashdefence','crushdefence'][style]??'stabdefence')+64);
 const defence=value(p,['com_stabdef','com_slashdef','com_crushdef'][enemyStyle]??'com_stabdef');
 const accuracy=nativeAccuracy(attack,enemyDefence),enemyAccuracy=nativeAccuracy(enemyAttack,defence);
 const ticks=Math.max(1,n.levels[3])*Math.max(1,period)/Math.max(.01,accuracy*maxHit/2);
 const damage=ticks/Math.max(1,param(type,'attackrate'))*enemyAccuracy*enemyMaxHit/2;
 const exposure=(damage*1.5+enemyMaxHit*3)/Math.max(1,p.levels[3]+Math.min(healing,p.baseLevels[3]/2));
 const limit={cautious:.5,balanced:.7,adventurous:.9}[risk];
 let reason:string|null=null;
 if(!verifiedMeleeTargets.includes(type.debugname as typeof verifiedMeleeTargets[number])||![0,1,2].includes(style)||![0,1,2].includes(enemyStyle)||value(p,'autocast_spell')>0)reason='UNVERIFIED_MELEE_ENCOUNTER';
 else if(![attack,defence,maxHit,period,enemyMaxHit,ticks,exposure].every(Number.isFinite)||attack<=0||maxHit<=0)reason='MISSING_NATIVE_COMBAT_VALUES';
 else if(p.levels[3]<Math.max(4,enemyMaxHit*4)||p.levels[3]/Math.max(1,p.baseLevels[3])<.65||ticks>240||exposure>limit)reason='UNSAFE_ENCOUNTER';
 return {eligible:reason===null,reason,risk,exposure:Number(exposure.toFixed(3)),limit,expectedTicks:Number(ticks.toFixed(1)),expectedDamage:Number(damage.toFixed(1)),accuracy:Number(accuracy.toFixed(3)),enemyAccuracy:Number(enemyAccuracy.toFixed(3)),maxHit,enemyMaxHit,attackPeriod:period,score:Math.max(-30,Math.min(30,n.levels[3]*4/Math.max(1,ticks)*8-exposure*(risk==='cautious'?30:15)))};
}
