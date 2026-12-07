import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const processStarted=performance.now();
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:LocType}=await at('cache/config/LocType'),{default:NpcType}=await at('cache/config/NpcType'),{default:CategoryType}=await at('cache/config/CategoryType');
const {default:HuntType}=await at('cache/config/HuntType');
const {canTravel,isMapBlocked,isZoneAllocated,findPathToLoc,reachedLoc}=await at('engine/GameMap'),{CollisionType}=await at('engine/routefinder/index'),{CoordGrid}=await at('engine/CoordGrid');
const {default:ScriptProvider}=await at('engine/script/ScriptProvider');
World.reload();World.gameMap.init();
const started=performance.now(),before=process.memoryUsage().heapUsed,key=p=>`${p.level}:${p.x}:${p.z}`,tile=(x,z,level=0)=>({x,z,level});
const files=fs.readdirSync('../content/maps').filter(f=>/^m\d+_\d+\.jm2$/.test(f)).sort();
const sources=createHash('sha256'),spawns=[],locations=[],floors=new Set();let mapCount=0;
const supported=p=>p.level===0&&p.x>=2944&&p.x<3328&&p.z>=3136&&p.z<3512||p.level===1&&p.x>=3096&&p.x<3104&&p.z>=3264&&p.z<3272||p.level===0&&p.x>=3096&&p.x<3120&&p.z>=9856&&p.z<9880;
const loaded=new Set([...World.npcs].map(n=>`${n.type}:${n.startLevel}:${n.startX}:${n.startZ}`));
for(const file of files){const bytes=fs.readFileSync('../content/maps/'+file),[mx,mz]=file.slice(1,-4).split('_').map(Number);sources.update(file).update(bytes);let section='',inspected=false;const lines=bytes.toString().split(/\r?\n/);
 for(let i=0;i<lines.length;i++){const line=lines[i];if(line.startsWith('====')){section=line;continue;}const m=line.match(/^(\d) (\d+) (\d+): (.+)$/);if(!m)continue;const p=tile(mx*64+Number(m[2]),mz*64+Number(m[3]),Number(m[1]));
  if(section==='==== NPC ===='){for(const raw of m[4].split(' ')){const id=Number(raw),type=NpcType.get(id);if(!type)continue;spawns.push({...p,npc:id,name:type.debugname,source:'maps/'+file,line:i+1,loaded:loaded.has(`${id}:${key(p)}`)});}}
  if(!supported(p))continue;inspected=true;
  if(section==='==== MAP ===='&&(p.level===0||/\b[uo]\d/.test(m[4])))floors.add(key(p));
  if(section==='==== LOC ===='){const [id,shape,angle=0]=m[4].split(' ').map(Number);locations.push({...p,type:id,shape,angle,source:'maps/'+file,line:i+1});}
 }
 if(inspected)mapCount++;
 for(let x=mx*64;x<(mx+1)*64;x++)for(let z=mz*64;z<(mz+1)*64;z++){const p=tile(x,z);if(supported(p))floors.add(key(p));}
}
// Use every loaded aggressive NPC, including hazards whose spawn is outside the
// supported area but whose native hunt/wander envelope overlaps its boundary.
const hazards=[...World.npcs].flatMap(n=>{const type=NpcType.get(n.type),hunt=HuntType.get(type.huntmode);return hunt?.type===1&&type.op?.some(op=>op?.toLowerCase()==='attack')?[{x:n.startX,z:n.startZ,level:n.startLevel,radius:type.wanderrange+type.huntrange,ignoreAbove:hunt.checkNotTooStrong===1?type.vislevel*2:10000}]:[];});
const hazardAt=p=>hazards.reduce((max,h)=>h.level===p.level&&Math.max(Math.abs(p.x-h.x),Math.abs(p.z-h.z))<=h.radius?Math.max(max,h.ignoreAbove):max,-1);
const step=(a,b)=>a.level===b.level&&canTravel(a.level,a.x,a.z,b.x-a.x,b.z-a.z,1,0,CollisionType.NORMAL);
const eligible=p=>supported(p)&&floors.has(key(p))&&isZoneAllocated(p.level,p.x,p.z)&&!isMapBlocked(p.x,p.z,p.level);
const cells=new Map();for(const k of floors){const [level,x,z]=k.split(':').map(Number),p=tile(x,z,level);if(!eligible(p))continue;const c=`${level}:${x>>3}:${z>>3}`,rows=cells.get(c)??[];rows.push(p);cells.set(c,rows);}
const nodes=[],membership=new Map();
for(const [,points]of [...cells].sort(([a],[b])=>a.localeCompare(b))){const remaining=new Set(points.map(key));for(const p of points){if(!remaining.delete(key(p)))continue;const queue=[p];let mask=0n,hazard=-1,multi=false;
 for(let i=0;i<queue.length;i++){const current=queue[i];mask|=1n<<BigInt((current.x&7)+8*(current.z&7));hazard=Math.max(hazard,hazardAt(current));multi||=World.gameMap.isMulti(CoordGrid.packCoord(current.level,current.x,current.z));membership.set(key(current),nodes.length);
  for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){const n=tile(current.x+dx,current.z+dz,current.level);if(remaining.has(key(n))&&hazardAt(n)===hazardAt(p)&&World.gameMap.isMulti(CoordGrid.packCoord(n.level,n.x,n.z))===World.gameMap.isMulti(CoordGrid.packCoord(p.level,p.x,p.z))&&step(current,n)&&step(n,current)){remaining.delete(key(n));queue.push(n);}}
 }
 nodes.push({id:nodes.length,x:p.x&~7,z:p.z&~7,level:p.level,mask:mask.toString(16),hazard,multi});}}
