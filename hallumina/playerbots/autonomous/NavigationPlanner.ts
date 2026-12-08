import {type WorldGraph,type WorldTile,type NavigationEdge,type NavigationNode,sameTile,tileDistance} from './WorldGraph.js';
export type NavigationFailure='NO_SUPPORTED_PATH'|'LOCKED_TRANSITION'|'MISSING_QUEST_REQUIREMENT'|'MISSING_KEY'|'UNSAFE_ROUTE'|'NATIVE_TRANSITION_FAILED'|'DUNGEON_EXIT_UNKNOWN'|'TARGET_NOT_REACHABLE'|'PATH_BUDGET_EXHAUSTED'|'UNSUPPORTED_DESTINATION'|'UNEXPECTED_RELOCATION'|'NATIVE_DEATH'|'STUCK'|'PAUSED'|'CANCELLED';
export type NavigationPlan={origin:WorldTile;destination:WorldTile;edges:readonly NavigationEdge[];cost:number;expanded:number;planningMs:number};
export type PlanningResult={plan:NavigationPlan;reason?:never}|{plan?:never;reason:NavigationFailure};
export type NavigationAccess={node:(n:NavigationNode)=>boolean;tile:(t:WorldTile)=>boolean};
const timings:number[]=[];let queryCount=0,totalMs=0,maximumMs=0,firstQueryAt=0;
export function navigationPlanningMetrics(){
 const sorted=[...timings].sort((a,b)=>a-b),percentile=(p:number)=>sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]??0;
 return {queries:queryCount,queriesPerSecond:queryCount?queryCount/Math.max(.001,(performance.now()-firstQueryAt)/1000):0,totalMs,meanMs:totalMs/Math.max(1,queryCount),p95Ms:percentile(.95),p99Ms:percentile(.99),maxMs:maximumMs,window:timings.length};
}
// Binary heap keeps search work bounded without O(frontier^2) sorting.
class Frontier {
 private rows:{id:number;cost:number;priority:number}[]=[];
 push(row:{id:number;cost:number;priority:number}){this.rows.push(row);let i=this.rows.length-1;while(i){const p=(i-1)>>1;if(this.rows[p].priority<=row.priority)break;this.rows[i]=this.rows[p];i=p;}this.rows[i]=row;}
 pop(){const root=this.rows[0],last=this.rows.pop();if(this.rows.length&&last){let i=0;while(i*2+1<this.rows.length){let c=i*2+1;if(c+1<this.rows.length&&this.rows[c+1].priority<this.rows[c].priority)c++;if(this.rows[c].priority>=last.priority)break;this.rows[i]=this.rows[c];i=c;}this.rows[i]=last;}return root;}
 get length(){return this.rows.length;}
}
export function planNavigation(graph:WorldGraph,origin:WorldTile,destination:WorldTile,access:NavigationAccess,excluded:ReadonlySet<number>=new Set(),limit=4096):PlanningResult{
 const begun=performance.now();if(!queryCount)firstQueryAt=begun;
 try{
 const at=performance.now(),start=graph.at(origin),end=graph.at(destination);
 if(!start||!end)return {reason:'UNSUPPORTED_DESTINATION'};
 if(!access.tile(origin)||!access.tile(destination)||!access.node(start)||!access.node(end))return {reason:'UNSAFE_ROUTE'};
 const queue=new Frontier(),cost=new Map<number,number>([[start.id,0]]),previous=new Map<number,NavigationEdge>();queue.push({id:start.id,cost:0,priority:graph.lowerBound(start,end)});let expanded=0;
 while(queue.length){
  const current=queue.pop();if(current.cost!==cost.get(current.id))continue;
  if(++expanded>Math.min(8192,Math.max(1,limit)))return {reason:'PATH_BUDGET_EXHAUSTED'};
  if(current.id===end.id){const edges:NavigationEdge[]=[];let id=end.id;while(id!==start.id){const edge=previous.get(id);if(!edge||edges.length>=2048)return {reason:'PATH_BUDGET_EXHAUSTED'};edges.push(edge);id=edge.from;}edges.reverse();return {plan:{origin:{...origin},destination:{...destination},edges,cost:current.cost+(sameTile(origin,destination)?0:tileDistance(origin,destination)===Infinity?0:tileDistance(origin,destination)),expanded,planningMs:performance.now()-at}};}
  for(const edge of graph.outgoing.get(current.id)??[]){if(excluded.has(edge.id)||!['confirmed','interaction'].includes(edge.status)||!access.node(graph.nodes[edge.to])||!access.tile(edge.exit)||!access.tile(edge.entry))continue;const next=current.cost+edge.cost;if(next>=(cost.get(edge.to)??Infinity))continue;cost.set(edge.to,next);previous.set(edge.to,edge);queue.push({id:edge.to,cost:next,priority:next+graph.lowerBound(graph.nodes[edge.to],end)});}
 }
 return {reason:'NO_SUPPORTED_PATH'};
 }finally{const elapsed=performance.now()-begun;timings[queryCount%1024]=elapsed;queryCount++;totalMs+=elapsed;maximumMs=Math.max(maximumMs,elapsed);}
}
