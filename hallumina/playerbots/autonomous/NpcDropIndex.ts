import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import type {DropArtifact,NpcDrop} from './NpcDropTypes.js';
export class NpcDropIndex {
 readonly byItem=new Map<string,readonly NpcDrop[]>();
 readonly bytes:number;
 readonly sourceDigest:string;
 readonly artifactSha256:string;
 constructor(){
  const bytes=fs.readFileSync(new URL('./npc-drop-index.json',import.meta.url));this.bytes=bytes.length;this.artifactSha256=createHash('sha256').update(bytes).digest('hex');
  const artifact=JSON.parse(bytes.toString('utf8')) as DropArtifact;
  assert(artifact.schemaVersion===1&&artifact.contentCommit==='a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe'&&artifact.engineCommit==='ddd01b3f32f0a04a18f05a468da962f57d0a1708','invalid_drop_index_pin');
  assert.equal(createHash('sha256').update(JSON.stringify(artifact.sourceHashes)).digest('hex'),artifact.sourceDigest,'invalid_drop_index_sources');
  assert(artifact.entries.length<100000,'oversized_drop_index');
  this.sourceDigest=artifact.sourceDigest;
  const grouped=new Map<string,NpcDrop[]>();
  for(const entry of artifact.entries){
   assert(Number.isSafeInteger(entry.npcId)&&Number.isSafeInteger(entry.itemId)&&entry.source.kind==='native_content','invalid_drop_entry');
   for(const n of [entry.probability,entry.expectedQuantityPerKill])assert(n===null||Number.isFinite(n)&&n>=0,'invalid_drop_rate');
   assert(entry.probability===null||entry.probability<=1.000000001,'invalid_drop_probability');
   Object.freeze(entry.conditions);Object.freeze(entry.source);Object.freeze(entry);const rows=grouped.get(entry.item)??[];rows.push(entry);grouped.set(entry.item,rows);
  }
  for(const [item,rows]of grouped)this.byItem.set(item,Object.freeze(rows));
 }
 sources(item:string){return this.byItem.get(item)??[];}
}
let index:NpcDropIndex|undefined;
export const npcDropIndex=()=>index??=new NpcDropIndex();
