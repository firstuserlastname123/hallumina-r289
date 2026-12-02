// Explicitly synthetic integrity/persistence/model checks; no gameplay claim.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
await at('engine/World'); // pinned Engine bootstrap order
const {ActivityAssignments}=await at('hallumina/ActivityAssignments');
const {solveBox}=await at('hallumina/RandomEventInteractions');
const {reconcileSignature,reconcileItemReceipts,deathReceipt}=await at('hallumina/RandomEventRecovery');
const {default:Inv}=await at('cache/config/InvType');
const {updateNativeScene}=await at('hallumina/NativeScene');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hallumina-event-goals-')),id='11111111-1111-4111-8111-111111111111';
try{
 const a=new ActivityAssignments(path.join(dir,'goals'));assert.equal(a.read(id),undefined);a.remember(id,{activity:'mining',region:'lumbridge'});
 const b=new ActivityAssignments(path.join(dir,'goals'));assert.deepEqual(b.read(id),{activity:'mining',region:'lumbridge'});assert.equal(fs.statSync(path.join(dir,'goals',id+'.json')).mode&0o077,0);
 assert.throws(()=>b.remember(id,{activity:'fishing',region:'lumbridge'}),/conflict/);assert.throws(()=>b.read('../bad'));
 const alias=path.join(dir,'alias');fs.symlinkSync(path.join(dir,'goals'),alias);assert.throws(()=>new ActivityAssignments(alias).read(id),/symlink/);
 const calls=[],p={x:3222,z:3222,level:0,lastMapZone:-1,lastZone:-1,buildArea:{rebuildZones(){}},cameraPackets:{clear(){}},updateAfkZones(){},triggerMapzone:(...a)=>calls.push(['map',...a]),triggerMapzoneExit:(...a)=>calls.push(['mapexit',...a]),triggerZone:(...a)=>calls.push(['zone',...a]),triggerZoneExit:(...a)=>calls.push(['zoneexit',...a])};
 updateNativeScene(p);assert.deepEqual(calls.map(c=>c[0]),['map','zone']);calls.length=0;updateNativeScene(p);assert.equal(calls.length,0);p.x+=64;updateNativeScene(p);assert.deepEqual(calls.map(c=>c[0]),['mapexit','map','zoneexit','zone']);
 const {default:Player}=await at('engine/entity/Player');const stationary=new Player('afk_fixture',1n,1n);stationary.x=3222;stationary.z=3222;for(let i=0;i<1002;i++)updateNativeScene(stationary);assert(stationary.zonesAfk());stationary.x+=22;updateNativeScene(stationary);assert(!stationary.zonesAfk());
 const shapes=['triangle','square','circle','star','halfmoon'],colours=['red','blue','yellow'];let cases=0;
 for(const a of shapes)for(const b of shapes)for(const c of shapes){if(new Set([a,b,c]).size!==3)continue;for(const x of colours)for(const y of colours)for(const z of colours){if(new Set([x,y,z]).size!==3)continue;const ss=[a,b,c],cs=[x,y,z],objects=ss.map((s,i)=>'macro_cube_'+cs[i]+s);for(let i=0;i<3;i++){assert.equal(solveBox(`What colour is the ${ss[i][0].toUpperCase()+ss[i].slice(1)}?`,cs,objects),i);assert.equal(solveBox(`Which shape is ${cs[i][0].toUpperCase()+cs[i].slice(1)}?`,ss,objects),i);cases+=2;}}}
 assert.equal(cases,2160);assert.equal(solveBox('Which shape is Red?',['Triangle','Triangle','Star'],['macro_cube_redtriangle','macro_cube_bluesquare','macro_cube_yellowstar']),null);
 assert(reconcileSignature('[[93,[[1,1]]]]','[[93,[[1,1],[2,1]]]]',[{inventory:93,id:2,count:1}]));
 assert(!reconcileSignature('[[93,[[1,1]]]]','[[93,[[1,1],[2,1],[3,1]]]]',[{inventory:93,id:2,count:1}]));
 assert(!reconcileSignature('[[93,[[1,1]]]]','[[93,[[1,1]]]]',[{inventory:93,id:2,count:1}]),'A reward lost after the receipt cannot disappear silently');
 assert(!reconcileItemReceipts(new Map(),new Map(),[{inventory:93,id:2,count:1}]));
 assert(reconcileItemReceipts(new Map([['93:1',1]]),new Map([['93:1',1],['93:2',1]]),[{inventory:93,id:2,count:1}]));
 assert(deathReceipt([{inventory:Inv.INV,id:1,count:-1},{inventory:Inv.WORN,id:2,count:-1},{inventory:Inv.INV,id:2,count:1}]));
 assert(!deathReceipt([{inventory:Inv.INV,id:1,count:-1},{inventory:Inv.INV,id:3,count:1}]),'Death cannot authorize a replacement item grant');
 assert(!deathReceipt([{inventory:Inv.INV,id:1,count:1}]));
 assert(!deathReceipt([{inventory:0,id:1,count:-1}]));
 console.log('HALLUMINA_EVENT_MODEL='+JSON.stringify({result:'PASS',synthetic:true,solverCases:cases,ambiguousRefused:true,assignmentRestart:true,reassignmentRefused:true,privateMetadata:true,symlinkRefused:true,nativeSceneTransitionQueue:true,nativeAfkTracking:true,nativeDeathReceiptValidated:true,unknownMutationRefused:true,lostRewardRefused:true}));
}finally{fs.rmSync(dir,{recursive:true,force:true});}
// Engine bootstrap owns worker handles even though this model starts no world.
process.exit(0);
