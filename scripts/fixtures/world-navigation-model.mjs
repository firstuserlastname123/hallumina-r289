// Native collision/model verification. No authenticated gameplay claim.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player'),{default:Var}=await at('cache/config/VarPlayerType');
const {findPath}=await at('engine/GameMap'),{worldGraph}=await at('hallumina/WorldGraph'),{NavigationExecutor}=await at('hallumina/NavigationExecutor'),{navigationAccess,validateNavigationRoute}=await at('hallumina/NavigationSafety');
World.reload();World.gameMap.init();
const p=new Player('navigation_model',1n,1n);p.x=3222;p.z=3222;p.level=0;p.levels[3]=p.baseLevels[3]=10;p.vars[Var.getId('aggressive_npc')]=-1;
const graph=worldGraph(),access=navigationAccess(graph,p),target={x:3223,z:3222,level:0},route=findPath(0,p.x,p.z,target.x,target.z);
assert(validateNavigationRoute(p,route,target,access));assert(!validateNavigationRoute(p,route,{...target,level:1},access));assert(!validateNavigationRoute(p,route,{...target,x:target.x+1},access));assert(!validateNavigationRoute(p,route,target,{...access,tile:t=>t.x!==target.x}));
let inputs=0,discoveries=0;const journey=new NavigationExecutor(target,graph,()=>{inputs++;return false;},()=>{discoveries++;return true;});journey.tick(p,1);assert.equal(journey.metrics.routeAttempts,0);assert.equal(inputs,1);assert.equal(discoveries,1);assert(!p.hasWaypoints());
journey.suspend(p);assert.equal(journey.state,'SUSPENDED_BY_EVENT');journey.resume(p);assert.equal(journey.state,'REPLANNING');journey.cancel(p);assert.equal(journey.reason,'CANCELLED');
const height=new NavigationExecutor({x:3102,z:3266,level:1},graph,()=>false,()=>true);p.x=3098;p.z=3266;height.tick(p,2);assert.equal(height.state,'APPROACHING_INTERACTION');assert.equal(height.metrics.interactions,0);
const {NavigationGoals,validateNavigationGoal}=await at('hallumina/NavigationGoals');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'navigation-goals-')),id=randomUUID(),store=new NavigationGoals(directory),record={schemaVersion:1,revision:0,destination:target,state:'active'};
try{assert.equal(store.read(id),undefined);store.write(id,record,null);assert.deepEqual(new NavigationGoals(directory).read(id),record);assert.equal(fs.statSync(path.join(directory,id+'.json')).mode&0o077,0);assert.throws(()=>store.write(id,record,null),/conflict/);assert.throws(()=>validateNavigationGoal({...record,xp:100}));assert.throws(()=>validateNavigationGoal({...record,destination:{...target,level:4}}));assert.throws(()=>store.read('../foreign'));const foreign=randomUUID();fs.symlinkSync(path.join(directory,id+'.json'),path.join(directory,foreign+'.json'));assert.throws(()=>store.read(foreign));fs.unlinkSync(path.join(directory,foreign+'.json'));fs.linkSync(path.join(directory,id+'.json'),path.join(directory,foreign+'.json'));assert.throws(()=>store.read(id));fs.unlinkSync(path.join(directory,foreign+'.json'));store.write(id,{...record,revision:1,state:'paused'},0);assert.equal(store.read(id).state,'paused');}finally{fs.rmSync(directory,{recursive:true});}
console.log('HALLUMINA_NAVIGATION_MODEL='+JSON.stringify({synthetic:true,durablePrivateIntent:true,revisionConflict:true,unsafeAliasesRejected:true,nativeCollision:true,exactEndpoint:true,levelMismatchRejected:true,unsafeIntermediateRejected:true,sharedInputBudget:true,discoveryBudget:true,pauseResumeCancel:true,unsupportedTransitionBlocked:true}));process.exit(0);
