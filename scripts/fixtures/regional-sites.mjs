// Offline native interactions. Synthetic prerequisites, no authentication or save writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')),{schemaVersion:1});
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Font}=await at('cache/config/FontType');
const {trainingSites}=await at('hallumina/TrainingSites'),{characterFacts,observeSite}=await at('hallumina/PlanObservation'),{nearbyLocations,treeMetadata}=await at('hallumina/Resources');
const {locationAction,cancelAction}=await at('hallumina/NativeActions'),{navigationAccess}=await at('hallumina/NavigationSafety'),{worldGraph}=await at('hallumina/WorldGraph'),{routePermitted}=await at('hallumina/Travel');
Font.load('data/pack');World.reload();World.gameMap.init();const result=[];
for(const site of trainingSites.filter(s=>s.enabled&&s.activity==='woodcutting')){
 const p=new Player('native_site_fixture',1n,1n);p.slot=1;p.x=site.anchor.x;p.z=site.anchor.z;p.level=0;p.members=true;p.isActive=true;
 p.baseLevels[8]=p.levels[8]=80;p.baseLevels[3]=p.levels[3]=80;p.invAdd(Inv.INV,Obj.getId('rune_axe'),1);
 World.players[1]=p;World.playerLoop.add(1n,p);World.gameMap.getZone(p.x,p.z,p.level).enter(p);
 const facts=characterFacts(p,2),observation=observeSite(site,p,facts,0),access=navigationAccess(worldGraph(),p);
 const candidates=nearbyLocations(site.area.minX,site.area.maxX,site.area.minZ,site.area.maxZ).filter(l=>{const t=treeMetadata().get(l.type);return l.isValid()&&t&&site.products.includes(Obj.get(t.product).debugname)&&t.level<=80;});
 let interaction,delta=0;const xp=p.stats[8];
 for(const loc of candidates){const resource=treeMetadata().get(loc.type),originalType=loc.type;if(!resource)continue;if(!locationAction(p,loc,1,true))continue;if(!routePermitted(p,p.waypoints.filter((_,i)=>i<=p.waypointIndex).reverse(),false,access.tile)){cancelAction(p);continue;}
  for(let tick=0;tick<400;tick++){World.currentTick++;p.resetEntity(false);World.processPlayers();World.processZones();if(p.stats[8]>xp)break;}
  delta=p.stats[8]-xp;if(delta){interaction={x:loc.x,z:loc.z,type:originalType,product:Obj.get(resource.product).debugname};break;}cancelAction(p);
 }
 result.push({site:site.id,anchorAllowed:access.tile(site.anchor),observation:observation??null,candidateCount:candidates.length,xpTenthsGained:delta,interaction:interaction??null});cancelAction(p);World.players[1]=null;p.unlink();p.cleanup();
}
console.log('HALLUMINA_REGIONAL_SITES='+JSON.stringify(result));process.exit(result.every(r=>r.observation&&r.xpTenthsGained>0)?0:1);
