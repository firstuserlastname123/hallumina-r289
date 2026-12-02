// Read-only native serialization inspection, with anonymous output only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World');World.reload();
const {default:Packet}=await at('io/Packet'),{PlayerLoading}=await at('engine/entity/PlayerLoading');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});const row=process.env.HALLUMINA_EVENT_ID?db.prepare('SELECT id,username,save_ref FROM playerbot WHERE id=?').get(process.env.HALLUMINA_EVENT_ID):db.prepare("SELECT id,username,save_ref FROM playerbot WHERE archetype='skiller' ORDER BY id LIMIT 1").get();db.close();assert(row);
const raw=fs.readFileSync(row.save_ref);assert(PlayerLoading.verify(new Packet(raw)));const p=PlayerLoading.load(row.username,new Packet(raw),null);assert(Buffer.from(p.save()).equals(raw));
const boxes=p.invTotal(Inv.INV,Obj.getId('macro_cube'));if(process.env.HALLUMINA_EXPECT_BOXES)assert.equal(boxes,Number(process.env.HALLUMINA_EXPECT_BOXES));
const inventories=Object.fromEntries([['inventory',Inv.INV],['worn',Inv.WORN],['bank',Inv.getId('bank')]].map(([name,id])=>[name,p.getInventory(id)?.items.flatMap(i=>i?[{item:Obj.get(i.id).debugname,count:i.count}]:[])??[]]));
console.log('HALLUMINA_EVENT_SAVE='+JSON.stringify({result:'PASS',exactNativeRoundTrip:true,boxes,position:{x:p.x,z:p.z,level:p.level},xpTenths:Array.from(p.stats),inventories,assignment:JSON.parse(fs.readFileSync('../playerbots/activity-assignments/'+row.id+'.json'))}));process.exit(0);
