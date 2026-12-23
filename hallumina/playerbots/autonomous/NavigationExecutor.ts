import type Player from '#/engine/entity/Player.js';
import {findPath} from '#/engine/GameMap.js';
import {NavigationInteraction} from './NavigationTransitions.js';
import {cancelAction} from './NativeActions.js';
import {type WorldGraph,type WorldTile,sameTile,tileKey,tileDistance} from './WorldGraph.js';
import {planNavigation,type NavigationPlan,type NavigationFailure} from './NavigationPlanner.js';
import {navigationAccess,navigationCondition,navigationAttacker,validateNavigationRoute} from './NavigationSafety.js';

export type NavigationState='ROUTE_REQUESTED'|'EVALUATING_ROUTES'|'ROUTE_SELECTED'|'TRAVELING'|'APPROACHING_INTERACTION'|'WAITING_FOR_NATIVE_INTERACTION'|'VERIFYING_TRANSITION'|'REPLANNING'|'EVADING_THREAT'|'SUSPENDED_BY_EVENT'|'ARRIVED'|'ROUTE_BLOCKED'|'MANUAL_INTERVENTION_REQUIRED';
export class NavigationExecutor {
 state:NavigationState='ROUTE_REQUESTED';reason:NavigationFailure|null=null;
 private plan?:NavigationPlan;private edgeIndex=0;private crossed=false;private next=0;
 private interaction?:NavigationInteraction;
 private excluded=new Set<number>();private cooling=new Map<number,number>();private last?:WorldTile;private movementTarget?:WorldTile;
 private progressTick=0;private deadline=0;private recent:string[]=[];
 readonly metrics={plans:0,routeAttempts:0,replans:0,failedLegs:0,stuck:0,oscillations:0,interactions:0,transitions:0,budgetWaits:0,planningMs:0,maxPlanningMs:0,executorMs:0,maxExecutorMs:0};
 constructor(readonly destination:WorldTile,private graph:WorldGraph,private budget:()=>boolean,private discover:()=>boolean,private event:(name:string,extra?:Record<string,unknown>)=>void=()=>{}){}
 get currentEdge(){return this.plan?.edges[this.edgeIndex];}
 approvedNavigationTransition(from:WorldTile,to:WorldTile,tick:number){return this.interaction?.approveRelocation(from,to,tick)??false;}
 nativeScript(name:string,aborted:boolean,source?:string){this.interaction?.nativeScript(name,aborted,source);}
 snapshot(){return {receipts:this.interaction?.receipts??[],state:this.state,reason:this.reason,destination:this.destination,edge:this.currentEdge?.id??null,leg:this.edgeIndex,legs:this.plan?.edges.length??0,excludedEdges:[...this.excluded],coolingEdges:[...this.cooling],metrics:{...this.metrics}};}
 fail(p:Player,reason:NavigationFailure){this.block(p,reason,true);}
 cancel(p:Player){cancelAction(p);this.plan=undefined;this.interaction=undefined;this.movementTarget=undefined;this.state='ROUTE_BLOCKED';this.reason='CANCELLED';}
 suspend(p:Player){cancelAction(p);this.plan=undefined;this.interaction=undefined;this.movementTarget=undefined;this.state='SUSPENDED_BY_EVENT';this.last=undefined;}
 resume(p:Player){cancelAction(p);this.plan=undefined;this.interaction=undefined;this.movementTarget=undefined;this.last={x:p.x,z:p.z,level:p.level};this.state='REPLANNING';this.reason=null;this.next=0;}
 private block(p:Player,reason:NavigationFailure,manual=false){cancelAction(p);this.movementTarget=undefined;this.reason=reason;this.state=manual?'MANUAL_INTERVENTION_REQUIRED':'ROUTE_BLOCKED';this.event('navigation_blocked',this.snapshot());}
    private retry(p:Player,tick:number,reason:NavigationFailure){
        cancelAction(p);
        this.movementTarget=undefined;
        this.recent=[];
        this.metrics.failedLegs++;
        const edge=this.currentEdge;
        if(edge){
            // A stopped leg may encounter a changing obstacle or lose its native waypoints.
            if(reason==='STUCK'||reason==='TARGET_NOT_REACHABLE')this.cooling.set(edge.id,tick+12);
            else this.excluded.add(edge.id);
        }
        if(this.metrics.replans>=3||this.excluded.size>=4){this.block(p,reason);return;}
        this.metrics.replans++;
        this.event('navigation_retry',{reason});
        this.plan=undefined;
        this.state='REPLANNING';
        this.next=tick+5;
        this.crossed=false;
    }
 tick(p:Player,tick:number){const at=performance.now();try{this.update(p,tick);}finally{const ms=performance.now()-at;this.metrics.executorMs+=ms;this.metrics.maxExecutorMs=Math.max(this.metrics.maxExecutorMs,ms);}return this.state;}
 private update(p:Player,tick:number){
  if(['ROUTE_BLOCKED','MANUAL_INTERVENTION_REQUIRED'].includes(this.state))return;
  const condition=navigationCondition(p);if(condition){this.block(p,condition);return;}
  if(this.interaction){const result=this.interaction.tick(p,tick,navigationAccess(this.graph,p));this.metrics.interactions+=this.interaction.inputs;this.interaction.inputs=0;if(result==='waiting'){this.state='WAITING_FOR_NATIVE_INTERACTION';return;}if(result==='complete'){this.event('navigation_transition_verified',{edge:this.currentEdge?.id,receipts:this.interaction.receipts,destination:{x:p.x,z:p.z,level:p.level}});this.metrics.transitions++;if(this.currentEdge?.transition?.kind==='level'){this.edgeIndex++;this.crossed=false;}else this.crossed=true;this.interaction=undefined;this.last={x:p.x,z:p.z,level:p.level};this.movementTarget=undefined;}else{this.interaction=undefined;if(result==='UNEXPECTED_RELOCATION')this.block(p,result,true);else this.retry(p,tick,result);return;}}
  if(navigationAttacker(p)){cancelAction(p);this.plan=undefined;this.interaction=undefined;this.movementTarget=undefined;this.state='EVADING_THREAT';this.reason='UNSAFE_ROUTE';return;}
  if(this.state==='EVADING_THREAT'){this.state='REPLANNING';this.reason=null;this.last=undefined;}
  if(this.state==='SUSPENDED_BY_EVENT')this.resume(p);
  if(this.last&&!sameTile(this.last,p)&&(this.last.level!==p.level||tileDistance(this.last,p)>2)){this.block(p,'UNEXPECTED_RELOCATION',true);return;}
  const position={x:p.x,z:p.z,level:p.level};
  if(!this.last||!sameTile(this.last,p)){
   this.progressTick=tick;this.recent.push(tileKey(p));if(this.recent.length>12)this.recent.shift();
   if(this.recent.length===12&&new Set(this.recent).size<=2){this.last=position;this.metrics.oscillations++;this.retry(p,tick,'STUCK');return;}
  }
  this.last=position;
  if(sameTile(p,this.destination)){cancelAction(p);this.state='ARRIVED';return;}
  if(this.state==='ARRIVED'){this.block(p,'UNEXPECTED_RELOCATION',true);return;}
  if(tick<this.next||p.delayed||p.protect||p.activeScript||!p.canAccess())return;
        if(!this.plan){
            if(!this.discover()){this.metrics.budgetWaits++;return;}
            for(const [edge,until] of this.cooling)if(tick>=until)this.cooling.delete(edge);
            const excluded=this.cooling.size?new Set([...this.excluded,...this.cooling.keys()]):this.excluded;
            this.state='EVALUATING_ROUTES';
            const result=planNavigation(this.graph,p,this.destination,navigationAccess(this.graph,p),excluded);
            this.metrics.plans++;
            if(!result.plan){
                if(result.reason==='NO_SUPPORTED_PATH'&&this.cooling.size){
                    this.state='REPLANNING';
                    this.next=Math.min(...this.cooling.values());
                }else this.block(p,result.reason);
                return;
            }
            this.plan=result.plan;
            this.metrics.planningMs+=result.plan.planningMs;
            this.metrics.maxPlanningMs=Math.max(this.metrics.maxPlanningMs,result.plan.planningMs);
            this.edgeIndex=0;
            this.crossed=false;
            this.state='ROUTE_SELECTED';
            this.event('navigation_route_selected',{cost:result.plan.cost,expanded:result.plan.expanded,legs:result.plan.edges.length,destination:this.destination});
        }
  const edge=this.currentEdge;
  const target=edge?(this.crossed?edge.entry:edge.exit):this.destination;
  if(sameTile(p,target)){
   this.movementTarget=undefined;
   if(edge?.transition&&!this.crossed){this.interaction=new NavigationInteraction(edge,this.budget);this.state='APPROACHING_INTERACTION';return;}
   if(edge){if(this.crossed){this.edgeIndex++;this.crossed=false;}else this.crossed=true;}
   return;
  }
  if(this.movementTarget){
   if(tick-this.progressTick>=12||tick>=this.deadline||!p.hasWaypoints()){this.metrics.stuck++;this.retry(p,tick,'STUCK');}return;
  }
  if(!this.budget()){this.metrics.budgetWaits++;return;}
  const route=findPath(p.level,p.x,p.z,target.x,target.z);this.metrics.routeAttempts++;
  if(!validateNavigationRoute(p,route,target,navigationAccess(this.graph,p))){this.retry(p,tick,'TARGET_NOT_REACHABLE');return;}
  cancelAction(p);p.run=0;p.queueWaypoints(route);this.movementTarget=target;this.progressTick=tick;this.deadline=tick+60;this.state='TRAVELING';
 }
}
