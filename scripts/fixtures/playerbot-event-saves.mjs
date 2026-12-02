// Read-only validation of every actual native save after acknowledged drain.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World');World.reload();
const {default:Packet}=await at('io/Packet'),{PlayerLoading}=await at('engine/entity/PlayerLoading');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const registry=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});
const rows=registry.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY id').all();registry.close();
const db=new DatabaseSync('db.sqlite',{readOnly:true});assert.equal(db.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n,0);db.close();
const characters=rows.map((row,i)=>{
 const bytes=fs.readFileSync(row.save_ref);assert(PlayerLoading.verify(new Packet(bytes)));
 const p=PlayerLoading.load(row.username,new Packet(bytes),null);assert(Buffer.from(p.save()).equals(bytes));
 const goal=JSON.parse(fs.readFileSync('../playerbots/activity-assignments/'+row.id+'.json'));
 return {character:i+1,position:{x:p.x,z:p.z,level:p.level},goal,boxes:p.invTotal(Inv.INV,Obj.getId('macro_cube')),xpTenths:Array.from(p.stats),inventories:Object.fromEntries([['inventory',Inv.INV],['worn',Inv.WORN],['bank',Inv.getId('bank')]].map(([name,id])=>[name,p.getInventory(id)?.items.flatMap(item=>item?[{item:Obj.get(item.id).debugname,count:item.count}]:[])??[]]))};
});
console.log('HALLUMINA_EVENT_SAVES='+JSON.stringify({result:'PASS',characters,allChecksumsValid:true,allByteExact:true,unreleasedOwners:0}));process.exit(0);
