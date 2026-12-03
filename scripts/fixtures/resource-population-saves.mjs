// Read-only batch inspection of marked disposable native saves. Anonymous output.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Var}=await at('cache/config/VarPlayerType');
const {default:Packet}=await at('io/Packet'),{PlayerLoading}=await at('engine/entity/PlayerLoading');
Inv.load('data/pack');Obj.load('data/pack');Var.load('data/pack');
const selected=JSON.parse(fs.readFileSync('../resource-test-identities.json'));
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});
const result=selected.map((id,i)=>{
 const row=db.prepare('SELECT username,save_ref FROM playerbot WHERE id=?').get(id);assert(row);
 const raw=fs.readFileSync(row.save_ref);assert(PlayerLoading.verify(new Packet(raw)),'Invalid native save checksum');
 const p=PlayerLoading.load(row.username,new Packet(raw),null);assert(Buffer.from(p.save()).equals(raw),'Lossy native save round trip');
 return {character:i+1,sha256:createHash('sha256').update(raw).digest('hex'),exactNativeRoundTrip:true,location:{x:p.x,z:p.z,level:p.level},xpTenths:[...p.stats],inventories:Object.fromEntries([['inventory',Inv.INV],['equipment',Inv.WORN],['bank',Inv.getId('bank')]].map(([name,type])=>[name,p.getInventory(type)?.items.flatMap(item=>item?[{item:Obj.get(item.id).debugname,count:item.count}]:[])??[]]))};
});db.close();
process.stdout.write(JSON.stringify(result)+'\n',()=>process.exit(0));
