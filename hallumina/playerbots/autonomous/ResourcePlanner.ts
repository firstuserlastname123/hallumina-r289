import NpcType from '#/cache/config/NpcType.js';
import ObjType from '#/cache/config/ObjType.js';
import Environment from '#/util/Environment.js';
import type Player from '#/engine/entity/Player.js';
import {npcDropIndex} from './NpcDropIndex.js';
import type {NpcDrop} from './NpcDropTypes.js';
import {sourceFor,sourceTravelEstimate,type NpcSource} from './ResourceSources.js';
import {foodCount,health} from './CombatSupplies.js';
import InvType from '#/cache/config/InvType.js';
import {meleeEligible} from './CombatTargets.js';
import type {Circuit} from './GatheringTravel.js';
import type {ResourceCount} from './ResourceInventory.js';
export type Candidate={npc:string;npcId:number;sourceId:string|null;eligible:boolean;reasons:string[];expectedQuantityPerKill:number|null;emissionProbabilities:(number|null)[];confidence:string;expectedKills:number|null;cost:{unit:'work_units';combat:number;travelTiles:number;bankingTrips:number;riskPenalty:number;total:number}|null;capabilities:{spawnKnown:boolean;nativeTargetAccessible:boolean;combatSupported:boolean;safeAreaValidated:boolean;bankRoute:boolean;transitionRequired:boolean;executable:boolean};assessment:{combatLevel:number;stats:number[];hitpoints:ReturnType<typeof health>;carriedFood:number;bankFood:number;equipment:{id:number;count:number}[]};secondaryDrops:{item:string;expectedQuantityPerKill:number|null}[];source?:NpcSource};
export type AcquisitionPlan={item:string;itemId:number;source:NpcSource;candidate:Candidate;remaining:number};
const grouped=new Map<string,Map<string,readonly NpcDrop[]>>();
function sources(item:string){let result=grouped.get(item);if(!result){result=new Map();for(const row of npcDropIndex().sources(item)){const rows=result.get(row.npc)??[];result.set(row.npc,[...rows,row]);}grouped.set(item,result);}return result;}
export function planResource(p:Player,count:ResourceCount,current:Circuit,minimumFood:number,secondaryNeeds:readonly string[]=[],discover:()=>boolean=()=>false):{plan?:AcquisitionPlan;candidates:Candidate[];candidateCount:number;waitingReason:string|null}{
 const candidates:Candidate[]=[];
 for(const [npc,all]of sources(count.item)){
  const first=all[0],source=sourceFor(npc,p,discover),reasons:string[]=[];
  const worldCondition='map_members='+Boolean(Environment.node.members),applicable=all.filter(r=>r.conditions.every(c=>!c.startsWith('map_members=')||c===worldCondition));
  const rows=applicable.filter(r=>r.conditions.every(c=>c===worldCondition));
  const exact=rows.filter(r=>r.confidence==='structured_exact'&&r.expectedQuantityPerKill!==null);
  const expected=exact.length?exact.reduce((sum,r)=>sum+r.expectedQuantityPerKill!,0):null;
  if(!source)reasons.push('NO_SUPPORTED_NAVIGATION_PATH');
  if(!rows.length)reasons.push('UNVERIFIED_QUEST_OR_MEMBERSHIP_CONDITION');
  if((first.npcMembers||first.itemMembers)&&!p.members)reasons.push('MEMBER_ACCOUNT_REQUIRED');
  if(first.npcMembers&&!Environment.node.members||first.itemMembers&&!Environment.node.members)reasons.push('MEMBER_WORLD_REQUIRED');
  if(expected===null||applicable.some(r=>r.expectedQuantityPerKill===null||r.conditions.some(c=>c!==worldCondition)))reasons.push('UNKNOWN_DROP_PROBABILITY');
  if(!meleeEligible(p))reasons.push('UNSUPPORTED_COMBAT_STYLE');
  if(first.combatLevel===null||first.combatLevel>Math.min(source?.maximumNpcLevel??2,p.getCombatLevel())||p.getCombatLevel()<(source?.minimumPlayerLevel??3))reasons.push('INSUFFICIENT_VALIDATED_COMBAT_CAPABILITY');
  if(p.levels[3]<=0)reasons.push('NATIVE_DEATH');
  if(health(p).percent<30)reasons.push('LOW_HEALTH');
  if(foodCount(p)+foodCount(p,InvType.getId('bank'))<minimumFood)reasons.push('INSUFFICIENT_FOOD');
  if(source&&!current.permitted(p)&&!source.circuit.permitted(p))reasons.push('UNSUPPORTED_LOCATION');
  if(source&&(!source.executable||!source.spawnKnown||!source.nativeTargetAccessible||!source.combatSupported||!source.safeAreaValidated||!source.bankRoute))reasons.push('SOURCE_NOT_EXECUTABLE');
  const eligible=reasons.length===0&&!!source&&expected!==null&&expected>0;
  const expectedKills=expected!==null&&expected>0?count.remaining/expected:null;
  const native=NpcType.get(first.npcId),travelTiles=source?.navigation?.travelCost??(source?sourceTravelEstimate(p,current,source.circuit):0);
  const bankingTrips=ObjType.get(count.itemId).stackable?1:Math.ceil(count.remaining/Math.max(1,p.invFreeSpace(InvType.INV)));
  // Work units rank known low-level sources. They are not seconds, damage,
  // food consumption predictions or death probabilities.
  const combat=(expectedKills??0)*Math.max(1,native.stats[3])/Math.max(1,p.baseLevels[2]),riskPenalty=first.combatLevel??0;
  const cost=eligible?{unit:'work_units' as const,combat,travelTiles,bankingTrips,riskPenalty,total:combat+travelTiles+bankingTrips*(source?.navigation?source.navigation.bankCost+source.navigation.returnCost:(source?.circuit.path.reduce((sum,t,i,a)=>sum+(i?Math.max(Math.abs(t.x-a[i-1].x),Math.abs(t.z-a[i-1].z)):0),0)??0)*2)+riskPenalty}:null;
  const secondaryDrops=secondaryNeeds.filter(item=>item!==count.item).flatMap(item=>{const drops=sources(item).get(npc)?.filter(r=>r.conditions.every(c=>c==='map_members='+Boolean(Environment.node.members)))??[];return drops.length?[{item,expectedQuantityPerKill:drops.some(r=>r.expectedQuantityPerKill===null)?null:drops.reduce((n,r)=>n+r.expectedQuantityPerKill!,0)}]:[];});
  candidates.push({assessment:{combatLevel:p.getCombatLevel(),stats:[...p.baseLevels].slice(0,4),hitpoints:health(p),carriedFood:foodCount(p),bankFood:foodCount(p,InvType.getId('bank')),equipment:(p.getInventory(InvType.WORN)?.items??[]).flatMap(i=>i?[{id:i.id,count:i.count}]:[])},secondaryDrops,npc,npcId:first.npcId,sourceId:source?.id??null,eligible,reasons:eligible?['KNOWN_YIELD_AND_VALIDATED_NATIVE_ROUTE']:reasons,expectedQuantityPerKill:expected,emissionProbabilities:exact.map(r=>r.probability),confidence:exact.length?'structured_exact_components':'unknown',expectedKills,cost,capabilities:source?{spawnKnown:source.spawnKnown,nativeTargetAccessible:source.nativeTargetAccessible,combatSupported:source.combatSupported,safeAreaValidated:source.safeAreaValidated,bankRoute:source.bankRoute,transitionRequired:source.transitionRequired,executable:source.executable}:{spawnKnown:false,nativeTargetAccessible:false,combatSupported:false,safeAreaValidated:false,bankRoute:false,transitionRequired:false,executable:false},source});
 }
 candidates.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||(a.cost?.total??Infinity)-(b.cost?.total??Infinity)||a.npcId-b.npcId);
 const selected=candidates.find(c=>c.eligible),plan=selected?.source?{item:count.item,itemId:count.itemId,source:selected.source,candidate:selected,remaining:count.remaining}:undefined;
 return {plan,candidates:candidates.slice(0,64).map(({source,...rest})=>rest),candidateCount:candidates.length,waitingReason:plan?null:candidates.length?'NO_ELIGIBLE_SOURCE':'NO_INDEXED_NPC_SOURCE'};
}
