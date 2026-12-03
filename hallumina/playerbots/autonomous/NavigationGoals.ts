import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {assertAncestry} from './paths.mjs';
import {populationEnabled} from './Population.js';
import type {WorldTile} from './WorldGraph.js';
export type NavigationGoal={schemaVersion:1;revision:number;destination:WorldTile;state:'active'|'paused'|'cancelled'};
export function validateNavigationGoal(v:unknown):NavigationGoal{
 assert(v&&typeof v==='object'&&!Array.isArray(v),'invalid_navigation_goal');const row=v as Record<string,unknown>;
 assert(Object.keys(row).every(k=>['schemaVersion','revision','destination','state'].includes(k))&&row.schemaVersion===1&&Number.isSafeInteger(row.revision)&&(row.revision as number)>=0&&['active','paused','cancelled'].includes(row.state as string),'invalid_navigation_goal_header');
 const d=row.destination as WorldTile;assert(d&&typeof d==='object'&&Object.keys(d).length===3&&Object.keys(d).every(k=>['x','z','level'].includes(k))&&[d.x,d.z,d.level].every(Number.isSafeInteger)&&d.x>=0&&d.x<16384&&d.z>=0&&d.z<16384&&d.level>=0&&d.level<=3,'invalid_navigation_destination');
 return {schemaVersion:1,revision:row.revision as number,destination:{...d},state:row.state as NavigationGoal['state']};
}
let configured:boolean|undefined;
export function navigationEnabled(){
 if(configured!==undefined)return configured;
 if(!populationEnabled())return configured=false;const file='data/config/playerbot-navigation.json';if(!fs.existsSync(file))return configured=false;assertAncestry(path.resolve(file));
 const stat=fs.lstatSync(file);assert(stat.isFile()&&stat.nlink===1&&stat.size<=256&&(stat.mode&0o077)===0&&stat.uid===process.getuid?.(),'unsafe_navigation_configuration');
 const value=JSON.parse(fs.readFileSync(file,'utf8'));assert(value&&Object.keys(value).length===1&&typeof value.enabled==='boolean','invalid_navigation_configuration');return configured=value.enabled;
}
/** Durable destination intent only. Character coordinates, items, XP and
 * intermediate routes are never saved here. Native saves remain authoritative. */
export class NavigationGoals {
 constructor(private directory=path.resolve(process.cwd(),'../playerbots/navigation-goals')){}
 private file(id:string){assert(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id),'invalid_navigation_identity');const file=path.join(this.directory,id+'.json');assertAncestry(file);return file;}
 private privateDirectory(){assertAncestry(this.directory);const stat=fs.lstatSync(this.directory);assert(stat.isDirectory()&&(stat.mode&0o077)===0&&stat.uid===process.getuid?.(),'unsafe_navigation_directory');}
 read(id:string):NavigationGoal|undefined{
  const file=this.file(id);if(!fs.existsSync(file))return;this.privateDirectory();const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try{const stat=fs.fstatSync(fd);assert(stat.isFile()&&stat.nlink===1&&stat.size<=1024&&(stat.mode&0o077)===0&&stat.uid===process.getuid?.(),'unsafe_navigation_goal');return validateNavigationGoal(JSON.parse(fs.readFileSync(fd,'utf8')));}finally{fs.closeSync(fd);}
 }
 write(id:string,value:NavigationGoal,expected:number|null){
  const file=this.file(id),record=validateNavigationGoal(value);assert.equal(this.read(id)?.revision??null,expected,'navigation_revision_conflict');assert.equal(record.revision,(expected??-1)+1,'navigation_revision_not_incremented');
  assertAncestry(this.directory);fs.mkdirSync(this.directory,{recursive:true,mode:0o700});this.privateDirectory();const temp=path.join(this.directory,randomUUID()+'.tmp'),fd=fs.openSync(temp,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
  try{fs.writeFileSync(fd,JSON.stringify(record)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  try{assert.equal(this.read(id)?.revision??null,expected,'navigation_revision_conflict');fs.renameSync(temp,file);const dir=fs.openSync(this.directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
  return record;
 }
}
