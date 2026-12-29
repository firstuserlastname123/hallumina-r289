import {validateAcquisition,type AcquisitionWork} from './AcquisitionPolicy.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {assertAncestry} from './paths.mjs';
import {seededRandom} from './Regions.js';
import {populationEnabled} from './Population.js';
import type {FoodSupplyWork} from './FoodSupply.js';
import {trainingSite,type TrainingActivity} from './TrainingSites.js';
export const planDefaults={enabled:false,seed:'r289',minimumMinutes:10,shortMinutes:[10,25],normalMinutes:[25,60],longMinutes:[60,120],reviewTicks:100,failureCooldownMs:600000,maxDependencyAttempts:2,nativeFoodSupply:false,nativeAcquisition:false};
export type PlanConfig=typeof planDefaults;
export function validatePlanning(v:unknown):PlanConfig{
 assert(v&&typeof v==='object'&&!Array.isArray(v),'invalid_planning_config');
 const input=v as Record<string,unknown>;assert(Object.keys(input).every(k=>Object.hasOwn(planDefaults,k)),'unknown_planning_config');
 const c={...planDefaults,...input} as PlanConfig;
 assert(typeof c.enabled==='boolean'&&typeof c.nativeFoodSupply==='boolean'&&typeof c.nativeAcquisition==='boolean'&&typeof c.seed==='string'&&c.seed.length>0&&c.seed.length<=80,'invalid_planning_config');
 assert(Number.isFinite(c.minimumMinutes)&&c.minimumMinutes>=1&&c.minimumMinutes<=120,'invalid_commitment');
 for(const key of ['shortMinutes','normalMinutes','longMinutes'] as const)assert(Array.isArray(c[key])&&c[key].length===2&&c[key].every(n=>Number.isFinite(n)&&n>=1&&n<=240)&&c[key][0]<=c[key][1]&&c[key][0]>=c.minimumMinutes,'invalid_session_window');
 assert(Number.isSafeInteger(c.reviewTicks)&&c.reviewTicks>=100&&c.reviewTicks<=1000&&Number.isSafeInteger(c.failureCooldownMs)&&c.failureCooldownMs>=60000&&c.failureCooldownMs<=3600000&&Number.isSafeInteger(c.maxDependencyAttempts)&&c.maxDependencyAttempts>=1&&c.maxDependencyAttempts<=3,'invalid_planning_bounds');
 return c;
}
export function planningConfiguration(){
 const file=path.resolve('data/config/playerbot-planning.json');if(!populationEnabled()||!fs.existsSync(file))return validatePlanning({});
 assertAncestry(file);const s=fs.lstatSync(file);assert(s.isFile()&&s.nlink===1&&s.size<4096&&(s.mode&0o077)===0&&s.uid===process.getuid?.(),'unsafe_planning_configuration');
 return validatePlanning(JSON.parse(fs.readFileSync(file,'utf8')));
}
export type Dependency={work?:FoodSupplyWork;id:string;requires:string[];action:'native_tool_withdrawal'|'native_food_withdrawal'|'native_food_supply';state:'pending'|'complete'|'blocked';attempts:number;completion:string;failure?:string;fallback:'another_verified_plan'};
export type CharacterFacts={obtainable?:Partial<Record<TrainingActivity,boolean>>;foodSupplyAvailable?:boolean;combatSkill?:'attack'|'strength'|'defence'|'melee';siteSupplies?:Record<string,{carried:boolean;banked:boolean}>;siteQuality?:Record<string,number>;levels:Record<TrainingActivity,number>;xp:Record<TrainingActivity,number>;members:boolean;quests:Record<string,number>;supplies:Record<TrainingActivity,{carried:boolean;banked:boolean}>;resources:Record<TrainingActivity,number>};
export type SiteObservation={siteId:string;travelCost:number;bankCost:number;resources:number;congestion:number;threat:number};
export type PlanIntent={acquisition?:AcquisitionWork;foodHold?:{operator?:true;event?:true};decision?:{score:number;level:number;quality:number;travelCost:number;bankCost:number;resources:number;congestion:number;threat:number};training?:{risk:'cautious'|'balanced'|'adventurous';resource:'xp'|'stockpile';quiet:number;banking:number};schemaVersion:1;revision:number;archetype:string;preferences:Record<TrainingActivity,number>;goal?:{skill?:'attack'|'strength'|'defence'|'melee';activity:TrainingActivity;kind:'skill'|'resources';target:number;baseline:number};site?:string;pendingSiteChange?:string;stage:'select'|'dependencies'|'travel'|'train'|'blocked';session:{durationMs:number;elapsedMs:number;minimumMs:number};dependencies:Dependency[];failedSites:Record<string,{until:number;attempts:number;reason:string}>;cooldownUntil:number;previousSites:string[];lastMilestone:string;reason:string;history:{at:number;reason:string;site?:string}[];completedPlans:number;failedPlans:number};
const activities=['woodcutting','fishing','mining','combat'] as const;
export function createIntent(identity:string,ordered:readonly string[],config:PlanConfig):PlanIntent{
 const random=seededRandom(config.seed+':'+identity),names=['dedicated-skiller','melee-adventurer','resource-collector','explorer','balanced-adventurer'];
 const archetype=names[Math.floor(random()*names.length)],preferences=Object.fromEntries(activities.map(a=>[a,15+random()*25])) as Record<TrainingActivity,number>;
 ordered.forEach((a,i)=>{if(activities.includes(a as TrainingActivity))preferences[a as TrainingActivity]+=Math.max(0,28-i*8);});
 if(archetype==='dedicated-skiller')for(const a of activities)preferences[a]+=a==='combat'?0:25;
 if(archetype==='melee-adventurer')preferences.combat+=45;
 if(archetype==='resource-collector')for(const a of activities)preferences[a]+=a==='combat'?0:20;
 return {schemaVersion:1,revision:0,archetype,preferences,training:{risk:(['cautious','balanced','adventurous'] as const)[Math.floor(random()*3)],resource:random()<.5?'xp':'stockpile',quiet:Math.round(random()*10),banking:Math.round(random()*10)},stage:'select',session:{durationMs:0,elapsedMs:0,minimumMs:config.minimumMinutes*60000},dependencies:[],failedSites:{},cooldownUntil:0,previousSites:[],lastMilestone:'created',reason:'INITIAL_PLAN',history:[],completedPlans:0,failedPlans:0};
}
export function siteEligibility(siteId:string,f:CharacterFacts):string|null{
 const s=trainingSite(siteId);if(!s?.enabled||s.navigation==='unsupported')return 'UNSUPPORTED_SITE';
 if(s.members&&!f.members)return 'MEMBERSHIP_REQUIRED';
 if(Object.entries(s.quests).some(([q,required])=>(f.quests[q]??0)<required))return 'QUEST_REQUIRED';
 if(f.levels[s.activity]<s.minimumLevel)return 'SKILL_REQUIRED';
 const supplies=siteSupplies(siteId,f);if(!supplies.carried&&!supplies.banked&&!f.obtainable?.[s.activity]&&!(s.activity==='combat'&&s.navigation==='circuit'&&f.foodSupplyAvailable))return s.activity==='combat'?'NO_VERIFIED_PREPARED_FOOD_OR_MELEE':'MISSING_TOOL';
 return null;
}
export function dependencyOrder(dependencies:readonly Dependency[]):Dependency[]{
 assert(dependencies.length<=16,'dependency_limit');const byId=new Map(dependencies.map(d=>[d.id,d]));assert.equal(byId.size,dependencies.length,'duplicate_dependency');
 const visiting=new Set<string>(),done=new Set<string>(),result:Dependency[]=[];
 function visit(id:string){assert(!visiting.has(id),'circular_dependency');if(done.has(id))return;const d=byId.get(id);assert(d,'missing_dependency');visiting.add(id);for(const parent of d.requires)visit(parent);visiting.delete(id);done.add(id);result.push(d);}
 for(const d of dependencies)visit(d.id);return result;
}
export function scoreSite(o:SiteObservation,state:PlanIntent,f:CharacterFacts,identity:string,config:PlanConfig){
 const s=trainingSite(o.siteId)!;const random=seededRandom(config.seed+':'+identity+':'+s.id)();
 const familiarity=state.previousSites.includes(s.id)?12:0;
 const resourceQuality=Math.max(-20,Math.min(20,f.siteQuality?.[s.id]??Math.min(75,f.levels[s.activity],s.minimumLevel)*0.22));
 return state.preferences[s.activity]+random*30+familiarity+resourceQuality+Math.min(8,o.resources)*2-o.travelCost*(state.archetype==='explorer'?0.015:0.035)-o.bankCost*(.01+(state.training?.banking??5)*.002)-o.congestion/Math.max(1,s.density)*(25+(state.training?.quiet??5)*4)-o.threat*20+(siteSupplies(s.id,f).carried?8:0);
}
export const siteSupplies=(siteId:string,f:CharacterFacts)=>f.siteSupplies?.[siteId]??f.supplies[trainingSite(siteId)!.activity];
export function dependencyEligible(siteId:string,state:PlanIntent,f:CharacterFacts){
 const activity=trainingSite(siteId)?.activity;if(!activity)return false;
 const carried=siteSupplies(siteId,f).carried;
 if(activity==='combat'&&!carried&&state.dependencies.some(d=>d.action==='native_food_supply'&&d.state==='blocked'))return false;
 return state.goal?.activity!==activity||carried||!state.dependencies.some(d=>d.state==='blocked'&&d.action!=='native_food_supply');
}
export function selectSite(observations:readonly SiteObservation[],state:PlanIntent,f:CharacterFacts,identity:string,config:PlanConfig,now:number,preferActivity?:TrainingActivity){
 const candidates=observations.filter(o=>!siteEligibility(o.siteId,f)&&dependencyEligible(o.siteId,state,f)&&o.resources>0&&Number.isFinite(o.travelCost)&&Number.isFinite(o.bankCost)&&(state.failedSites[o.siteId]?.until??0)<=now);
 // Recover the existing goal at another site before abandoning its activity.
 const same=preferActivity?candidates.filter(o=>trainingSite(o.siteId)!.activity===preferActivity):[];
 return (same.length?same:candidates).sort((a,b)=>scoreSite(b,state,f,identity,config)-scoreSite(a,state,f,identity,config)||a.siteId.localeCompare(b.siteId))[0];
}
export function beginPlan(state:PlanIntent,siteId:string,f:CharacterFacts,identity:string,config:PlanConfig,preserveGoal=false){
 const site=trainingSite(siteId)!;assert.equal(siteEligibility(siteId,f),null,'ineligible_plan');assert(dependencyEligible(siteId,state,f),'blocked_dependency');
 const priorDependencies=state.goal?.activity===site.activity?state.dependencies:[];
 const random=seededRandom(config.seed+':'+identity+':'+state.revision),roll=random(),range=roll<0.2?config.shortMinutes:roll<0.8?config.normalMinutes:config.longMinutes;
 if(!preserveGoal||state.goal?.activity!==site.activity){
  const resources=state.archetype==='resource-collector'&&site.activity!=='combat';
  state.goal={...(site.activity==='combat'?{skill:f.combatSkill??'melee'}:{}),activity:site.activity,kind:resources?'resources':'skill',target:resources?f.resources[site.activity]+28+Math.floor(random()*85):Math.min(99,f.levels[site.activity]+1+Math.floor(random()*4)),baseline:resources?f.resources[site.activity]:f.xp[site.activity]};
  state.session={durationMs:Math.round((range[0]+random()*(range[1]-range[0]))*60000),elapsedMs:0,minimumMs:config.minimumMinutes*60000};
 }
 if(state.site&&state.site!==siteId)state.pendingSiteChange=siteId;
 state.revision++;state.site=siteId;state.stage='travel';state.reason=preserveGoal?'ALTERNATE_SITE_SAME_GOAL':'SELECTED_SESSION';
 state.dependencies=state.dependencies.filter(d=>d.action==='native_food_supply');
 if(!siteSupplies(siteId,f).carried){
  const food=site.activity==='combat';state.dependencies.push({id:food?'prepared-food':site.activity==='fishing'?'fishing-kit':'tool',requires:[],action:food?'native_food_withdrawal':'native_tool_withdrawal',state:'pending',attempts:priorDependencies.find(d=>d.action===(food?'native_food_withdrawal':'native_tool_withdrawal'))?.attempts??0,completion:food?'native carried supported food >= configured minimum':site.activity==='fishing'?'native usable fishing tool and required bait carried':'native usable tool in inventory or worn slot',fallback:'another_verified_plan'});state.stage='dependencies';
 }
 dependencyOrder(state.dependencies);
 state.previousSites=[...state.previousSites.filter(id=>id!==siteId),siteId].slice(-8);
 state.lastMilestone='plan_selected';
}
export function goalComplete(state:PlanIntent,f:CharacterFacts){const g=state.goal;return !!g&&(g.kind==='resources'?f.resources[g.activity]>=g.target:f.levels[g.activity]>=g.target);}
export function sessionReviewDue(state:PlanIntent,f:CharacterFacts){return state.session.elapsedMs>=state.session.minimumMs&&(goalComplete(state,f)||state.session.elapsedMs>=state.session.durationMs);}
export function continueSession(state:PlanIntent){state.session.durationMs=Math.min(14400000,Math.max(state.session.durationMs,state.session.elapsedMs)+300000);state.reason='CONTINUE_PRODUCTIVE_SESSION';}
export function failSite(state:PlanIntent,reason:string,now:number,config:PlanConfig){
 if(state.site){const old=state.failedSites[state.site];state.failedSites[state.site]={until:now+config.failureCooldownMs,attempts:(old?.attempts??0)+1,reason};}
 state.failedSites=Object.fromEntries(Object.entries(state.failedSites).slice(-32));state.failedPlans++;state.reason=reason;
 state.history.push({at:now,reason,site:state.site});state.history=state.history.slice(-12);state.stage='blocked';
    // Resource absence and travel failure are not attempts to withdraw supplies.
    // Keep the bounded dependency policy for actual bank/supply failures.
 if(['BANK_UNREACHABLE','BANK_REJECTED','BANK_FULL_OR_REJECTED','MISSING_TOOL','NO_FOOD','NO_SUPPLIES'].includes(reason))for(const d of state.dependencies)if(d.state==='pending'){d.attempts++;if(d.attempts>=config.maxDependencyAttempts){d.state='blocked';d.failure=reason;}}
}
export function validateIntent(v:unknown):PlanIntent{
 assert(v&&typeof v==='object'&&!Array.isArray(v),'invalid_plan');const s=v as PlanIntent;
 assert(Object.keys(s).every(k=>['acquisition','foodHold','decision','training','schemaVersion','revision','archetype','preferences','goal','site','pendingSiteChange','stage','session','dependencies','failedSites','cooldownUntil','previousSites','lastMilestone','reason','history','completedPlans','failedPlans'].includes(k)),'unknown_plan_field');
 if(s.acquisition!==undefined){
    validateAcquisition(s.acquisition);
    const w=s.acquisition,activity=s.goal?.activity;
    assert(activity&&trainingSite(s.site)?.activity===activity&&
        (w.need==='melee_upgrade'?activity==='combat'&&w.item!=='bronze_pickaxe':
            w.need==='better_tool'?activity==='woodcutting'&&w.item==='iron_axe':
            activity==='woodcutting'&&w.item==='bronze_axe'||activity==='mining'&&w.item==='bronze_pickaxe'),'invalid_acquisition_dependency');
 }
 assert(!s.decision||Object.keys(s.decision).length===8&&Object.keys(s.decision).every(k=>['score','level','quality','travelCost','bankCost','resources','congestion','threat'].includes(k))&&Object.values(s.decision).every(Number.isFinite),'invalid_site_decision');
 assert(!s.training||Object.keys(s.training).length===4&&['cautious','balanced','adventurous'].includes(s.training.risk)&&['xp','stockpile'].includes(s.training.resource)&&[s.training.quiet,s.training.banking].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10),'invalid_training_preferences');
 assert(s.foodHold===undefined||s.foodHold&&typeof s.foodHold==='object'&&!Array.isArray(s.foodHold)&&
  Object.entries(s.foodHold).every(([key,value])=>['operator','event'].includes(key)&&value===true),'invalid_food_intervention');
 const integer=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>=0;
 assert(s.schemaVersion===1&&integer(s.revision)&&['dedicated-skiller','melee-adventurer','resource-collector','explorer','balanced-adventurer'].includes(s.archetype)&&['select','dependencies','travel','train','blocked'].includes(s.stage),'invalid_plan_header');
 assert(s.preferences&&Object.keys(s.preferences).length===4&&activities.every(a=>Number.isFinite(s.preferences[a])&&s.preferences[a]>=0&&s.preferences[a]<=200),'invalid_preferences');
 assert(!s.site||trainingSite(s.site),'unknown_training_site');assert(!s.pendingSiteChange||trainingSite(s.pendingSiteChange),'unknown_pending_site');assert(!s.goal||activities.includes(s.goal.activity)&&['skill','resources'].includes(s.goal.kind)&&integer(s.goal.target)&&integer(s.goal.baseline)&&(s.goal.kind!=='skill'||s.goal.target<=99),'invalid_long_term_goal');
 assert(!s.goal?.skill||s.goal.activity==='combat'&&['attack','strength','defence','melee'].includes(s.goal.skill),'invalid_combat_goal_style');
 assert(s.session&&Object.keys(s.session).every(k=>['durationMs','elapsedMs','minimumMs'].includes(k))&&Object.values(s.session).length===3&&Object.values(s.session).every(integer)&&s.session.durationMs<=14400000&&s.session.minimumMs<=7200000,'invalid_session');
 assert(integer(s.cooldownUntil)&&integer(s.completedPlans)&&integer(s.failedPlans),'invalid_plan_counter');
 const short=(x:unknown)=>typeof x==='string'&&x.length<=120;
 assert(short(s.lastMilestone)&&short(s.reason)&&Array.isArray(s.previousSites)&&s.previousSites.length<=8&&s.previousSites.every(id=>!!trainingSite(id)),'invalid_plan_history');
 assert(Array.isArray(s.history)&&s.history.length<=12&&s.history.every(h=>integer(h.at)&&short(h.reason)&&(!h.site||trainingSite(h.site))),'invalid_recovery_history');
 assert(s.failedSites&&typeof s.failedSites==='object'&&!Array.isArray(s.failedSites)&&Object.entries(s.failedSites).length<=32&&Object.entries(s.failedSites).every(([id,f])=>trainingSite(id)&&integer(f.until)&&integer(f.attempts)&&short(f.reason)),'invalid_failed_sites');
 assert(Array.isArray(s.dependencies)&&s.dependencies.every(d=>short(d.id)&&Array.isArray(d.requires)&&d.requires.length<=16&&d.requires.every(short)&&['native_tool_withdrawal','native_food_withdrawal','native_food_supply'].includes(d.action)&&['pending','complete','blocked'].includes(d.state)&&integer(d.attempts)&&d.attempts<=3&&short(d.completion)&&(!d.failure||short(d.failure))&&d.fallback==='another_verified_plan'),'invalid_dependencies');for(const d of s.dependencies)if(d.work!==undefined){
  const w=d.work;
  assert(d.action==='native_food_supply'&&w&&typeof w==='object'&&!Array.isArray(w)&&Object.keys(w).length===4&&
   Object.keys(w).every(k=>['activeTicks','trips','fishingFailures','stage'].includes(k))&&
   integer(w.activeTicks)&&w.activeTicks<=1000&&integer(w.trips)&&w.trips<=3&&
   integer(w.fishingFailures)&&w.fishingFailures<=3&&
   ['source','withdraw-raw','fish','cook','deposit','resupply'].includes(w.stage),'invalid_food_supply_work');
 }
 dependencyOrder(s.dependencies);return s;
}
export class AutonomousPlans{
 constructor(private directory=path.resolve(process.cwd(),'../playerbots/autonomous-plans')){}
 read(id:string):PlanIntent|undefined{const file=this.file(id);assertAncestry(file);if(!fs.existsSync(file))return;const s=fs.lstatSync(file);assert(s.isFile()&&s.nlink===1&&s.size<16384&&(s.mode&0o077)===0&&s.uid===process.getuid?.(),'unsafe_plan');return validateIntent(JSON.parse(fs.readFileSync(file,'utf8')));}
 write(id:string,intent:PlanIntent){validateIntent(intent);const file=this.file(id);assertAncestry(file);if(fs.existsSync(file))this.read(id);fs.mkdirSync(this.directory,{recursive:true,mode:0o700});const tmp=path.join(this.directory,randomUUID()+'.tmp');try{fs.writeFileSync(tmp,JSON.stringify(intent)+'\n',{mode:0o600,flag:'wx'});fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
 private file(id:string){assert(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),'invalid_plan_identity');return path.join(this.directory,id+'.json');}
}
