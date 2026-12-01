import NpcType from '#/cache/config/NpcType.js';
import type Npc from '#/engine/entity/Npc.js';
import type Player from '#/engine/entity/Player.js';
import World from '#/engine/World.js';
import {nearCombatGate,openPenGate} from './CombatTravel.js';
import {npcVar,ownedBy} from './CombatTargets.js';
import {within,type Circuit} from './GatheringTravel.js';
import {safeTile} from './Safety.js';
import {Travel,distance,type Tile} from './Travel.js';

export function attackers(p:Player):Npc[]{
    const result:Npc[]=[];
    for(let x=(p.x-15)&~7;x<=p.x+15;x+=8)for(let z=(p.z-15)&~7;z<=p.z+15;z+=8)for(const n of World.gameMap.getZone(x,z,p.level).getAllNpcsSafe())if(n.isActive&&n.levels[3]>0&&npcVar(n,'npc_lastcombat')+8>World.currentTick&&ownedBy(p,n)&&NpcType.get(n.type).op?.[1]?.toLowerCase()==='attack')result.push(n);
    return result;
}
export class Retreat {
    private destination?:Tile;
    private travel:Travel;
    private next=0;
    private failed=new Set<Tile>();
    constructor(private p:Player,private circuit:Circuit,private attacker:Npc|null,private started:number,private budget:()=>boolean,private discover:()=>boolean){this.travel=new Travel(budget,circuit.permitted);}
    tick(tick:number):'working'|'complete'|'REFUGE_UNREACHABLE'{
        if(tick-this.started>180)return 'REFUGE_UNREACHABLE';
        if(tick<this.next||this.p.delayed||this.p.protect||this.p.activeScript)return 'working';
        // Ordinary movement cancellation leaves the native death/retaliation
        // queues untouched. Keep a combat op from replacing the escape route.
        if(this.p.target&&'nid' in this.p.target)this.p.clearPendingAction();
        if(nearCombatGate(this.p,this.circuit)&&this.discover()&&this.budget()&&openPenGate(this.p,this.circuit,true)){this.travel.cancel();this.next=tick+3;return 'working';}
        if(!this.destination){
            const options=[...this.circuit.entry,...this.circuit.path].filter(t=>!within(this.circuit.area,t)&&!this.failed.has(t)&&distance(this.p,t)<=48&&safeTile(t,this.p)&&(!this.attacker||distance(this.attacker,t)>NpcType.get(this.attacker.type).maxrange+2)).sort((a,b)=>distance(this.p,a)-distance(this.p,b));
            this.destination=options[0];if(!this.destination||this.failed.size>=3)return 'REFUGE_UNREACHABLE';
        }
        const result=this.travel.tick(this.p,tick,this.destination,true);
        if(result==='arrived')return 'complete';
        if(result==='failed'){this.failed.add(this.destination);this.destination=undefined;this.travel.cancel();this.next=tick+3;}
        return 'working';
    }
}
