import type {Area} from './GatheringTravel.js';
import type {WorldTile} from './WorldGraph.js';
export type TrainingActivity='woodcutting'|'fishing'|'mining'|'combat';
export type TrainingSite={id:string;region:string;activity:TrainingActivity;area:Area;anchor:WorldTile;products:string[];minimumLevel:number;tools:string;fishingMethod?:import('./FishingResources.js').FishingMethodId;members:boolean;quests:Record<string,number>;density:number;hazards:string[];navigation:'graph'|'circuit'|'unsupported';enabled:boolean;bankArea?:Area;source:string};
const area=(minX:number,maxX:number,minZ:number,maxZ:number)=>({minX,maxX,minZ,maxZ});
const wood=(id:string,region:string,bounds:Area,x:number,z:number,density:number,products=['logs','oak_logs','willow_logs'],minimumLevel=1):TrainingSite=>({id,region,activity:'woodcutting',area:bounds,anchor:{x,z,level:0},products,minimumLevel,tools:'native_tree_axe',members:false,quests:{},density,hazards:['native_hunt_envelopes','ent','lost_axe'],navigation:'graph',enabled:true,source:'skill_woodcutting/configs/trees.dbrow; native maps; regional site fixture'});
// Bounds restrict discovery, never grant movement permission. Every actual route
// still passes PR12 graph/access and PR13 native interaction preflight.
const regional=(id:string,region:string,activity:TrainingActivity,bounds:Area,x:number,z:number,products:string[],minimumLevel=1,method?:import('./FishingResources.js').FishingMethodId):TrainingSite=>({id,region,activity,area:bounds,anchor:{x,z,level:0},products,minimumLevel,tools:activity==='mining'?'native_pickaxe':activity==='combat'?'native_melee_and_food':method??'small-net',fishingMethod:method,members:false,quests:{},density:activity==='combat'?3:8,hazards:activity==='combat'?['native_combat','food_exhaustion']:['native_hunt_envelopes','native_random_events'],navigation:'graph',enabled:true,source:'docs/regional-activity-audit.md; native regional activity fixtures'});
export const trainingSites:readonly TrainingSite[]=[
 wood('draynor-trees','draynor',area(3076,3110,3226,3296),3100,3253,20),
 wood('lumbridge-trees','lumbridge',area(3210,3256,3230,3254),3224,3240,12),
 wood('varrock-west-trees','varrock',area(3160,3182,3400,3426),3174,3416,12),
 wood('varrock-east-trees','varrock',area(3268,3288,3400,3440),3276,3427,12),
 wood('falador-trees','falador',area(2945,2980,3395,3415),2960,3400,12),
 wood('edgeville-trees','edgeville',area(3098,3118,3480,3508),3105,3495,10),
 wood('edgeville-yews','edgeville',area(3083,3089,3466,3483),3088,3470,2,['yew_logs'],60),
 {id:'draynor-small-net',region:'draynor',activity:'fishing',area:area(3084,3095,3224,3229),anchor:{x:3090,z:3225,level:0},products:['raw_shrimp','raw_anchovies'],minimumLevel:1,bankArea:area(3090,3096,3240,3246),tools:'small_net',members:false,quests:{},density:3,hazards:['dark_wizards','fishing_random_events'],navigation:'circuit',enabled:true,source:'Fishing.ts; GatheringTravel.ts; PR8 native evidence'},
 {id:'rimmington-mine',region:'rimmington',activity:'mining',area:area(2965,2990,3230,3254),anchor:{x:2980,z:3245,level:0},products:['copper_ore','tin_ore','clay','iron_ore'],minimumLevel:1,bankArea:area(3090,3096,3240,3246),tools:'native_pickaxe',members:false,quests:{},density:8,hazards:['mining_random_events'],navigation:'circuit',enabled:true,source:'Mining.ts; MiningResources.ts; PR8 native evidence'},
 {id:'lumbridge-melee',region:'lumbridge',activity:'combat',area:area(3180,3264,3260,3305),anchor:{x:3100,z:3264,level:0},products:['chicken','cow'],minimumLevel:1,bankArea:area(3090,3096,3240,3246),tools:'native_melee_and_food',members:false,quests:{},density:12,hazards:['native_combat','food_exhaustion'],navigation:'circuit',enabled:true,source:'CombatTargets.ts; CombatTravel.ts; PR9 native evidence'},
 regional('varrock-west-mine','varrock','mining',area(3170,3184,3363,3378),3174,3367,['tin_ore','clay','iron_ore','silver_ore']),
 regional('varrock-east-mine','varrock','mining',area(3280,3290,3359,3372),3285,3365,['copper_ore','tin_ore','iron_ore']),
 regional('al-kharid-mine','al-kharid','mining',area(3292,3306,3283,3318),3298,3290,['copper_ore','tin_ore','iron_ore','silver_ore','gold_ore','coal','mithril_ore','adamantite_ore']),
 regional('rimmington-small-net','rimmington','fishing',area(2985,2997,3154,3179),2997,3158,['raw_shrimp','raw_anchovies'],1,'small-net'),
 regional('al-kharid-small-net','al-kharid','fishing',area(3266,3279,3137,3149),3267,3149,['raw_shrimp','raw_anchovies'],1,'small-net'),
 regional('lumbridge-fly','lumbridge','fishing',area(3237,3240,3240,3257),3239,3251,['raw_trout','raw_salmon'],20,'fly'),
 regional('barbarian-fly','barbarian-village','fishing',area(3103,3111,3423,3436),3103,3425,['raw_trout','raw_salmon'],20,'fly'),
 regional('draynor-bait','draynor','fishing',area(3084,3095,3224,3229),3090,3225,['raw_sardine','raw_herring'],5,'sea-bait'),
 regional('lumbridge-goblins','lumbridge','combat',area(3244,3266,3230,3250),3254,3240,['goblin']),
 regional('varrock-melee-guards','varrock','combat',area(3169,3179,3421,3432),3173,3427,['guard1']),
 regional('falador-melee-guards','falador','combat',area(2959,2971,3376,3387),2965,3380,['guard1']),
 {...wood('gnome-magic','gnome-stronghold',area(2420,2470,3400,3450),2433,3410,1,['magic_logs'],75),members:true,navigation:'unsupported',enabled:false},
 {...wood('seers-yews','seers-village',area(2690,2745,3420,3490),2706,3459,3,['yew_logs'],60),members:true,navigation:'unsupported',enabled:false}
];
export const trainingSite=(id?:string)=>trainingSites.find(s=>s.id===id);
export const atSite=(site:TrainingSite,p:WorldTile)=>p.level===0&&p.x>=site.area.minX&&p.x<=site.area.maxX&&p.z>=site.area.minZ&&p.z<=site.area.maxZ;
// Physical geography is independent of tiny admission/Wander operating boxes.
export function physicalRegion(p:WorldTile){
 if(p.level!==0)return 'other-level';
 if(p.x>=3090&&p.x<=3120&&p.z>=3400&&p.z<3440)return 'barbarian-village';
 if(p.x>=3070&&p.x<=3130&&p.z>=3440&&p.z<3512)return 'edgeville';
 if(p.x>=3140&&p.x<3300&&p.z>=3370&&p.z<3512)return 'varrock';
 if(p.x>=2935&&p.x<3020&&p.z>=3310&&p.z<=3440)return 'falador';
 if(p.x>=2955&&p.x<3010&&p.z>=3136&&p.z<=3270)return 'rimmington';
 if(p.x>=3060&&p.x<3130&&p.z>=3210&&p.z<=3330)return 'draynor';
 if(p.x>=3270&&p.x<3330&&p.z>=3136&&p.z<=3319)return 'al-kharid';
 if(p.x>=3180&&p.x<3270&&p.z>=3200&&p.z<=3330)return 'lumbridge';
 return 'journey-or-unregistered';
}

// Reporting only. Wander admission boxes never define regional gameplay access.
export function geographicContext(p:WorldTile,assignedSite:string|undefined,journey:boolean,nativeEvent:string|null,mapped:boolean){
    const sites=trainingSites.filter(s=>s.enabled&&atSite(s,p)).map(s=>s.id);
    const eventArea=p.level===0&&((p.x>>6)===45&&(p.z>>6)===71||(p.x>>6)===31&&(p.z>>6)===74);
    return {physicalRegion:physicalRegion(p),mapped,journey,nativeEvent,assignedSite:assignedSite??null,atAssignedTrainingSite:Boolean(assignedSite&&sites.includes(assignedSite)),observedTrainingSites:sites,
        context:eventArea?'native-event-area':assignedSite&&sites.includes(assignedSite)?'assigned-training-site':sites.length?'registered-training-area':journey?'supported-journey':mapped?'mapped-world':'unclassified'};
}
