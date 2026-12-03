// Native collision/model verification. No authenticated gameplay claim.
import assert from 'node:assert/strict';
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
console.log('HALLUMINA_NAVIGATION_MODEL='+JSON.stringify({synthetic:true,nativeCollision:true,exactEndpoint:true,levelMismatchRejected:true,unsafeIntermediateRejected:true,sharedInputBudget:true,discoveryBudget:true,pauseResumeCancel:true,unsupportedTransitionBlocked:true}));process.exit(0);
