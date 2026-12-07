import type {Tile} from './Travel.js';
import type Player from '#/engine/entity/Player.js';
import { CoordGrid } from '#/engine/CoordGrid.js';
import { findPath } from '#/engine/GameMap.js';

import { inside, pilotRegion, type Region } from './Regions.js';

export type BehaviorState = import('./NavigationExecutor.js').NavigationState |  'IDLE' | 'WANDERING' | 'FIND_RESOURCE' | 'TRAVEL_TO_RESOURCE' | 'WAIT_FOR_NATIVE_ACTION' | 'TRAVEL_TO_BANK' | 'DEPOSIT_ITEMS' | 'RETURN_TO_TRAINING' | 'EVADING_NATIVE_THREAT' | 'ACTIVITY_WAITING' | 'SELECT_MONSTER' | 'TRAVEL_TO_MONSTER' | 'INITIATE_COMBAT' | 'FIGHTING' | 'FIND_LOOT' | 'PICKUP_LOOT' | 'BURY_BONES' | 'EAT_FOOD' | 'RETREAT' | 'WITHDRAW_FOOD' | 'EVENT_DETECTED' | 'WAITING_FOR_NATIVE_ACTION' | 'SOLVING_EVENT' | 'EVADING_EVENT_THREAT' | 'EVENT_COMPLETED' | 'EVENT_FAILED' | 'RESUMING_ACTIVITY' | 'MANUAL_INTERVENTION_REQUIRED';
export interface BehaviorController {
    tick(player: Player, tick: number): void; state: BehaviorState;
    activity?: string;
    paused?:boolean;
    snapshot?(player: Player): unknown;
    stop?(player: Player): void;
    canReassign?(player: Player): boolean;
    planningSafe?(player:Player):boolean;
    nativeScript?(name: string,aborted: boolean,source?:string): void;
    suspendNavigation?(player:Player):void;
    approvedNavigationTransition?(from:Tile,to:Tile,tick:number):boolean;
    locationSupported?(player:Tile):boolean;
    reconcileEvent?(player:Player,tick:number,changes:readonly import('./RandomEventRecovery.js').ItemChange[]):boolean;
    nativeDamage?(player:Player,damage:number):void;
}
export const inPilotArea = (x: number, z: number, level: number) => level === 0 && x >= 3218 && x <= 3226 && z >= 3218 && z <= 3226;

export class Wander implements BehaviorController {
    state: BehaviorState = 'IDLE';
    private nextDecision = 0;
    private failures = 0;
    private recent: string[] = [];
    private deadline = 0;
    private destination: { x: number; z: number } | null = null;
    constructor(private event: (name: string, extra?: Record<string, unknown>) => void, private random = Math.random, private region: Region = pilotRegion, private budget: () => boolean = () => true, startTick = 0) { this.nextDecision = startTick + 1 + Math.floor(random() * 12); }

    tick(player: Player, tick: number) {
        if (!inside(this.region, player.x, player.z, player.level)) throw new Error('outside_operating_region');
        if (this.state === 'WANDERING') {
            if (this.destination && player.x === this.destination.x && player.z === this.destination.z) {
                this.failures = 0; this.event('movement_completed', { x: player.x, z: player.z });
                this.pause(player, tick);
            } else if (!player.hasWaypoints() || tick >= this.deadline) {
                this.failures++; this.event('destination_unreachable');
                if (this.failures >= 20) throw new Error('movement_unhealthy');
                this.pause(player, tick);
            }
            return;
        }
        if (tick < this.nextDecision || !player.canAccess() || player.busy() || player.hasWaypoints()) return;
        this.nextDecision = tick + 10;
        // Four candidates per decision; the last is a bounded adjacent fallback.
        for (let attempt = 0; attempt < 4; attempt++) {
            const radius = attempt === 3 ? 1 : this.region === pilotRegion ? 3 : 12;
            const x = player.x + Math.floor(this.random() * (radius * 2 + 1)) - radius;
            const z = player.z + Math.floor(this.random() * (radius * 2 + 1)) - radius;
            if ((x === player.x && z === player.z) || !inside(this.region, x, z, player.level) || this.recent.includes(`${x},${z}`)) continue;
            if (!this.budget()) { this.nextDecision = tick + 1; return; }
            this.event('movement_attempt');
            const route = findPath(player.level, player.x, player.z, x, z);
            const points = Array.from(route, point => CoordGrid.unpackCoord(point));
            // Native findPath returns travel order; queueWaypoints reverses it internally.
            // Check the final waypoint, refusing the native nearest-tile fallback.
            if (!points.length || points[points.length - 1].x !== x || points[points.length - 1].z !== z || points.some(point => !inside(this.region, point.x, point.z, player.level))) {
                this.event('destination_unreachable'); continue;
            }
            player.run = 0;
            player.queueWaypoints(route);
            this.recent.push(`${x},${z}`); if (this.recent.length > 8) this.recent.shift();
            this.destination = { x, z }; this.deadline = tick + 60; this.state = 'WANDERING';
            this.event('movement_destination', { x, z, waypoints: route.length });
            return;
        }
        this.failures++;
        this.nextDecision = tick + Math.min(100, 10 * this.failures);
        if (this.failures >= 20) throw new Error('movement_unhealthy');
    }
    locationSupported(player:Tile){return inside(this.region,player.x,player.z,player.level);}
    private pause(player: Player, tick: number) {
        player.clearWaypoints(); this.destination = null; this.state = 'IDLE';
        this.nextDecision = tick + 4 + Math.floor(this.random() * 13) + Math.min(80, this.failures * 4);
    }
}

// A blocked regional plan holds its native position. It has no gameplay actions.
export class PlanningWait implements BehaviorController {
    readonly activity='idle';
    state:BehaviorState='ACTIVITY_WAITING';
    paused=false;
    tick(_player:Player,_tick:number){}
    stop(_player:Player){}
    resume(_tick:number,_player?:Player){this.paused=false;}
    canReassign(_player:Player){return true;}
    snapshot(_player:Player){return {activity:this.activity,state:this.state,reason:null,paused:this.paused};}
}
