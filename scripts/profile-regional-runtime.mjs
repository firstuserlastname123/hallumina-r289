// Instrument only a stopped marked disposable world. The original and modified
// hashes are retained for reproducibility; no source/persistence in a real world
// or pinned checkout is touched. Invoke through the population observer.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {root} from './verify-upstreams.mjs';
export function instrument(runtime){
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-disposable.json'))),{schemaVersion:1});
 const require=createRequire(path.join(root,'engine/package.json')),ts=require('typescript');
 const existing=path.join(runtime,'bounded-profile-sources.json');
 if(fs.existsSync(existing)){const saved=JSON.parse(fs.readFileSync(existing));for(const [file,v] of Object.entries(saved))assert.equal(createHash('sha256').update(fs.readFileSync(path.join(runtime,'engine/src',file))).digest('hex'),v.instrumented);return saved;}
 const manifest={},files={
  'hallumina/PlanObservation.ts':['characterFacts','observeSite','liveSiteResources','siteNpcs'],
  'hallumina/Resources.ts':['nearbyLocations'],
  'hallumina/CombatTargets.ts':['monsters'],
  'hallumina/Fishing.ts':['candidates'],
  'hallumina/Mining.ts':['candidates'],
  'hallumina/CombatSuitability.ts':['combatSuitability'],
  'hallumina/NavigationPlanner.ts':['planNavigation'],
  'hallumina/NavigationSources.ts':['reachableBank'],
  'hallumina/PlayerbotRuntime.ts':['reviewRegionalGoal','reviewGoal','tick','control','nativeScene'],
  'hallumina/Banking.ts':['tick'],
  'hallumina/Gathering.ts':['tick','select'],
  'hallumina/Woodcutting.ts':['tick'],
  'hallumina/Combat.ts':['tick'],
  'hallumina/NavigationExecutor.ts':['tick'],
  'hallumina/WorldNavigation.ts':['tick'],
  'hallumina/RandomEvents.ts':['tick'],
  'hallumina/RandomEventRecovery.ts':['tick'],
  'hallumina/AutonomousPlans.ts':['write'],
  'hallumina/ActivityAssignments.ts':['replace'],
  'engine/entity/Player.ts':['save'],
  'server/login/LoginServer.ts':['start'],
  'server/login/LoginThread.ts':['start'],
  'hallumina/NativeScene.ts':['updateNativeScene'],
  'engine/World.ts':['cycle','processWorld','processClientsIn','processNpcEventQueue','processNpcs','processPlayers','processLogouts','processLogins','processZones','processInfo','processClientsOut','processCleanup','savePlayers','flushPlayer']
 };
 const hash=s=>createHash('sha256').update(s).digest('hex');
 for(const [file,names] of Object.entries(files)){
  const absolute=path.join(runtime,'engine/src',file);if(!fs.existsSync(absolute))continue;
  const source=fs.readFileSync(absolute,'utf8'),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true),edits=[];
  function visit(n){const body=ts.isPropertyAssignment(n)&&ts.isArrowFunction(n.initializer)?n.initializer.body:n.body;
  if((ts.isFunctionDeclaration(n)||ts.isMethodDeclaration(n)||ts.isPropertyAssignment(n))&&n.name&&names.includes(n.name.getText(ast))&&body&&ts.isBlock(body)){
   const name=file.replace('.ts','')+'.'+n.name.getText(ast),next=name==='engine/World.cycle'?', this.currentTick, this.nextTick':'';
   edits.push([body.getStart(ast)+1,`\nconst __profile=__begin(${JSON.stringify(name)}${next});try{\n`],[body.end-1,'\n}finally{__end(__profile);}\n']);
  }ts.forEachChild(n,visit);}visit(ast);
  if(!edits.length&&!file.startsWith('server/login/'))continue;edits.sort((a,b)=>b[0]-a[0]);let out=source;for(const [pos,insert] of edits)out=out.slice(0,pos)+insert+out.slice(pos);
  out="import {profileBegin as __begin,profileEnd as __end} from '#/hallumina/BoundedProfile.js';\n"+out;
  fs.writeFileSync(absolute,out);manifest[file]={original:hash(source),instrumented:hash(out),scopes:edits.length/2};
 }
 fs.copyFileSync(path.join(root,'scripts/fixtures/bounded-profile.ts'),path.join(runtime,'engine/src/hallumina/BoundedProfile.ts'));
 fs.writeFileSync(path.join(runtime,'bounded-profile-sources.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
 return manifest;
}
