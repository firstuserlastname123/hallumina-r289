import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WorldGraph} from '../hallumina/playerbots/autonomous/WorldGraph.ts';
import {planNavigation} from '../hallumina/playerbots/autonomous/NavigationPlanner.ts';
const index=JSON.parse(fs.readFileSync(new URL('../hallumina/playerbots/autonomous/world-navigation-index.json',import.meta.url))),graph=new WorldGraph(index);
const tile=(x,z,level=0)=>({x,z,level}),access={tile:()=>true,node:n=>n.hazard<3};
test('regional graph derives membership and executable edge witnesses from native collision',()=>{
 assert(index.nodes.length<20000);assert(index.edges.length<100000);
 for(const edge of index.edges){assert.equal(graph.at(edge.exit)?.id,edge.from);assert.equal(graph.at(edge.entry)?.id,edge.to);if(!edge.transition){assert.equal(edge.exit.level,edge.entry.level);assert.equal(Math.abs(edge.exit.x-edge.entry.x)+Math.abs(edge.exit.z-edge.entry.z),1);}else assert(edge.transition.source.startsWith('scripts/'));}
});
test('cross-region source and bank planning is safe, bounded and independent in each direction',()=>{
 const source=tile(3228,3299),start=tile(3222,3222),bank=tile(3092,3243);
 for(const [from,to]of [[start,source],[source,bank],[bank,source]]){const result=planNavigation(graph,from,to,access);assert(result.plan,JSON.stringify({from,to,reason:result.reason}));assert(result.plan.expanded<=4096);assert(result.plan.edges.every(e=>access.node(graph.nodes[e.to])));}
 assert.equal(planNavigation(graph,start,source,access,new Set(),1).reason,'PATH_BUDGET_EXHAUSTED');
 assert.equal(planNavigation(graph,start,tile(100,100),access).reason,'UNSUPPORTED_DESTINATION');
});
test('height changes require directed native transition edges and cannot use geometric adjacency',()=>{
 const from=tile(3098,3266),to=tile(3102,3266,1),up=planNavigation(graph,from,to,access),down=planNavigation(graph,to,from,access);assert(up.plan);assert(down.plan);
 assert(up.plan.edges.some(e=>e.transition?.kind==='level'));assert(down.plan.edges.some(e=>e.transition?.kind==='level'));
 const blocked=new Set(index.edges.filter(e=>e.transition?.kind==='level').map(e=>e.id));assert.equal(planNavigation(graph,from,to,access,blocked).reason,'NO_SUPPORTED_PATH');
});
test('unknown, conditional and blocked edges grant no execution permission',()=>{
 const a=tile(0,0),b=tile(8,0),base={...index,nodes:[{id:0,...a,mask:'1',hazard:-1,multi:false},{id:1,...b,mask:'1',hazard:-1,multi:false}],edges:[]};
 for(const status of ['unverified','conditional','unsupported','blocked']){const g=new WorldGraph({...base,edges:[{id:0,from:0,to:1,exit:a,entry:b,cost:1,status}]});assert.equal(planNavigation(g,a,b,access).reason,'NO_SUPPORTED_PATH');}
 assert.equal(planNavigation(graph,tile(3222,3222),tile(3222,3222),{...access,tile:()=>false}).reason,'UNSAFE_ROUTE');
});
