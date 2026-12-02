import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {assertAncestry} from './paths.mjs';
export type GoalState='pending'|'active'|'blocked'|'complete'|'paused'|'cancelled';
export type ResourceGoal={id:string;item:string;targetQuantity:number;priority:number;countEquipment:boolean;state:GoalState};
export type Reservation={item:string;inventory:'inventory'|'bank'|'equipment';quantity:number};
export type GoalRecord={schemaVersion:1;revision:number;enabled:boolean;goals:ResourceGoal[];reservations:Reservation[]};
const names=/^[a-z0-9_]{1,80}$/;
const uuid=(id:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function keys(v:Record<string,unknown>,allowed:string[]){assert(Object.keys(v).every(k=>allowed.includes(k)),'unknown_resource_goal_field');}
export function validateGoalRecord(value:unknown):GoalRecord {
 assert(object(value),'invalid_resource_goals');keys(value,['schemaVersion','revision','enabled','goals','reservations']);
 assert(value.schemaVersion===1&&Number.isSafeInteger(value.revision)&&(value.revision as number)>=0&&typeof value.enabled==='boolean','invalid_resource_goal_header');
 assert(Array.isArray(value.goals)&&value.goals.length<=32&&Array.isArray(value.reservations)&&value.reservations.length<=64,'invalid_resource_goal_limits');
 const goals=value.goals.map(v=>{assert(object(v),'invalid_resource_goal');keys(v,['id','item','targetQuantity','priority','countEquipment','state']);assert(typeof v.id==='string'&&/^[a-z0-9_-]{1,40}$/.test(v.id)&&typeof v.item==='string'&&names.test(v.item),'invalid_resource_goal_identity');assert(Number.isSafeInteger(v.targetQuantity)&&(v.targetQuantity as number)>0&&(v.targetQuantity as number)<=1000000&&Number.isSafeInteger(v.priority)&&(v.priority as number)>=0&&(v.priority as number)<=1000,'invalid_resource_goal_quantity');assert(typeof v.countEquipment==='boolean'&&['pending','active','blocked','complete','paused','cancelled'].includes(v.state as string),'invalid_resource_goal_state');return {...v} as ResourceGoal;});
 assert(new Set(goals.map(g=>g.id)).size===goals.length,'duplicate_resource_goal');
 const reservations=value.reservations.map(v=>{assert(object(v),'invalid_resource_reservation');keys(v,['item','inventory','quantity']);assert(typeof v.item==='string'&&names.test(v.item)&&['inventory','bank','equipment'].includes(v.inventory as string)&&Number.isSafeInteger(v.quantity)&&(v.quantity as number)>=0&&(v.quantity as number)<=1000000,'invalid_resource_reservation');return {...v} as Reservation;});
 assert(new Set(reservations.map(r=>r.item+':'+r.inventory)).size===reservations.length,'duplicate_resource_reservation');
 return {schemaVersion:1,revision:value.revision as number,enabled:value.enabled,goals,reservations};
}
export class ResourceGoals {
 constructor(private directory=path.resolve(process.cwd(),'../playerbots/resource-goals')){}
 private file(id:string){assert(uuid(id),'invalid_resource_goal_uuid');const file=path.join(this.directory,id+'.json');assertAncestry(file);return file;}
 private privateDirectory(){assertAncestry(this.directory);const stat=fs.lstatSync(this.directory);assert(stat.isDirectory()&&(stat.mode&0o077)===0&&stat.uid===process.getuid?.(),'unsafe_resource_goal_directory');}
 read(id:string):GoalRecord|undefined {
  const file=this.file(id);if(!fs.existsSync(file))return undefined;this.privateDirectory();
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try{const stat=fs.fstatSync(fd);assert(stat.isFile()&&stat.nlink===1&&stat.size<=32768&&(stat.mode&0o077)===0&&stat.uid===process.getuid?.(),'unsafe_resource_goal_file');return validateGoalRecord(JSON.parse(fs.readFileSync(fd,'utf8')));}finally{fs.closeSync(fd);}
 }
 write(id:string,value:GoalRecord,expectedRevision:number|null){
  const file=this.file(id),record=validateGoalRecord(value),previous=this.read(id);
  assert.equal(previous?.revision??null,expectedRevision,'resource_goal_revision_conflict');assert.equal(record.revision,(previous?.revision??-1)+1,'resource_goal_revision_not_incremented');
  assertAncestry(this.directory);fs.mkdirSync(this.directory,{recursive:true,mode:0o700});this.privateDirectory();
  const temporary=path.join(this.directory,randomUUID()+'.tmp'),fd=fs.openSync(temporary,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
  try{fs.writeFileSync(fd,JSON.stringify(record)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  try{assert.equal(this.read(id)?.revision??null,expectedRevision,'resource_goal_revision_conflict');fs.renameSync(temporary,file);const dir=fs.openSync(this.directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  return record;
 }
}
