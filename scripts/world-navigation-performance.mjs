// Offline graph measurements; no authenticated/world-tick scalability claim.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {worldGraph} from '../hallumina/playerbots/autonomous/WorldGraph.ts';
import {planNavigation,navigationPlanningMetrics} from '../hallumina/playerbots/autonomous/NavigationPlanner.ts';
assert.equal(typeof global.gc,'function','Run with --expose-gc and the installed tsx loader.');
global.gc();const before=process.memoryUsage().heapUsed,at=performance.now(),graph=worldGraph(),loadMs=performance.now()-at;global.gc();const retainedHeapBytes=process.memoryUsage().heapUsed-before;
const points=[[3222,3222],[3092,3243],[3185,3436],[2948,3366],[3094,3489],[3261,3259],[3231,3297]].map(([x,z])=>({x,z,level:0})),access={tile:()=>true,node:n=>n.hazard<3};
const samples=[];let connected=0;for(let i=0;i<210;i++){const start=performance.now(),result=planNavigation(graph,points[i%points.length],points[(i*3+1)%points.length],access);samples.push(performance.now()-start);if(result.plan)connected++;}
const sorted=[...samples].sort((a,b)=>a-b),total=samples.reduce((a,b)=>a+b,0);
const result={category:'offline graph benchmark; not native gameplay or population scalability',sourceHash:graph.index.sourceHash,artifactBytes:graph.measurements.artifactBytes,loadMs,retainedHeapBytes,nodes:graph.nodes.length,edges:graph.edges.length,queries:samples.length,connected,queriesPerSecond:samples.length/(total/1000),planningMs:{mean:total/samples.length,p95:sorted[Math.ceil(sorted.length*.95)-1],p99:sorted[Math.ceil(sorted.length*.99)-1],max:sorted.at(-1)},instrumentation:navigationPlanningMetrics()};
fs.writeFileSync(new URL('../docs/evidence/world-navigation/graph-performance.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
