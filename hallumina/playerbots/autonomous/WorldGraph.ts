import fs from 'node:fs';

export type WorldTile={x:number;z:number;level:number};
export type NavigationNode={id:number;x:number;z:number;level:number;mask:string;hazard:number;multi:boolean};
export type NavigationTransition={kind:'open'|'level';loc:WorldTile&{type:number;name:string;shape:number;angle:number};op:number;option:string;source:string;destination:WorldTile;prepare?:{type:number;op:number;option:string}};
export type NavigationEdge={id:number;from:number;to:number;exit:WorldTile;entry:WorldTile;cost:number;status:'confirmed'|'interaction'|'conditional'|'blocked'|'unverified'|'unsupported';transition?:NavigationTransition};
export type SpawnLocation=WorldTile&{npc:number;name:string;source:string;line:number;loaded:boolean};
export type BankDestination={id:string;loc:WorldTile&{type:number};anchor:WorldTile;area:{minX:number;maxX:number;minZ:number;maxZ:number};source:string};
export type WorldNavigationIndex={schemaVersion:1;content:string;engine:string;sourceHash:string;nodes:NavigationNode[];edges:NavigationEdge[];spawns:SpawnLocation[];banks:BankDestination[];gaps:{name:string;reason:string;source:string}[];report:Record<string,unknown>};
export const tileKey=(p:WorldTile)=>`${p.level}:${p.x}:${p.z}`;
export const sameTile=(a:WorldTile,b:WorldTile)=>a.level===b.level&&a.x===b.x&&a.z===b.z;
export const tileDistance=(a:WorldTile,b:WorldTile)=>a.level===b.level?Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z)):Infinity;
const cellKey=(p:WorldTile)=>`${p.level}:${p.x>>3}:${p.z>>3}`;

/** Shared regional components with compact 64-bit tile membership, never a
 * permanent tile-object graph. Construction happens once per process. */
export class WorldGraph {
 readonly measurements:{loadMs:number;observedHeapDelta:number;artifactBytes:number;nodes:number;edges:number};
 readonly nodes:readonly NavigationNode[];
 readonly edges:readonly NavigationEdge[];
 readonly outgoing=new Map<number,readonly NavigationEdge[]>();
 private distanceUnit=1;
 private planarDistance(a:NavigationNode,b:NavigationNode){return Math.max(Math.abs(a.x-b.x),Math.abs(a.z%6400-b.z%6400));}
 // A consistent lower bound derived from every admitted edge's actual cost.
 // Folding underground coordinates keeps ladders in the same planar metric.
 lowerBound(a:NavigationNode,b:NavigationNode){return this.planarDistance(a,b)*this.distanceUnit;}
 private cells=new Map<string,{node:NavigationNode;mask:bigint}[]>();
 constructor(readonly index:WorldNavigationIndex,started=performance.now(),heapBefore=process.memoryUsage().heapUsed,artifactBytes=0){
  if(index.schemaVersion!==1||index.content!=='a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe'||index.engine!=='ddd01b3f32f0a04a18f05a468da962f57d0a1708'||index.nodes.length>20000||index.edges.length>100000)throw Error('unsupported_navigation_index');
  this.nodes=index.nodes;this.edges=index.edges;
  for(const node of this.nodes){const key=cellKey(node),rows=this.cells.get(key)??[];rows.push({node,mask:BigInt('0x'+node.mask)});this.cells.set(key,rows);}
  for(const edge of this.edges){if(!this.nodes[edge.from]||!this.nodes[edge.to]||this.at(edge.exit)?.id!==edge.from||this.at(edge.entry)?.id!==edge.to||!Number.isFinite(edge.cost)||edge.cost<0)throw Error('invalid_navigation_edge');const rows=this.outgoing.get(edge.from)??[];this.outgoing.set(edge.from,[...rows,edge]);const distance=this.planarDistance(this.nodes[edge.from],this.nodes[edge.to]);if(distance)this.distanceUnit=Math.min(this.distanceUnit,edge.cost/distance);}
  this.measurements={loadMs:performance.now()-started,observedHeapDelta:process.memoryUsage().heapUsed-heapBefore,artifactBytes,nodes:this.nodes.length,edges:this.edges.length};
 }
 at(p:WorldTile){const bit=1n<<BigInt((p.x&7)+8*(p.z&7));return this.cells.get(cellKey(p))?.find(row=>(row.mask&bit)!==0n)?.node;}
}
let shared:WorldGraph|undefined;
export function worldGraph(){
 if(shared)return shared;const started=performance.now(),heapBefore=process.memoryUsage().heapUsed,bytes=fs.readFileSync(new URL('./world-navigation-index.json',import.meta.url));
 return shared=new WorldGraph(JSON.parse(bytes.toString('utf8')),started,heapBefore,bytes.length);
}
