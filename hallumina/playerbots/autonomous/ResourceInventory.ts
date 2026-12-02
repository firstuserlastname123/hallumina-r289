import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';
import type {ResourceGoal,Reservation} from './ResourceGoals.js';
import {foodMetadata} from './CombatSupplies.js';
export type ResourceCount={item:string;itemId:number;inventory:number;bank:number;equipment:number;reserved:number;ownedQuantity:number;remaining:number};
export function ownedResource(p:Player,goal:ResourceGoal,reservations:readonly Reservation[]):ResourceCount {
 const id=ObjType.getId(goal.item),inventory=id<0?0:p.invTotal(InvType.INV,id),bank=id<0?0:p.invTotal(InvType.getId('bank'),id),equipment=id<0?0:p.invTotal(InvType.WORN,id);
 const quantity={inventory,bank,equipment:goal.countEquipment?equipment:0};
 // Every combat food item remains a supply. Explicit reservations additionally
 // protect operator-selected quantities in each named native container.
 const reserved=Object.entries(quantity).reduce((sum,[container,n])=>sum+(foodMetadata().has(id)?n:Math.min(n,reservations.find(r=>r.item===goal.item&&r.inventory===container)?.quantity??0)),0);
 const ownedQuantity=quantity.inventory+quantity.bank+quantity.equipment-reserved;
 return {item:goal.item,itemId:id,inventory,bank,equipment,reserved,ownedQuantity,remaining:Math.max(0,goal.targetQuantity-ownedQuantity)};
}
