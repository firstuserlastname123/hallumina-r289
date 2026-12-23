// Coordinator/graph tests, not native gameplay evidence. Adapted scenarios from
// the pinned rs2b0t mazeGraph/mazeWalk/selectRoute suites (MIT, N64Jive 2026).
import assert from 'node:assert/strict';
import test from 'node:test';
import {observedMazeRoute,MazeWalkProgress} from '../hallumina/playerbots/autonomous/MazeRouting.ts';
const route=(start,blocked=new Set())=>observedMazeRoute(start,n=>({0:[{to:1}],1:[{to:0},{to:2,door:'observed'}],2:[{to:1},{to:3}],3:[]}[n]??[]).filter(e=>!blocked.has(n+':'+e.to)),n=>n===3,()=>null);
test('observed cardinal BFS reconstructs doors from the actual current tile',()=>{assert.deepEqual(route(0).map(e=>e.to),[1,2,3]);assert.deepEqual(route(2).map(e=>e.to),[3]);});
test('learned wrong-side rejection blocks only that directed edge',()=>{assert.equal(route(0,new Set(['1:2'])),null);assert.deepEqual(route(2,new Set(['1:2'])).map(e=>e.to),[3]);});
test('an unrelated coordinate never borrows a corner route',()=>assert.equal(route(99),null));
test('a genuinely reachable goal at the current tile needs no walk',()=>assert.deepEqual(route(3),[]));
test('unreachable goal falls back only to observed exploration frontiers',()=>{const r=observedMazeRoute(0,n=>n<2?[{to:n+1}]:[],()=>false,n=>n===2?0:null);assert.deepEqual(r.map(e=>e.to),[1,2]);});
test('graph search is bounded even with an invalid unbounded edge provider',()=>assert.equal(observedMazeRoute(0,n=>[{to:n+1}],n=>n===5000,()=>null),null));
test('a long moving leg is not classified as stationary',()=>{const w=new MazeWalkProgress(0,0);for(let t=1;t<=40;t++)assert.equal(w.observe(t,t,true),'moving');});
test('three stationary legs stop a wall-pinned walk',()=>{const w=new MazeWalkProgress(0,0);assert.equal(w.observe(0,4,true),'retry');assert.equal(w.observe(0,8,true),'retry');assert.equal(w.observe(0,12,true),'stalled');});
test('genuine movement resets the stationary-leg counter',()=>{const w=new MazeWalkProgress(0,0);w.observe(0,4,false);w.observe(0,8,false);assert.equal(w.observe(1,9,true),'moving');assert.equal(w.observe(1,13,false),'retry');});
