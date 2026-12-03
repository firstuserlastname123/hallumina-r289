import type Player from '#/engine/entity/Player.js';
import World from '#/engine/World.js';
import LocType from '#/cache/config/LocType.js';
import {canTravel,reachedLoc} from '#/engine/GameMap.js';
import {CollisionType} from '#/engine/routefinder/index.js';
import {locationAction,cancelAction} from './NativeActions.js';
import {validateNavigationRoute} from './NavigationSafety.js';
import {sameTile,type NavigationEdge,type WorldTile} from './WorldGraph.js';
import type {NavigationAccess,NavigationFailure} from './NavigationPlanner.js';

type Result='waiting'|'complete'|NavigationFailure;
/** One native action at a time; a receipt binds the visible operation and its
 * audited script source to an observed collision/position outcome. */
export class NavigationInteraction {
 private deadline=0;private issued=false;private prepared=false;
 private receipt=false;private aborted=false;private expectedOp=0;
 private approved=false;
 private origin?:WorldTile;private source='';private preparing=false;
 readonly receipts:{script:string;source:string;aborted:boolean}[]=[];
 inputs=0;
 constructor(readonly edge:NavigationEdge,private budget:()=>boolean){}
 approveRelocation(from:WorldTile,to:WorldTile,tick:number){const t=this.edge.transition;if(this.approved||!this.issued||this.preparing||!this.receipt||this.aborted||tick>this.deadline||t?.kind!=='level'||!this.origin||!sameTile(from,this.origin)||!sameTile(to,t.destination))return false;this.approved=true;return true;}
 nativeScript(name:string,aborted:boolean,source?:string){
  if(!this.issued||!source||source.split('/').at(-1)!==this.source||!name.startsWith(`[oploc${this.expectedOp},`))return;
  this.receipt||=!aborted;this.aborted||=aborted;if(this.receipts.length<4)this.receipts.push({script:name,source,aborted});
 }
 tick(p:Player,tick:number,access:NavigationAccess):Result {
  const transition=this.edge.transition;if(!transition)return 'NATIVE_TRANSITION_FAILED';
  const l=transition.loc;
  const closed=World.getLoc(l.x,l.z,l.level,l.type);
  // Another legitimate actor may already have opened this obstacle. Current
  // native collision, rather than a fabricated receipt, proves the walking edge.
  if(!this.issued&&transition.kind==='open'&&!closed&&canTravel(this.edge.exit.level,this.edge.exit.x,this.edge.exit.z,this.edge.entry.x-this.edge.exit.x,this.edge.entry.z-this.edge.exit.z,p.width,0,CollisionType.NORMAL))return 'complete';
  if(this.issued){
   if(this.aborted)return 'NATIVE_TRANSITION_FAILED';
   if(transition.kind==='level'&&!sameTile(p,this.origin!)&&(this.preparing||!sameTile(p,transition.destination)))return 'UNEXPECTED_RELOCATION';
   if(transition.kind==='open'&&!sameTile(p,this.origin!))return 'UNEXPECTED_RELOCATION';
   if(tick>=this.deadline)return 'NATIVE_TRANSITION_FAILED';
   if(p.activeScript||p.protect||p.delayed)return 'waiting';
   if(!this.receipt)return 'waiting';
   if(transition.prepare&&!this.prepared){
    if(!closed||!sameTile(p,this.origin!))return 'NATIVE_TRANSITION_FAILED';
    this.prepared=true;this.issued=false;this.receipt=false;
   }else if(transition.kind==='level')return sameTile(p,transition.destination)&&access.tile(p)?'complete':'NATIVE_TRANSITION_FAILED';
   else return !closed&&canTravel(this.edge.exit.level,this.edge.exit.x,this.edge.exit.z,this.edge.entry.x-this.edge.exit.x,this.edge.entry.z-this.edge.exit.z,p.width,0,CollisionType.NORMAL)?'complete':'NATIVE_TRANSITION_FAILED';
  }
  if(!sameTile(p,this.edge.exit))return 'TARGET_NOT_REACHABLE';
  const prepare=transition.prepare&&!this.prepared&&!closed?transition.prepare:undefined;
  if(transition.prepare&&closed)this.prepared=true;
  const loc=prepare?World.getLoc(l.x,l.z,l.level,prepare.type):closed;
  if(!loc||!loc.isValid()||loc.shape!==l.shape||loc.angle!==l.angle||loc.level!==p.level)return 'NATIVE_TRANSITION_FAILED';
  const type=LocType.get(loc.type),op=prepare?.op??transition.op,option=prepare?.option??transition.option;
  if(type.multivarbit!==-1||type.op?.[op-1]!==option||option.toLowerCase()==='hidden')return 'LOCKED_TRANSITION';
  if(!reachedLoc(p.level,p.x,p.z,loc.x,loc.z,loc.width,loc.length,p.width,loc.angle,loc.shape,type.forceapproach))return 'TARGET_NOT_REACHABLE';
  if(!this.budget())return 'waiting';
  if(!locationAction(p,loc,op))return 'NATIVE_TRANSITION_FAILED';
  const route=p.waypoints.filter((_,i)=>i<=p.waypointIndex).reverse();
  if(!validateNavigationRoute(p,route,p,access)){cancelAction(p);return 'TARGET_NOT_REACHABLE';}
  this.origin={x:p.x,z:p.z,level:p.level};this.preparing=!!prepare;this.inputs++;this.deadline=tick+20;this.issued=true;this.expectedOp=op;this.source=transition.source.split('/').at(-1)!;
  return 'waiting';
 }
}
