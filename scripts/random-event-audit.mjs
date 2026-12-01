// Reproducible inventory of the exact pinned source, including external callers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {root,manifest,verify} from './verify-upstreams.mjs';
verify();
const files=[];
const nativeDependencies=new Set(['content/scripts/player/scripts/death.rs2']);
function visit(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())visit(file);else if(/\.(rs2|if|npc|obj|loc|varp|varn|constant|enum|param|dbrow|dbtable|timer)$/.test(file)){const bytes=fs.readFileSync(file),source=bytes.toString();if(nativeDependencies.has(path.relative(root,file))||file.includes('/macro events/')||/macro_event|macro_random|macro_cube|npc_macro_event_target|macro_genilamp|macro_maze|macro_gas|macro_ent|to_be_fixed_by_bob|to_be_fixed_by_nurmof|axe_head|pickaxe_head/.test(source))files.push({path:path.relative(root,file),sha256:createHash('sha256').update(bytes).digest('hex'),entries:[...source.matchAll(/^\[([^\]\n]+)\]/gm)].map(m=>m[1])});}}}
visit(path.join(root,'content/scripts'));
files.sort((a,b)=>a.path.localeCompare(b.path));
assert.equal(files.filter(f=>f.path.includes('/macro events/')).length,39);
const result=JSON.stringify({contentPin:manifest.upstreams.content.commit,files},null,2)+'\n';
const output=path.join(root,'docs/evidence/random-event-source-audit.json');
if(process.argv.includes('--write'))fs.writeFileSync(output,result);else assert.equal(fs.readFileSync(output,'utf8'),result,'Source audit changed; review the entire delta');
console.log(`PASS: ${files.length} source files, all 39 macro-event files and external references inventoried`);