const edges=[],pairs=new Set(),gaps=[];
function edge(a,b,transition){const from=membership.get(key(a)),to=membership.get(key(b));if(from===undefined||to===undefined||from===to&&!transition)return;const pair=`${from}:${to}:${transition?key(transition.loc)+':'+transition.op:''}`;if(pairs.has(pair))return;pairs.add(pair);edges.push({id:edges.length,from,to,exit:a,entry:b,cost:transition?12:8,status:transition?'interaction':'confirmed',...(transition?{transition}:{})});}
for(const k of membership.keys()){const [level,x,z]=k.split(':').map(Number),p=tile(x,z,level);for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){const n=tile(x+dx,z+dz,level);if(membership.has(key(n))&&step(p,n))edge(p,n);}}
const nativeLoc=l=>[...World.gameMap.getZone(l.x,l.z,l.level).getAllLocsSafe()].find(n=>n.x===l.x&&n.z===l.z&&n.type===l.type&&n.shape===l.shape&&n.angle===l.angle&&n.isValid());
const options=[];
for(const l of locations){const type=LocType.get(l.type),name=type.debugname??'',category=CategoryType.get(type.category)?.debugname,loc=nativeLoc(l);if(!loc)continue;
 if(type.op?.some(op=>op&&!['Examine','hidden'].includes(op)))options.push({name,category});
 if(l.shape===0&&['door_closed','gate_main_closed','gate_outer_closed'].includes(category)&&type.op?.[0]==='Open'){
  const override=ScriptProvider.getByName(`[oploc1,${name}]`);if(override){gaps.push({name,reason:'UNVERIFIED_NATIVE_HANDLER_OVERRIDE',source:override.fileName});continue;}
  const [dx,dz]=[[-1,0],[0,1],[1,0],[0,-1]][l.angle],a=tile(l.x,l.z,l.level),b=tile(l.x+dx,l.z+dz,l.level);
  for(const [from,to]of [[a,b],[b,a]])if(membership.has(key(from))&&membership.has(key(to)))edge(from,to,{kind:'open',loc:{...l,name},op:1,option:'Open',source:category==='door_closed'?'scripts/doors/scripts/doors.rs2':'scripts/general_use/scripts/gates.rs2',destination:from});
 }
 if(/locked|brasskey|border_gate/i.test(name))gaps.push({name,reason:name==='brasskeydoor'?'MISSING_KEY':'LOCKED_OR_CONDITIONAL_TRANSITION',source:l.source+':'+l.line});
}
const coord=s=>{const [level,mx,mz,x,z]=s.split('_').map(Number);return tile(mx*64+x,mz*64+z,level);};
const stairsFile='../content/scripts/ladders+stairs/scripts/stairs.rs2',stairs=fs.readFileSync(stairsFile,'utf8');sources.update(stairs);
for(const name of ['stairs','stairstop']){const body=stairs.split(`[oploc1,${name}]`)[1]?.split('\n[oploc')[0]??'';
 for(const m of body.matchAll(/case (\d_\d+_\d+_\d+_\d+) : p_telejump\((\d_\d+_\d+_\d+_\d+)\);/g)){const source=coord(m[1]),dest=coord(m[2]),l=locations.find(l=>key(l)===key(source)&&LocType.get(l.type).debugname===name),loc=l&&nativeLoc(l);if(!loc||!membership.has(key(dest)))continue;
  for(let dx=-1;dx<=loc.width;dx++)for(let dz=-1;dz<=loc.length;dz++){const from=tile(l.x+dx,l.z+dz,l.level);if(!membership.has(key(from))||!reachedLoc(from.level,from.x,from.z,l.x,l.z,loc.width,loc.length,1,l.angle,l.shape,LocType.get(l.type).forceapproach))continue;edge(from,dest,{kind:'level',loc:{...l,name},op:1,option:LocType.get(l.type).op[0],source:'scripts/ladders+stairs/scripts/stairs.rs2',destination:dest});}
 }}
