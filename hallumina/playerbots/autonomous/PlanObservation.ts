import NpcType from '#/cache/config/NpcType.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import World from '#/engine/World.js';
import type Player from '#/engine/entity/Player.js';
import {axes,usableAxe,treeMetadata,nearbyLocations} from './Resources.js';
import {pickaxes,usablePickaxe,miningProducts,rockMetadata} from './MiningResources.js';
import {fishingTools,usableNet,fishingProducts} from './Fishing.js';
import {foodCount,foodHealing} from './CombatSupplies.js';
import {combatSuitability,type RiskPreference} from './CombatSuitability.js';
import {compatibleFishingSpot,fishingSupplies,fishingCatch} from './FishingResources.js';
import {meleeEligible} from './CombatTargets.js';
import {safeTile} from './Safety.js';
import {worldGraph} from './WorldGraph.js';
import {navigationAccess} from './NavigationSafety.js';
import {planNavigation} from './NavigationPlanner.js';
import {reachableBank} from './NavigationSources.js';
import {trainingSites,type TrainingSite} from './TrainingSites.js';
import {siteEligibility,type CharacterFacts,type SiteObservation} from './AutonomousPlans.js';
const stats={woodcutting:8,fishing:10,mining:14,combat:0};
export function characterFacts(p:Player,minimumFood:number,risk:RiskPreference='balanced'):CharacterFacts{
 const bank=InvType.getId('bank'),has=(ids:number[])=>ids.some(id=>p.invTotal(bank,id)>0);
 const melee=meleeEligible(p),combatStyle=p.vars[VarPlayerType.getId('damagestyle')],combatStat=combatStyle===1?2:combatStyle===2?1:0;
 const indexes={...stats,combat:combatStat};
 const wood=[...new Set([...treeMetadata().values()].map(r=>r.product))];
 const total=(ids:number[])=>ids.reduce((n,id)=>n+p.invTotal(InvType.INV,id)+p.invTotal(bank,id),0);
 const questNames=[...new Set(trainingSites.flatMap(s=>Object.keys(s.quests)))];
 const suppliesBySite=Object.fromEntries(trainingSites.filter(s=>s.enabled&&s.activity==='fishing').map(s=>[s.id,fishingSupplies(p,s.fishingMethod)]));
 const siteQuality:Record<string,number>={};
 for(const site of trainingSites.filter(s=>s.enabled)){
  if(site.activity==='mining')siteQuality[site.id]=Math.max(0,...[...rockMetadata().values()].filter(r=>r.level<=p.levels[14]&&site.products.includes(ObjType.get(r.product).debugname??'')).map(r=>Math.min(16,Math.sqrt(r.xpTenths)*.6)));
  if(site.activity==='fishing')siteQuality[site.id]=Math.min(16,site.minimumLevel*.4);
  if(site.activity==='combat'&&site.navigation==='graph'){
   const suitable=siteNpcs(site).filter(n=>site.products.includes(NpcType.get(n.type).debugname??'')).map(n=>combatSuitability(p,n,risk,foodHealing(p))).filter(r=>r.eligible);
   const base={carried:melee&&foodCount(p)>=minimumFood,banked:melee&&foodCount(p)+foodCount(p,bank)>=minimumFood};
   suppliesBySite[site.id]={...base,carried:base.carried&&suitable.length>0,banked:base.banked&&suitable.length>0,bait:undefined,carriedBait:null,bankedBait:null};
   siteQuality[site.id]=Math.max(-20,...suitable.map(r=>r.score));
  }
 }
 return {combatSkill:combatStyle===1?'strength':combatStyle===2?'defence':combatStyle===3?'melee':'attack',siteSupplies:suppliesBySite,siteQuality,members:p.members,quests:Object.fromEntries(questNames.map(q=>{const id=VarPlayerType.getId(q);return [q,id<0?0:p.vars[id]];})),
 levels:Object.fromEntries(Object.entries(indexes).map(([a,i])=>[a,p.levels[i]])) as CharacterFacts['levels'],
 xp:Object.fromEntries(Object.entries(indexes).map(([a,i])=>[a,p.stats[i]])) as CharacterFacts['xp'],
 supplies:{woodcutting:{carried:usableAxe(p)!==undefined,banked:has(axes())},mining:{carried:usablePickaxe(p)!==undefined,banked:has(pickaxes(p))},fishing:{carried:usableNet(p)!==undefined,banked:has(fishingTools())},combat:{carried:melee&&foodCount(p)>=minimumFood,banked:melee&&foodCount(p)+foodCount(p,bank)>=minimumFood}},
 resources:{woodcutting:total(wood),mining:total(miningProducts()),fishing:total(fishingCatch()),combat:0}};
}
// Only bounded, registered neighborhoods; no per-tick world scans.
function siteNpcs(site:TrainingSite){
 const found:import('#/engine/entity/Npc.js').default[]=[];
 for(let x=site.area.minX&~7;x<=site.area.maxX;x+=8)for(let z=site.area.minZ&~7;z<=site.area.maxZ;z+=8)for(const n of World.gameMap.getZone(x,z,0).getAllNpcsSafe())if(n.isActive&&n.levels[3]>0&&n.x>=site.area.minX&&n.x<=site.area.maxX&&n.z>=site.area.minZ&&n.z<=site.area.maxZ)found.push(n);
 return found;
}
export function liveSiteResources(site:TrainingSite,p:Player,obtainable=false){
 if(site.activity==='mining')return nearbyLocations(site.area.minX,site.area.maxX,site.area.minZ,site.area.maxZ).filter(l=>{const r=rockMetadata().get(l.type);return l.isValid()&&r&&r.level<=p.levels[14]&&site.products.includes(ObjType.get(r.product).debugname??'')&&safeTile(l,p);}).length;
 if(site.activity==='fishing')return siteNpcs(site).filter(n=>compatibleFishingSpot(n,site.fishingMethod??'small-net')).length;
 if(site.activity==='combat')return siteNpcs(site).filter(n=>site.products.includes(NpcType.get(n.type).debugname??'')&&NpcType.get(n.type).op?.[1]?.toLowerCase()==='attack'&&(site.navigation==='graph'||NpcType.get(n.type).vislevel<=Math.min(2,p.getCombatLevel()))).length;
 const tool=usableAxe(p)??(obtainable?ObjType.getId('bronze_axe'):undefined),stored=axes().filter(id=>p.invTotal(InvType.getId('bank'),id)>0),metadata=treeMetadata();
 return nearbyLocations(site.area.minX,site.area.maxX,site.area.minZ,site.area.maxZ).filter(loc=>{const t=metadata.get(loc.type);return loc.isValid()&&t&&t.level<=p.levels[8]&&site.products.includes(ObjType.get(t.product).debugname??'')&&(!ObjType.get(t.product).members||p.members)&&(tool!==undefined?t.axes.has(tool):stored.some(id=>t.axes.has(id)))&&safeTile(loc,p);}).length;
}
export function inspectSite(site:TrainingSite,p:Player,facts:CharacterFacts,congestion:number):{observation?:SiteObservation;reason?:string}{
 if(siteEligibility(site.id,facts))return {reason:'SITE_INELIGIBLE'};
 const resources=liveSiteResources(site,p,facts.obtainable?.[site.activity]);if(!resources)return {reason:'NO_CURRENT_NATIVE_RESOURCE'};
 const graph=worldGraph(),access=navigationAccess(graph,p);
 if(!access.tile(p)||!access.tile(site.anchor)||!safeTile(site.anchor,p))return {reason:'SITE_ACCESS_OR_SAFETY_REJECTED'};
 const travel=planNavigation(graph,p,site.anchor,access,new Set(),2048);if(!travel.plan)return {reason:'NO_VERIFIED_TRAINING_ROUTE'};
 const bank=reachableBank(p,site.anchor,site.anchor,site.bankArea);if(!bank)return {reason:'NO_VERIFIED_BANK_ROUTE'};
 return {observation:{siteId:site.id,travelCost:travel.plan.cost,bankCost:bank.bankCost+bank.returnCost,resources,congestion,threat:(graph.at(site.anchor)?.hazard??-1)>=p.getCombatLevel()?1:0}};
}
export function observeSite(site:TrainingSite,p:Player,facts:CharacterFacts,congestion:number):SiteObservation|undefined{return inspectSite(site,p,facts,congestion).observation;}

