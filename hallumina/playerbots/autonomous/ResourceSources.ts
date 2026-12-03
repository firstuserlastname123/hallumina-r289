import type Player from '#/engine/entity/Player.js';
import {chickenCircuit,cowCircuit,combatBankPath,combatTrainingPath} from './CombatTravel.js';
import {within,type Circuit} from './GatheringTravel.js';
import {distance,type Tile} from './Travel.js';
import {navigationSourceFor,type NavigationSourceCapability} from './NavigationSources.js';
import {navigationEnabled} from './NavigationGoals.js';
export type SourceKind='npc'|'gathering'|'shop'|'processing';
export type NpcSource={kind:'npc';id:string;npc:string;circuit:Circuit;maximumNpcLevel:number;minimumPlayerLevel:number;spawnKnown:boolean;nativeTargetAccessible:boolean;combatSupported:boolean;safeAreaValidated:boolean;bankRoute:boolean;transitionRequired:boolean;executable:boolean;navigation?:NavigationSourceCapability};
// Drop knowledge never expands this registry or grants movement permissions.
export const npcSources:readonly NpcSource[]=Object.freeze([
 {kind:'npc',id:chickenCircuit.id,npc:'chicken',circuit:chickenCircuit,maximumNpcLevel:2,minimumPlayerLevel:3,spawnKnown:true,nativeTargetAccessible:true,combatSupported:true,safeAreaValidated:true,bankRoute:true,transitionRequired:false,executable:true},
 {kind:'npc',id:cowCircuit.id,npc:'cow',circuit:cowCircuit,maximumNpcLevel:2,minimumPlayerLevel:3,spawnKnown:true,nativeTargetAccessible:true,combatSupported:true,safeAreaValidated:true,bankRoute:true,transitionRequired:false,executable:true}
]);
export const sourceFor=(npc:string,p?:Player,discover:()=>boolean=()=>false)=>p&&navigationEnabled()?navigationSourceFor(p,npc,discover):npcSources.find(s=>s.npc===npc);
export function sharedBankSwitch(p:Tile,from:Circuit,to:Circuit){return p.level===0&&within(from.bankArea,p)&&within(to.bankArea,p)&&from.permitted(p)&&to.permitted(p);}
function length(start:Tile,path:readonly Tile[]){let total=0,previous=start;for(const next of path){total+=distance(previous,next);previous=next;}return total;}
export function sourceTravelEstimate(p:Tile,current:Circuit,target:Circuit){
 if(current===target)return length(p,within(target.area,p)?[]:combatTrainingPath(p,target));
 const bank=combatBankPath(p,current),end=bank.at(-1)??p;return length(p,bank)+length(end,target.path);
}
