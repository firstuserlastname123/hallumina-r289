import assert from 'node:assert/strict';
import fs from 'node:fs';
const [item,npc,...extra]=process.argv.slice(2);assert(!extra.length&&(!item||/^[a-z0-9_]{1,80}$/.test(item))&&(!npc||/^[a-z0-9_+]{1,80}$/.test(npc)),'Usage: npc-drop-index.mjs [ITEM [NPC]]');
const x=JSON.parse(fs.readFileSync(new URL('../hallumina/playerbots/autonomous/npc-drop-index.json',import.meta.url)));
console.log(JSON.stringify(item?{contentCommit:x.contentCommit,sourceDigest:x.sourceDigest,semantics:x.semantics,entries:x.entries.filter(e=>e.item===item&&(!npc||e.npc===npc))}:{contentCommit:x.contentCommit,sourceDigest:x.sourceDigest,statistics:x.statistics},null,2));
