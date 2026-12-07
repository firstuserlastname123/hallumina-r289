import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import NpcType from '#/cache/config/NpcType.js';
import type Player from '#/engine/entity/Player.js';
import type Npc from '#/engine/entity/Npc.js';
export const fishingMethods={
 'small-net':{tool:'net',level:1,op:1,option:'Net',family:'saltfish',bait:undefined,products:['raw_shrimp','raw_anchovies']},
 'sea-bait':{tool:'fishing_rod',level:5,op:3,option:'Bait',family:'saltfish',bait:'fishing_bait',products:['raw_sardine','raw_herring']},
 'fly':{tool:'fly_fishing_rod',level:20,op:1,option:'Lure',family:'freshfish',bait:'feather',products:['raw_trout','raw_salmon']},
 'river-bait':{tool:'fishing_rod',level:25,op:3,option:'Bait',family:'freshfish',bait:'fishing_bait',products:['raw_pike']}
} as const;
export type FishingMethodId=keyof typeof fishingMethods;
export const fishingEquipment=(id:FishingMethodId='small-net')=>[ObjType.getId(fishingMethods[id].tool)];
export const fishingCatch=()=>[...new Set(Object.values(fishingMethods).flatMap(m=>m.products))].map(n=>ObjType.getId(n));
export function fishingSupplies(p:Player,id:FishingMethodId='small-net'){
 const m=fishingMethods[id],tool=ObjType.getId(m.tool),bait=m.bait?ObjType.getId(m.bait):undefined,bank=InvType.getId('bank');
 const carried=p.levels[10]>=m.level&&p.invTotal(InvType.INV,tool)>0&&(bait===undefined||p.invTotal(InvType.INV,bait)>0);
 const banked=p.levels[10]>=m.level&&p.invTotal(InvType.INV,tool)+p.invTotal(bank,tool)>0&&(bait===undefined||p.invTotal(InvType.INV,bait)+p.invTotal(bank,bait)>0);
 return {carried,banked,bait,carriedBait:bait===undefined?null:p.invTotal(InvType.INV,bait),bankedBait:bait===undefined?null:p.invTotal(bank,bait)};
}
export function compatibleFishingSpot(n:Npc,id:FishingMethodId){const m=fishingMethods[id],t=NpcType.get(n.type);return n.isActive&&t.debugname?.endsWith('_'+m.family)===true&&!t.debugname.startsWith('macro_')&&t.op?.[m.op-1]===m.option;}
