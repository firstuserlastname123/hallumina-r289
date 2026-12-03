import NpcType from '#/cache/config/NpcType.js';
import type Player from '#/engine/entity/Player.js';
import World from '#/engine/World.js';
import {EntityLifeCycle} from '#/engine/entity/EntityLifeCycle.js';
import {worldGraph,type WorldTile,type SpawnLocation,type BankDestination,tileDistance} from './WorldGraph.js';
import {planNavigation} from './NavigationPlanner.js';
import {navigationAccess} from './NavigationSafety.js';
import {navigationEnabled} from './NavigationGoals.js';
import {safeTile} from './Safety.js';
import {unclaimed} from './CombatTargets.js';
import type {NpcSource} from './ResourceSources.js';

export type NavigationSourceCapability={spawn:SpawnLocation;destination:WorldTile;bank:BankDestination;travelCost:number;bankCost:number;returnCost:number};
let indexed:Map<string,SpawnLocation[]>|undefined;
function spawnIndex(){
 if(indexed)return indexed;indexed=new Map();const graph=worldGraph(),seen=new Set<string>();
 for(const spawn of graph.index.spawns){const node=graph.at(spawn);if(!node||!spawn.loaded)continue;const key=spawn.name+':'+node.id;if(seen.has(key))continue;seen.add(key);const rows=indexed.get(spawn.name)??[];rows.push(spawn);indexed.set(spawn.name,rows);}
 return indexed;
}
const stable=new WeakMap<Player,Map<string,NpcSource>>();
const cached=new WeakMap<Player,Map<string,{until:number;combat:number;source?:NpcSource}>>();
function present(spawn:SpawnLocation,p:Player,range:number){
 // Only the bounded source neighborhood, never a per-query world NPC scan.
 for(let x=(spawn.x-range)&~7;x<=spawn.x+range;x+=8)for(let z=(spawn.z-range)&~7;z<=spawn.z+range;z+=8)for(const npc of World.gameMap.getZone(x,z,spawn.level).getAllNpcsSafe())if(npc.lifecycle===EntityLifeCycle.RESPAWN&&npc.isActive&&npc.type===spawn.npc&&npc.startX===spawn.x&&npc.startZ===spawn.z&&npc.startLevel===spawn.level&&npc.levels[3]>0&&!npc.delayed&&unclaimed(p,npc))return true;
 return false;
}
export function reachableBank(p:Player,origin:WorldTile,returnTo:WorldTile,area?:{minX:number;maxX:number;minZ:number;maxZ:number}){
 const graph=worldGraph(),access=navigationAccess(graph,p);
 // Distance orders candidates; independent directed paths establish eligibility.
 const distance=(a:WorldTile,b:WorldTile)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z));
 const options=graph.index.banks.filter(b=>(!area||b.loc.x>=area.minX&&b.loc.x<=area.maxX&&b.loc.z>=area.minZ&&b.loc.z<=area.maxZ)&&safeTile(b.loc,p)&&access.tile(b.anchor)&&World.getLoc(b.loc.x,b.loc.z,b.loc.level,b.loc.type)?.isValid()).sort((a,b)=>distance(origin,a.anchor)-distance(origin,b.anchor)).slice(0,3);
 const eligible=[];for(const bank of options){const outward=planNavigation(graph,origin,bank.anchor,access,new Set(),2048);if(!outward.plan)continue;const back=planNavigation(graph,bank.anchor,returnTo,access,new Set(),2048);if(back.plan)eligible.push({bank,bankCost:outward.plan.cost,returnCost:back.plan.cost});}
 return eligible.sort((a,b)=>a.bankCost+a.returnCost-b.bankCost-b.returnCost||a.bank.id.localeCompare(b.bank.id))[0];
}
export function navigationSourceFor(p:Player,npc:string,discover:()=>boolean):NpcSource|undefined{
 if(!navigationEnabled())return;const type=NpcType.getByName(npc);
 // Navigation never raises native Combat's level/style/visible Attack ceiling.
 if(!type||type.vislevel>Math.min(2,p.getCombatLevel())||type.op?.[1]?.toLowerCase()!=='attack'||!Number.isSafeInteger(type.wanderrange)||type.wanderrange<0||type.wanderrange>16)return;
 let cache=cached.get(p);if(!cache){cache=new Map();cached.set(p,cache);}const previous=cache.get(npc);if(previous&&previous.until>World.currentTick&&previous.combat===p.getCombatLevel())return previous.source;
 if(!discover())return;
 const graph=worldGraph(),access=navigationAccess(graph,p),options=(spawnIndex().get(npc)??[]).filter(s=>s.level===0&&access.tile(s)).sort((a,b)=>tileDistance(p,a)-tileDistance(p,b)).slice(0,2);
 const candidates:NpcSource[]=[];
 for(const spawn of options){if(!present(spawn,p,type.wanderrange))continue;const outward=planNavigation(graph,p,spawn,access,new Set(),2048);if(!outward.plan)continue;const bank=reachableBank(p,spawn,spawn);if(!bank)continue;
  const node=graph.at(spawn)!,id=`world-${npc}-${node.id}-${bank.bank.id}`;let sources=stable.get(p);if(!sources){sources=new Map();stable.set(p,sources);}let source=sources.get(id);
  const navigation={spawn,destination:{x:spawn.x,z:spawn.z,level:spawn.level},bank:bank.bank,travelCost:outward.plan.cost,bankCost:bank.bankCost,returnCost:bank.returnCost};
  if(!source){// Native wanderMode targets start +/- wanderrange, across component boundaries.
  // Keep discovery bounded to at most twenty-five zones and validate every actual route.
  const range=type.wanderrange,area={minX:spawn.x-range,maxX:spawn.x+range,minZ:spawn.z-range,maxZ:spawn.z+range};source={kind:'npc',id,npc,circuit:{id,area,bankArea:bank.bank.area,path:[bank.bank.anchor,navigation.destination],entry:[navigation.destination],permitted:t=>navigationAccess(graph,p).tile(t)},maximumNpcLevel:2,minimumPlayerLevel:3,spawnKnown:true,nativeTargetAccessible:true,combatSupported:true,safeAreaValidated:true,bankRoute:true,transitionRequired:outward.plan.edges.some(e=>!!e.transition),executable:true,navigation};sources.set(id,source);if(sources.size>32)sources.delete(sources.keys().next().value!);}else source.navigation=navigation;
  candidates.push(source);
 }
 candidates.sort((a,b)=>a.navigation!.travelCost+a.navigation!.bankCost+a.navigation!.returnCost-b.navigation!.travelCost-b.navigation!.bankCost-b.navigation!.returnCost||a.id.localeCompare(b.id));
 const source=candidates[0];if(cache.size>=64)cache.delete(cache.keys().next().value!);cache.set(npc,{until:World.currentTick+30,combat:p.getCombatLevel(),source});return source;
}
