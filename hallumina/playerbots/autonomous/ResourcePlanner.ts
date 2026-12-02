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
export type Candidate={npc:string;npcId:number;sourceId:string|null;eligible:boolean;reasons:string[];expectedQuantityPerKill:number|null;emissionProbabilities:(number|null)[];confidence:string;expectedKills:number|null;cost:{unit:'work_units';combat:number;travelTiles:number;bankingTrips:number;riskPenalty:number;total:number}|null;capabilities:{spawnKnown:boolean;nativeTargetAccessible:boolean;combatSupported:boolean;safeAreaValidated:boolean;bankRoute:boolean;transitionRequired:boolean;executable:boolean};source?:NpcSource};
export type AcquisitionPlan={item:string;itemId:number;source:NpcSource;candidate:Candidate;remaining:number};
const grouped=new Map<string,Map<string,readonly NpcDrop[]>>();
function sources(item:string){let result=grouped.get(item);if(!result){result=new Map();for(const row of npcDropIndex().sources(item)){const rows=result.get(row.npc)??[];result.set(row.npc,[...rows,row]);}grouped.set(item,result);}return result;}
export function planResource(p:Player,count:ResourceCount,current:Circuit,minimumFood:number):{plan?:AcquisitionPlan;candidates:Candidate[];candidateCount:number;waitingReason:string|null}{
 const candidates:Candidate[]=[];
 for(const [npc,all]of sources(count.item)){
  const first=all[0],source=sourceFor(npc),reasons:string[]=[];
  const rows=all.filter(r=>r.conditions.every(c=>c==='map_members='+Boolean(Environment.node.members)));
  const exact=rows.filter(r=>r.confidence==='structured_exact'&&r.expectedQuantityPerKill!==null);
  const expected=exact.length?exact.reduce((sum,r)=>sum+r.expectedQuantityPerKill!,0):null;
  if(!source)reasons.push('NO_SUPPORTED_NAVIGATION_PATH');
  if(!rows.length)reasons.push('UNVERIFIED_QUEST_OR_MEMBERSHIP_CONDITION');
  if(first.npcMembers&&!Environment.node.members||first.itemMembers&&!Environment.node.members)reasons.push('MEMBER_WORLD_REQUIRED');
  if(expected===null||rows.some(r=>r.expectedQuantityPerKill===null))reasons.push('UNKNOWN_DROP_PROBABILITY');
  if(!meleeEligible(p))reasons.push('UNSUPPORTED_COMBAT_STYLE');
  if(first.combatLevel===null||first.combatLevel>Math.min(2,p.getCombatLevel()))reasons.push('INSUFFICIENT_VALIDATED_COMBAT_CAPABILITY');
  if(p.levels[3]<=0)reasons.push('NATIVE_DEATH');
  if(health(p).percent<30)reasons.push('LOW_HEALTH');
  if(foodCount(p)+foodCount(p,InvType.getId('bank'))<minimumFood)reasons.push('INSUFFICIENT_FOOD');
  if(source&&!current.permitted(p)&&!source.circuit.permitted(p))reasons.push('UNSUPPORTED_LOCATION');
  if(source&&!source.executable)reasons.push('SOURCE_NOT_EXECUTABLE');
  const eligible=reasons.length===0&&!!source&&expected!==null&&expected>0;
  const expectedKills=expected!==null&&expected>0?count.remaining/expected:null;
  const native=NpcType.get(first.npcId),travelTiles=source?sourceTravelEstimate(p,current,source.circuit):0;
  const bankingTrips=ObjType.get(count.itemId).stackable?1:Math.ceil(count.remaining/Math.max(1,p.invFreeSpace(InvType.INV)));
  // Work units rank known low-level sources. They are not seconds, damage,
  // food consumption predictions or death probabilities.
  const combat=(expectedKills??0)*Math.max(1,native.stats[3])/Math.max(1,p.baseLevels[2]),riskPenalty=first.combatLevel??0;
  const cost=eligible?{unit:'work_units' as const,combat,travelTiles,bankingTrips,riskPenalty,total:combat+travelTiles+bankingTrips*(source?.circuit.path.reduce((sum,t,i,a)=>sum+(i?Math.max(Math.abs(t.x-a[i-1].x),Math.abs(t.z-a[i-1].z)):0),0)??0)*2+riskPenalty}:null;
  candidates.push({npc,npcId:first.npcId,sourceId:source?.id??null,eligible,reasons:eligible?['KNOWN_YIELD_AND_VALIDATED_NATIVE_ROUTE']:reasons,expectedQuantityPerKill:expected,emissionProbabilities:exact.map(r=>r.probability),confidence:exact.length?'structured_exact_components':'unknown',expectedKills,cost,capabilities:source?{spawnKnown:source.spawnKnown,nativeTargetAccessible:source.nativeTargetAccessible,combatSupported:source.combatSupported,safeAreaValidated:source.safeAreaValidated,bankRoute:source.bankRoute,transitionRequired:source.transitionRequired,executable:source.executable}:{spawnKnown:false,nativeTargetAccessible:false,combatSupported:false,safeAreaValidated:false,bankRoute:false,transitionRequired:false,executable:false},source});
 }
 candidates.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||(a.cost?.total??Infinity)-(b.cost?.total??Infinity)||a.npcId-b.npcId);
 const selected=candidates.find(c=>c.eligible),plan=selected?.source?{item:count.item,itemId:count.itemId,source:selected.source,candidate:selected,remaining:count.remaining}:undefined;
 return {plan,candidates:candidates.slice(0,64).map(({source,...rest})=>rest),candidateCount:candidates.length,waitingReason:plan?null:candidates.length?'NO_ELIGIBLE_SOURCE':'NO_INDEXED_NPC_SOURCE'};
}