// Trapdoor destination depends on approach. Keep one explicit receipt per side;
// cellar exits are separate native ladder instances, never an invented reverse.
for(const l of locations){const type=LocType.get(l.type),name=type.debugname,loc=nativeLoc(l);if(!loc||!['trapdoor','trapdoor_open','ladder_from_cellar','ladder_from_cellar_directional'].includes(name))continue;
 const down=name.startsWith('trapdoor');for(let dx=-1;dx<=loc.width;dx++)for(let dz=-1;dz<=loc.length;dz++){const from=tile(l.x+dx,l.z+dz,l.level),dest=tile(from.x,from.z+(down?6400:-6400),from.level);if(!membership.has(key(from))||!membership.has(key(dest))||!reachedLoc(from.level,from.x,from.z,l.x,l.z,loc.width,loc.length,1,l.angle,l.shape,type.forceapproach))continue;
 edge(from,dest,{kind:'level',loc:{...l,name:down?'trapdoor_open':name,type:down?LocType.getId('trapdoor_open'):l.type},op:1,option:down?'Climb-down':type.op[0],source:down?'scripts/general_use/scripts/trapdoors.rs2':'scripts/ladders+stairs/scripts/ladders.rs2',destination:dest,...(name==='trapdoor'?{prepare:{type:l.type,op:1,option:'Open'}}:{})});}
}
const outgoing=new Map();for(const e of edges){const rows=outgoing.get(e.from)??[];rows.push(e);outgoing.set(e.from,rows);}
function connectedNodes(combat){const start=membership.get('0:3222:3222'),seen=new Set([start]),queue=[start];for(let i=0;i<queue.length;i++)for(const e of outgoing.get(queue[i])??[])if(!seen.has(e.to)&&nodes[e.to].hazard<combat){seen.add(e.to);queue.push(e.to);}return seen;}
const publicNodes=connectedNodes(3);
const banks=[];for(const l of locations){if(LocType.get(l.type).debugname!=='bankbooth')continue;const loc=nativeLoc(l);if(!loc)continue;const routes=[];for(let dx=-1;dx<=loc.width;dx++)for(let dz=-1;dz<=loc.length;dz++){const p=tile(l.x+dx,l.z+dz,l.level);if(membership.has(key(p))&&reachedLoc(p.level,p.x,p.z,l.x,l.z,loc.width,loc.length,1,l.angle,l.shape,LocType.get(l.type).forceapproach))routes.push(p);}routes.sort((a,b)=>hazardAt(a)-hazardAt(b)||a.x-b.x||a.z-b.z);const anchor=routes.find(p=>publicNodes.has(membership.get(key(p))))??routes[0];if(anchor)banks.push({id:'bank-'+key(l).replaceAll(':','-'),loc:{x:l.x,z:l.z,level:l.level,type:l.type},anchor,area:{minX:l.x,maxX:l.x,minZ:l.z,maxZ:l.z},source:l.source+':'+l.line});}
for(const file of ['scripts/general_use/scripts/gates.rs2','scripts/doors/scripts/doors.rs2','scripts/general_use/scripts/trapdoors.rs2','scripts/ladders+stairs/scripts/ladders.rs2'])sources.update(fs.readFileSync('../content/'+file));
const result={schemaVersion:1,content:'a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe',engine:'ddd01b3f32f0a04a18f05a468da962f57d0a1708',sourceHash:sources.digest('hex'),nodes,edges,spawns,banks,gaps,report:{mapsInspected:mapCount,worldMapsIndexed:files.length,regions:nodes.length,walkingEdges:edges.filter(e=>!e.transition).length,interactionEdges:edges.filter(e=>e.transition).length,levelEdges:edges.filter(e=>e.transition?.kind==='level').length,npcSpawns:spawns.length,loadedNpcSpawns:spawns.filter(s=>s.loaded).length,banks:banks.length,conditionalGaps:gaps.length,connectedRegions:connectedNodes(Infinity).size,safeLevel3ConnectedRegions:connectedNodes(3).size,doorsIdentified:options.filter(o=>o.category?.includes('door')).length,gatesIdentified:options.filter(o=>o.category?.includes('gate')).length,dungeonEdges:edges.filter(e=>e.transition?.kind==='level'&&(e.exit.z>=6400||e.entry.z>=6400)).length}};
fs.writeFileSync(process.argv[2],JSON.stringify(result)+'\n');const measurement={generationMs:performance.now()-processStarted,buildMs:performance.now()-started,observedHeapDelta:process.memoryUsage().heapUsed-before,...result.report};fs.writeFileSync(process.argv[2]+'.performance.json',JSON.stringify(measurement)+'\n');console.log(JSON.stringify(measurement));process.exit(0);
