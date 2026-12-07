import NpcType from '#/cache/config/NpcType.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import World from '#/engine/World.js';
import type Player from '#/engine/entity/Player.js';
import {axes,usableAxe,treeMetadata,nearbyLocations} from './Resources.js';
import {pickaxes,usablePickaxe,miningProducts,rockMetadata} from './MiningResources.js';
import {fishingTools,usableNet,fishingProducts} from './Fishing.js';
import {foodCount} from './CombatSupplies.js';
import {meleeEligible} from './CombatTargets.js';
import {safeTile} from './Safety.js';
import {worldGraph} from './WorldGraph.js';
import {navigationAccess} from './NavigationSafety.js';
import {planNavigation} from './NavigationPlanner.js';
import {reachableBank} from './NavigationSources.js';
import {trainingSites,type TrainingSite} from './TrainingSites.js';
import {siteEligibility,type CharacterFacts,type SiteObservation} from './AutonomousPlans.js';
const stats={woodcutting:8,fishing:10,mining:14,combat:0};
export function characterFacts(p:Player,minimumFood:number):CharacterFacts{
 const bank=InvType.getId('bank'),has=(ids:number[])=>ids.some(id=>p.invTotal(bank,id)>0);
 const melee=meleeEligible(p),combatStyle=p.vars[VarPlayerType.getId('damagestyle')],combatStat=combatStyle===1?2:combatStyle===2?1:0;
 const indexes={...stats,combat:combatStat};
 const wood=[...new Set([...treeMetadata().values()].map(r=>r.product))];
 const total=(ids:number[])=>ids.reduce((n,id)=>n+p.invTotal(InvType.INV,id)+p.invTotal(bank,id),0);
 const questNames=[...new Set(trainingSites.flatMap(s=>Object.keys(s.quests)))];
 return {members:p.members,quests:Object.fromEntries(questNames.map(q=>{const id=VarPlayerType.getId(q);return [q,id<0?0:p.vars[id]];})),
 levels:Object.fromEntries(Object.entries(indexes).map(([a,i])=>[a,p.levels[i]])) as CharacterFacts['levels'],
 xp:Object.fromEntries(Object.entries(indexes).map(([a,i])=>[a,p.stats[i]])) as CharacterFacts['xp'],
 supplies:{woodcutting:{carried:usableAxe(p)!==undefined,banked:has(axes())},mining:{carried:usablePickaxe(p)!==undefined,banked:has(pickaxes(p))},fishing:{carried:usableNet(p)!==undefined,banked:has(fishingTools())},combat:{carried:melee&&foodCount(p)>=minimumFood,banked:melee&&foodCount(p)+foodCount(p,bank)>=minimumFood}},
 resources:{woodcutting:total(wood),mining:total(miningProducts()),fishing:total(fishingProducts()),combat:0}};
}
// Bounded neighborhood, with current native types/levels/tools; no world scan.
export function liveSiteResources(site:TrainingSite,p:Player){
 if(site.activity==='mining')return nearbyLocations(site.area.minX,site.area.maxX,site.area.minZ,site.area.maxZ).filter(l=>l.isValid()&&(rockMetadata().get(l.type)?.level??Infinity)<=p.levels[14]&&safeTile(l,p)).length;
 if(site.activity==='fishing'||site.activity==='combat'){
  let count=0;for(let x=site.area.minX&~7;x<=site.area.maxX;x+=8)for(let z=site.area.minZ&~7;z<=site.area.maxZ;z+=8)for(const n of World.gameMap.getZone(x,z,0).getAllNpcsSafe()){
   const type=NpcType.get(n.type);if(n.isActive&&n.levels[3]>0&&n.x>=site.area.minX&&n.x<=site.area.maxX&&n.z>=site.area.minZ&&n.z<=site.area.maxZ&&(site.activity==='fishing'?type.debugname==='0_48_50_saltfish'&&type.op?.[0]?.toLowerCase()==='net':site.products.includes(type.debugname??'')&&type.vislevel<=Math.min(2,p.getCombatLevel())&&type.op?.[1]?.toLowerCase()==='attack'))count++;
  }return count;
 }

 const tool=usableAxe(p),stored=axes().filter(id=>p.invTotal(InvType.getId('bank'),id)>0),metadata=treeMetadata();
 return nearbyLocations(site.area.minX,site.area.maxX,site.area.minZ,site.area.maxZ).filter(loc=>{const t=metadata.get(loc.type);return loc.isValid()&&t&&t.level<=p.levels[8]&&site.products.includes(ObjType.get(t.product).debugname??'')&&(!ObjType.get(t.product).members||p.members)&&(tool!==undefined?t.axes.has(tool):stored.some(id=>t.axes.has(id)))&&safeTile(loc,p);}).length;
}
export function observeSite(site:TrainingSite,p:Player,facts:CharacterFacts,congestion:number):SiteObservation|undefined{
 if(siteEligibility(site.id,facts))return;
 const resources=liveSiteResources(site,p);if(!resources)return;
 const graph=worldGraph(),access=navigationAccess(graph,p);
 if(!access.tile(p)||!access.tile(site.anchor)||!safeTile(site.anchor,p))return;
 const travel=planNavigation(graph,p,site.anchor,access,new Set(),2048);if(!travel.plan)return;
 const bank=reachableBank(p,site.anchor,site.anchor,site.bankArea);if(!bank)return;
 return {siteId:site.id,travelCost:travel.plan.cost,bankCost:bank.bankCost+bank.returnCost,resources,congestion,threat:Math.max(0,graph.at(site.anchor)?.hazard??0)};
}

