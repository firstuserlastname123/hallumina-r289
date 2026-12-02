import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';
import {ResourceGoals,type GoalRecord,type ResourceGoal} from './ResourceGoals.js';
import {ownedResource,type ResourceCount} from './ResourceInventory.js';
import {planResource,type AcquisitionPlan,type Candidate} from './ResourcePlanner.js';
import {foodMetadata} from './CombatSupplies.js';
import type {Circuit} from './GatheringTravel.js';
export type ResourceContext={id:string;record:GoalRecord;store:ResourceGoals;secondaryLoot:'none'|'goals'|'bones'};
export class ResourceAcquisition {
 private record:GoalRecord;
 private signature='';
 private next=0;
 private counts:ResourceCount[]=[];
 plan?:AcquisitionPlan;
 candidates:Candidate[]=[];
 candidateCount=0;
 goal?:ResourceGoal;
 waitingReason:string|null=null;
 readonly metrics={reconciliations:0,replans:0,plannerMs:0,maxPlannerMs:0,completedGoals:0,failedPlans:0};
 constructor(private context:ResourceContext){this.record=context.record;}
 invalidate(){this.signature='';this.next=0;}
 refresh(p:Player,tick:number,circuit:Circuit,minimumFood:number){
  this.counts=this.record.goals.map(g=>ownedResource(p,g,this.record.reservations));this.metrics.reconciliations++;
  const signature=JSON.stringify([this.counts.map(c=>[c.itemId,c.inventory,c.bank,c.equipment,c.reserved]),p.getCombatLevel(),p.levels[3]<=0,foodMetadata().size]);
  if(signature===this.signature&&tick<this.next)return;
  const at=performance.now();this.signature=signature;this.next=tick+30;this.metrics.replans++;
  const previous=JSON.stringify(this.record.goals.map(g=>g.state));
  this.plan=undefined;this.goal=undefined;this.candidates=[];this.candidateCount=0;this.waitingReason=null;
  const ordered=this.record.goals.map((goal,index)=>({goal,count:this.counts[index],index})).sort((a,b)=>a.goal.priority-b.goal.priority||a.index-b.index);
  for(const {goal,count}of ordered){
   if(goal.state==='cancelled'||goal.state==='paused')continue;
   if(count.remaining===0){goal.state='complete';continue;}
   goal.state='pending';
   if(this.goal)continue;
   if(count.itemId<0){goal.state='blocked';this.waitingReason='UNKNOWN_NATIVE_ITEM';continue;}
   const result=planResource(p,count,circuit,minimumFood);
   if(!result.plan){goal.state='blocked';if(!this.candidates.length){this.candidates=result.candidates;this.candidateCount=result.candidateCount;this.waitingReason=result.waitingReason;}continue;}
   this.goal=goal;this.plan=result.plan;goal.state='active';this.candidates=result.candidates;this.candidateCount=result.candidateCount;this.waitingReason=null;
  }
  if(!this.goal&&!this.waitingReason)this.waitingReason=this.record.goals.some(g=>g.state==='paused')?'GOALS_PAUSED':this.record.goals.every(g=>g.state==='complete'||g.state==='cancelled')?'RESOURCE_GOALS_COMPLETE':'NO_ELIGIBLE_GOAL';
  this.metrics.completedGoals=this.record.goals.filter(g=>g.state==='complete').length;
  if(!this.plan&&this.waitingReason!=='RESOURCE_GOALS_COMPLETE')this.metrics.failedPlans++;
  if(previous!==JSON.stringify(this.record.goals.map(g=>g.state))){const old=this.record.revision;this.record=this.context.store.write(this.context.id,{...this.record,revision:old+1},old);}
  const ms=performance.now()-at;this.metrics.plannerMs+=ms;this.metrics.maxPlannerMs=Math.max(this.metrics.maxPlannerMs,ms);
 }
 resourceIds(){return [...new Set(this.record.goals.map(g=>ObjType.getId(g.item)).filter(id=>id>=0&&!foodMetadata().has(id)))];}
 retained(){return new Map(this.record.reservations.filter(r=>r.inventory==='inventory').map(r=>[ObjType.getId(r.item),r.quantity]));}
 needsSecuring(p:Player){return this.record.goals.some(g=>g.state==='complete'&&p.invTotal(InvType.INV,ObjType.getId(g.item))>(this.retained().get(ObjType.getId(g.item))??0)&&!foodMetadata().has(ObjType.getId(g.item)));}
 bankItems(){return [...new Set([...this.resourceIds(),...(this.context.secondaryLoot==='bones'?[ObjType.getId('bones')]:[])])];}
 lootPolicy(){const priority=this.plan?[this.plan.itemId]:[],secondary=this.context.secondaryLoot==='goals'?this.record.goals.filter(g=>!['complete','paused','cancelled'].includes(g.state)).map(g=>ObjType.getId(g.item)):this.context.secondaryLoot==='bones'?[ObjType.getId('bones')]:[];return {priorityIds:priority,allowedIds:[...new Set([...priority,...secondary])].filter(id=>id>=0&&!foodMetadata().has(id))};}
 snapshot(){return {objective:this.goal?.id??null,targetItem:this.plan?.item??null,targetQuantity:this.goal?.targetQuantity??null,goals:this.record.goals.map((g,i)=>({...g,...this.counts[i]})),selectedNpc:this.plan?.source.npc??null,source:this.plan?.source.id??null,candidate:this.plan?.candidate??null,candidates:this.candidates,candidateCount:this.candidateCount,waitingReason:this.waitingReason,revision:this.record.revision,metrics:this.metrics};}
}
