import type Player from '#/engine/entity/Player.js';
import type {BehaviorController,BehaviorState} from './Behavior.js';
import {NavigationExecutor} from './NavigationExecutor.js';
import {worldGraph,type WorldTile} from './WorldGraph.js';
import {NavigationGoals,type NavigationGoal} from './NavigationGoals.js';
import {navigationAccess} from './NavigationSafety.js';
import {EventEscape} from './RandomEventRecovery.js';
import {navigationAttacker} from './NavigationSafety.js';

/** Optional standalone durable journey. The ordinary assignment remains intact;
 * arrival holds the character for explicit operator review or safe logout.
 * An activity approach supplies no goal store because ActivityAssignments owns
 * its durable intent. Runtime hands arrival back to the assigned controller. */
export class WorldNavigation implements BehaviorController {
 readonly activity='navigation';state:BehaviorState='ROUTE_REQUESTED';paused=false;
 readonly journey:NavigationExecutor;private escape?:EventEscape;private halted=false;
 constructor(private id:string,private record:NavigationGoal,private goals:NavigationGoals|undefined,budget:()=>boolean,discover:()=>boolean,event:(name:string,extra?:Record<string,unknown>)=>void){this.paused=record.state==='paused';this.journey=new NavigationExecutor(record.destination,worldGraph(),budget,discover,event);this.budget=budget;}
 private updateRecord(value:NavigationGoal,revision:number){return this.goals?this.goals.write(this.id,value,revision):value;}
 private budget:()=>boolean;
 snapshot(_p:Player){return {activity:this.activity,state:this.state,paused:this.paused,navigation:this.journey.snapshot()};}
 locationSupported(p:WorldTile){return !!worldGraph().at(p);}
 suspendNavigation(p:Player){if(this.journey.state!=='SUSPENDED_BY_EVENT')this.journey.suspend(p);}
 approvedNavigationTransition(from:WorldTile,to:WorldTile,tick:number){return this.journey.approvedNavigationTransition(from,to,tick);}
 nativeScript(name:string,aborted:boolean,source?:string){this.journey.nativeScript(name,aborted,source);}
 stop(p:Player){this.journey.suspend(p);}
 pause(){this.paused=true;if(this.record.state==='active')this.record=this.updateRecord({...this.record,state:'paused',revision:this.record.revision+1},this.record.revision);}
 resume(_tick:number,p?:Player){this.paused=false;if(this.record.state==='paused')this.record=this.updateRecord({...this.record,state:'active',revision:this.record.revision+1},this.record.revision);if(p)this.journey.resume(p);}
 tick(p:Player,tick:number){
  if(this.halted){this.state='MANUAL_INTERVENTION_REQUIRED';return;}
  if(this.record.state==='cancelled'){this.journey.cancel(p);this.state='ROUTE_BLOCKED';return;}
  if(this.paused&&!navigationAttacker(p)&&!this.escape){if(this.record.state!=='paused')this.record=this.updateRecord({...this.record,state:'paused',revision:this.record.revision+1},this.record.revision);this.journey.suspend(p);this.state='ACTIVITY_WAITING';return;}
  const attacker=navigationAttacker(p);
  if(attacker&&!this.escape){this.journey.suspend(p);this.escape=new EventEscape(p,attacker,tick,this.budget,navigationAccess(worldGraph(),p).tile);}
  if(this.escape){this.state='EVADING_THREAT';const result=this.escape.tick(p,tick);if(result==='arrived'){this.escape=undefined;this.journey.resume(p);}else if(result==='failed'){this.escape=undefined;this.journey.fail(p,'UNSAFE_ROUTE');this.halted=true;this.state='MANUAL_INTERVENTION_REQUIRED';}return;}
  this.state=this.journey.tick(p,tick);
 }
}
