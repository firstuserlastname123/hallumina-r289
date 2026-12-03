import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {root,manifest,verify} from './verify-upstreams.mjs';
import {Analyzer,Parser,sections,expressionText} from './lib/npc-drop-analysis.mjs';
export const artifact=path.join(root,'hallumina/playerbots/autonomous/npc-drop-index.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en')).flatMap(d=>d.isDirectory()?files(path.join(dir,d.name)):[path.join(dir,d.name)]);}
function configs(inputs,extension,ids){const out=new Map();for(const file of inputs.filter(f=>f.endsWith(extension))){let entry;for(const raw of fs.readFileSync(file,'utf8').split('\n')){const line=raw.split('//')[0].trim();if(!line)continue;if(line.startsWith('[')&&line.endsWith(']')){const name=line.slice(1,-1);assert(!out.has(name),'duplicate_config:'+name);entry={name,id:ids.get(name),source:path.relative(root,file),params:{}};out.set(name,entry);}else if(entry){const at=line.indexOf('=');if(at<0)continue;const key=line.slice(0,at).trim(),value=line.slice(at+1).trim();if(key==='param'){const split=value.indexOf(',');entry.params[value.slice(0,split)]=value.slice(split+1);}else entry[key==='name'?'displayName':key]=value;}}}return out;}
function pack(file){return new Map(fs.readFileSync(file,'utf8').trim().split('\n').map(l=>{const at=l.indexOf('=');return [l.slice(at+1).trim(),Number(l.slice(0,at))];}));}
export function build(){
 verify({quiet:true});const sourceFiles=files(path.join(root,'content/scripts')),hashes={};
 for(const file of [...sourceFiles.filter(f=>/\.(rs2|npc|obj|param|constant|enum|dbrow|dbtable)$/.test(f)),path.join(root,'content/pack/npc.pack'),path.join(root,'content/pack/obj.pack')])hashes[path.relative(root,file)]=sha(fs.readFileSync(file));
 for(const relative of ['engine/src/engine/script/ScriptProvider.ts','engine/src/engine/script/handlers/NpcOps.ts','engine/src/engine/script/handlers/NumberOps.ts','engine/src/engine/script/handlers/ObjOps.ts','engine/src/engine/entity/HeroPoints.ts'])hashes[relative]=sha(fs.readFileSync(path.join(root,relative)));
 const npcs=configs(sourceFiles,'.npc',pack(path.join(root,'content/pack/npc.pack'))),items=configs(sourceFiles,'.obj',pack(path.join(root,'content/pack/obj.pack')));
 for(const item of items.values()){item.members=item.members==='yes'||item.members==='true';}
 // Config `name` is display text; preserve the section's debug name separately.
 // configs() below stores display text as displayName rather than overwriting it.
 const constants=new Map([['true',1],['false',0]]);
 for(const file of sourceFiles.filter(f=>f.endsWith('.constant')))for(const line of fs.readFileSync(file,'utf8').split('\n')){const m=/^\s*\^([a-zA-Z_0-9]+)\s*=\s*(-?\d+)\s*(?:\/\/.*)?$/.exec(line);if(m)constants.set(m[1],Number(m[2]));}
 const scripts=new Map();for(const file of sourceFiles.filter(f=>f.endsWith('.rs2')))for(const s of sections(fs.readFileSync(file,'utf8'),path.relative(root,file))){const key=s.trigger+','+s.name;assert(!scripts.has(key),'duplicate_script:'+key);scripts.set(key,s);}
 const defaults=configs(sourceFiles,'.param',new Map()),defaultDrop=defaults.get('death_drop')?.default??'null';
 const entries=[],mappings=[],unresolved=new Set(),parseFailures=[];
 const analyzer=new Analyzer(scripts,constants,items);
 // Static fallback uses parsed call arguments; it never infers rates from text.
 function possibilities(script,npc,seen=new Set(),depth=0){if(!script||seen.has(script.trigger+','+script.name)||depth>10||script.trigger==='proc'&&analyzer.usedResolvedHelpers.has(script.name))return [];seen.add(script.trigger+','+script.name);const out=[];
  for(let i=0;i<script.tokens.length;i++){
   const token=script.tokens[i];if(token==='obj_add'&&script.tokens[i+1]==='('){try{const parser=new Parser(script.tokens.slice(i));const e=parser.expr(),arg=e.args[1];let item=arg?.value;if(arg?.call==='npc_param'&&arg.args[0]?.value==='death_drop')item=npc.deathDrop;if(items.has(item))out.push({item,file:script.file,entryPoint:script.trigger+','+script.name,site:i,quantity:e.args[2]?.value&&/^\d+$/.test(e.args[2].value)?Number(e.args[2].value):null});}catch{/* reported parser limit */}}
   if(token==='return'&&script.tokens[i+1]==='('){const candidate=script.tokens[i+2];if(items.has(candidate))out.push({item:candidate,file:script.file,entryPoint:script.trigger+','+script.name,site:i,quantity:/^\d+$/.test(script.tokens[i+4])?Number(script.tokens[i+4]):null});}
   let callee;if(token==='~')callee=scripts.get('proc,'+script.tokens[i+1]);if(token==='gosub'&&script.tokens[i+1]==='(')callee=scripts.get('proc,'+script.tokens[i+2]);if(token==='@')callee=scripts.get('label,'+script.tokens[i+1]);if(callee&&callee.name!=='npc_death')out.push(...possibilities(callee,npc,seen,depth+1));
  }return out;
 }
 for(const [name,config]of npcs){
  const npc={...config,name,deathDrop:config.params.death_drop??defaultDrop,combatLevel:/^\d+$/.test(config.vislevel??'')?Number(config.vislevel):config.vislevel==='hide'?null:1,members:config.members==='yes'||config.members==='true'};
  const handler=scripts.get('ai_queue3,'+name)??scripts.get('ai_queue3,_'+config.category)??scripts.get('ai_queue3,_');
  mappings.push({npcId:npc.id,npc:name,config:npc.source,handler:handler?{file:handler.file,entryPoint:handler.trigger+','+handler.name}:null,attackable:config.op2?.toLowerCase()==='attack'});
  if(!handler){unresolved.add(name+': missing_death_handler');continue;}
  analyzer.emissions=[];analyzer.usedResolvedHelpers.clear();const localUnresolvedBefore=new Set(analyzer.unresolved);let failed=false;
  for(const members of [false,true]){try{analyzer.run(handler,[{env:{},p:1,conditions:[]}],{npc,members});}catch(e){unresolved.add(name+': '+e.message);failed=true;}}
  const extracted=new Map();
  for(const e of analyzer.emissions){const key=JSON.stringify([e.item,e.file,e.entryPoint,e.site,e.members,e.conditions]);let row=extracted.get(key);if(!row){row={...e,p:0,expected:0,min:Infinity,max:0};extracted.set(key,row);}row.p+=e.p;row.expected+=e.p*e.quantity;row.min=Math.min(row.min,e.quantity);row.max=Math.max(row.max,e.quantity);}
  const combined=new Map();
  for(const row of extracted.values()){
   const key=JSON.stringify([row.item,row.file,row.entryPoint,row.site,row.conditions,row.p,row.expected,row.min,row.max]);const previous=combined.get(key);if(previous&&previous.members!==row.members)previous.members=null;else combined.set(key,{...row});
  }
  const exactSites=new Set();
  for(const row of combined.values()){
   const item=items.get(row.item),conditions=[...(row.members===null?[]:['map_members='+row.members]),...row.conditions];const known=!failed&&!analyzer.unsafeSources.has(row.file+':'+row.entryPoint)&&row.conditions.length===0;
   const classification=known?(conditions.length?'CONDITIONAL':Math.abs(row.p-1)<1e-10?'GUARANTEED':'EXACT_PROBABILITY'):row.conditions.length?'CONDITIONAL':'POSSIBLE_UNKNOWN_PROBABILITY';
   entries.push({npcId:npc.id,npc:name,npcName:npc.displayName??name,combatLevel:npc.combatLevel,npcMembers:npc.members,itemId:item.id,item:row.item,itemName:item.displayName??row.item,itemMembers:item.members,quantity:{minimum:row.min,maximum:row.max},classification,probability:known?row.p:null,expectedQuantityPerKill:known?row.expected:null,conditions,questRestrictions:conditions.filter(c=>c.includes('%')),source:{file:row.file,entryPoint:row.entryPoint,site:row.site,kind:'native_content',scope:'emission'},confidence:known?'structured_exact':'possible'});
   exactSites.add([row.item,row.file,row.entryPoint,row.site].join(':'));
  }
  const possible=possibilities(handler,npc),added=new Set();
  for(const p of possible){const key=[p.item,p.file,p.entryPoint,p.site].join(':');if(exactSites.has(key)||added.has(key))continue;added.add(key);const item=items.get(p.item);entries.push({npcId:npc.id,npc:name,npcName:npc.displayName??name,combatLevel:npc.combatLevel,npcMembers:npc.members,itemId:item.id,item:p.item,itemName:item.displayName??p.item,itemMembers:item.members,quantity:p.quantity?{minimum:p.quantity,maximum:p.quantity}:null,classification:'POSSIBLE_UNKNOWN_PROBABILITY',probability:null,expectedQuantityPerKill:null,conditions:['unresolved_control_flow_or_call'],questRestrictions:['not_evaluated'],source:{file:p.file,entryPoint:p.entryPoint,site:p.site,kind:'native_content',scope:'possible_emission'},confidence:'possible'});}
  if(handler.error)parseFailures.push({npc:name,file:handler.file,error:handler.error});
  for(const issue of analyzer.unresolved)if(!localUnresolvedBefore.has(issue))unresolved.add(issue);
 }
 const statistics={npcDefinitions:npcs.size,npcFiles:sourceFiles.filter(f=>f.endsWith('.npc')).length,scriptFiles:sourceFiles.filter(f=>f.endsWith('.rs2')).length,deathEntryPoints:[...scripts.values()].filter(s=>s.trigger==='ai_queue3').length,npcsWithIndexedDrops:new Set(entries.map(e=>e.npcId)).size,entries:entries.length,classifications:Object.fromEntries(['GUARANTEED','EXACT_PROBABILITY','CONDITIONAL','POSSIBLE_UNKNOWN_PROBABILITY','UNRESOLVED'].map(c=>[c,entries.filter(e=>e.classification===c).length])),unresolvedDefinitions:unresolved.size,parseFailures:parseFailures.length,missingMappings:mappings.filter(m=>!m.handler).length};
 return {schemaVersion:1,contentCommit:manifest.upstreams.content.commit,engineCommit:manifest.upstreams.engine.commit,sourceDigest:sha(JSON.stringify(hashes)),sourceHashes:hashes,semantics:'Per-emission rates conditional on eligible native kill ownership. Sum expected quantities for applicable exact emissions; do not sum probabilities across independent rolls. Unknown calls remain possible sources.',statistics,entries,mappings,unresolved:[...unresolved].sort(),parseFailures};
}
export function coverage(index){return '# NPC drop index coverage\n\nGenerated by `node scripts/build-npc-drop-index.mjs` from Content `'+index.contentCommit+'`.\nSource digest: `'+index.sourceDigest+'`.\n\n'+Object.entries(index.statistics).map(([k,v])=>'- '+k+': '+JSON.stringify(v)).join('\n')+'\n\nRates describe individual emission sites, including independent herb rolls. They are not summed probabilities of any drop. Applicable expected quantities may be summed. Conditional world-member rates retain that predicate. Quest, worn-item, inventory and location predicates are not assigned guessed probabilities.\n\nAll 1,596 configured definitions are mapped through native type/category/global precedence. A mapped fallback does not establish attackability or a route. Partial extraction is not exhaustive. Unresolved literals retain unknown rates; dynamic enum/db rows, arbitrary loops and stateful shared calls require further analysis. Runtime planning only executes registered chicken/cow circuits.\n\n## Unresolved source analyses\n\n'+index.unresolved.map(s=>'- `'+s.replaceAll('`','')+'`').join('\n')+'\n\nParser failures are retained in the generated artifact, as are every NPC-to-handler mapping and source hash. Static fallback discovers possible items only; it does not establish quest eligibility, actual reachability or rates.\n';}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const index=build(),bytes='{\n'+Object.entries(index).map(([key,value])=>JSON.stringify(key)+':'+(['entries','mappings','parseFailures'].includes(key)?'[\n'+value.map(v=>JSON.stringify(v)).join(',\n')+'\n]':JSON.stringify(value,null,2))).join(',\n')+'\n}\n',report=coverage(index);if(process.argv.includes('--check')){assert.equal(fs.readFileSync(artifact,'utf8'),bytes,'stale_drop_index');assert.equal(fs.readFileSync(path.join(root,'docs/npc-drop-index-coverage.md'),'utf8'),report,'stale_coverage');}else{fs.writeFileSync(artifact,bytes);fs.writeFileSync(path.join(root,'docs/npc-drop-index-coverage.md'),report);}console.log(JSON.stringify(index.statistics));
}
