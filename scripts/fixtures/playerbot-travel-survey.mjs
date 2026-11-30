// Offline collision proof only. Authenticated travel is checked separately.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World');
const {default:Player}=await at('engine/entity/Player');
const {default:NpcType}=await at('cache/config/NpcType');
const {findPath}=await at('engine/GameMap');
const {CoordGrid}=await at('engine/CoordGrid');
const {approach,routePermitted,distance}=await at('hallumina/Travel');
const {chickenCircuit}=await at('hallumina/CombatTravel');
World.reload();World.gameMap.init();
const player=new Player('collision_fixture',1n,1n);player.level=0;
const spiders=[...World.npcs].filter(n=>n.type===59&&n.x>=3160&&n.x<=3210&&n.z>=3230&&n.z<=3260).map(n=>({x:n.x,z:n.z,range:NpcType.get(n.type).wanderrange+NpcType.get(n.type).huntrange}));
assert.equal(spiders.length,7);
const nodes=[{x:3222,z:3222},...approach.slice(0,-1),{x:3095,z:3250}],legs=[];
function leg(from,to,permitted){
 player.x=from.x;player.z=from.z;
 const packed=findPath(0,from.x,from.z,to.x,to.z),route=Array.from(packed,CoordGrid.unpackCoord),last=route.at(-1);
 assert(last&&last.x===to.x&&last.z===to.z,'Exact native endpoint required');
 assert(routePermitted(player,packed,false,permitted),'Every traversed tile must pass the production policy');
 let previous=from,minSeparation=Infinity;
 for(const next of route){let x=previous.x,z=previous.z;while(x!==next.x||z!==next.z){x+=Math.sign(next.x-x);z+=Math.sign(next.z-z);for(const s of spiders){const separation=distance({x,z},s)-s.range;assert(separation>0,'Route intersects the native spider wander/hunt envelope');minSeparation=Math.min(minSeparation,separation);}}previous=next;}
 legs.push({from,to,exact:true,policy:true,minSeparation,route});
}
for(const list of [nodes,[...nodes].reverse()])for(let i=1;i<list.length;i++)leg(list[i-1],list[i]);
leg({x:3184,z:3264},{x:3188,z:3280},chickenCircuit.permitted);
leg({x:3188,z:3280},{x:3184,z:3264},chickenCircuit.permitted);
console.log('HALLUMINA_TRAVEL_SURVEY='+JSON.stringify({offlineCollisionOnly:true,spiders,legs}));process.exit(0);
