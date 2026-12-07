import type Player from '#/engine/entity/Player.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import World from '#/engine/World.js';
import Environment from '#/util/Environment.js';
import {canTravel} from '#/engine/GameMap.js';
import {CollisionType} from '#/engine/routefinder/index.js';
import {CoordGrid} from '#/engine/CoordGrid.js';
import {nativeAttacker} from './Safety.js';
import {type WorldGraph,type WorldTile,type NavigationNode,sameTile} from './WorldGraph.js';
import type {NavigationAccess} from './NavigationPlanner.js';

const variable=(p:Player,name:string)=>{const id=VarPlayerType.getId(name);return id<0?0:p.vars[id];};
export function navigationCondition(p:Player):'NATIVE_DEATH'|'UNSAFE_ROUTE'|null {
 if(p.levels[3]<=0||variable(p,'death')===1)return 'NATIVE_DEATH';
 if(p.levels[3]*100/Math.max(1,p.baseLevels[3])<30||variable(p,'poison')>0||variable(p,'wilderness')>0||variable(p,'lastcombat_pvp')>0&&variable(p,'lastcombat_pvp')+8>World.currentTick)return 'UNSAFE_ROUTE';
 return null;
}
export const navigationAttacker=nativeAttacker;
export function navigationAccess(graph:WorldGraph,p:Player):NavigationAccess {
 const node=(n:NavigationNode)=>n.hazard<p.getCombatLevel();
 const tile=(t:WorldTile)=>{
  if(![t.x,t.z,t.level].every(Number.isSafeInteger)||t.x<0||t.z<0||t.level<0||t.level>3)return false;
  // Conservative exclusion includes Wilderness warning tiles and underground
  // Wilderness coordinates; no dangerous-route opt-in is supplied in v1.
  if(t.level===0&&(t.z>=3512&&t.z<6400||t.z>=9912))return false;
  const n=graph.at(t);return !!n&&node(n)&&(Environment.node.members&&p.members||World.gameMap.isFreeToPlay(t.x,t.z));
 };
 return {node,tile};
}
/** Expand native turning points with a hard cap, rejecting height mismatches,
 * nearest endpoints, current collision and unsafe intermediate tiles. */
export function validateNavigationRoute(p:Player,route:ArrayLike<number>,destination:WorldTile,access:NavigationAccess,maximumTiles=128){
 if(destination.level!==p.level||!access.tile(p)||!access.tile(destination))return false;
 const points=Array.from(route,CoordGrid.unpackCoord),end=points.at(-1)??p;
 if(!sameTile(end,destination))return false;
 let previous:WorldTile={x:p.x,z:p.z,level:p.level},count=0;
 for(const next of points){if(next.level!==p.level)return false;let x=previous.x,z=previous.z;
  while(x!==next.x||z!==next.z){if(++count>maximumTiles)return false;const dx=Math.sign(next.x-x),dz=Math.sign(next.z-z);if(!canTravel(p.level,x,z,dx,dz,p.width,p.blockWalkFlag(),CollisionType.NORMAL))return false;x+=dx;z+=dz;if(!access.tile({x,z,level:p.level}))return false;}
  previous=next;
 }
 return true;
}
