import type Player from '#/engine/entity/Player.js';
import { CoordGrid } from '#/engine/CoordGrid.js';
import { findPath } from '#/engine/GameMap.js';

export type BehaviorState = 'IDLE' | 'WANDERING';
export interface BehaviorController { tick(player: Player, tick: number): void; state: BehaviorState; }
export const inPilotArea = (x: number, z: number, level: number) => level === 0 && x >= 3218 && x <= 3226 && z >= 3218 && z <= 3226;

export class Wander implements BehaviorController {
    state: BehaviorState = 'IDLE';
    private nextDecision = 0;
    private deadline = 0;
    private destination: { x: number; z: number } | null = null;
    constructor(private event: (name: string, extra?: Record<string, unknown>) => void, private random = Math.random) {}

    tick(player: Player, tick: number) {
        if (!inPilotArea(player.x, player.z, player.level)) throw new Error('outside_pilot_area');
        if (this.state === 'WANDERING') {
            if (this.destination && player.x === this.destination.x && player.z === this.destination.z) {
                this.event('movement_completed', { x: player.x, z: player.z });
                this.pause(player, tick);
            } else if (!player.hasWaypoints() || tick >= this.deadline) {
                this.event('destination_unreachable'); this.pause(player, tick);
            }
            return;
        }
        if (tick < this.nextDecision || !player.canAccess() || player.busy() || player.hasWaypoints()) return;
        this.nextDecision = tick + 10;
        // Four candidates per decision; the last is a bounded adjacent fallback.
        for (let attempt = 0; attempt < 4; attempt++) {
            const radius = attempt === 3 ? 1 : 3;
            const x = player.x + Math.floor(this.random() * (radius * 2 + 1)) - radius;
            const z = player.z + Math.floor(this.random() * (radius * 2 + 1)) - radius;
            if ((x === player.x && z === player.z) || !inPilotArea(x, z, player.level)) continue;
            this.event('movement_attempt');
            const route = findPath(player.level, player.x, player.z, x, z);
            const points = Array.from(route, point => CoordGrid.unpackCoord(point));
            // Native routes are destination-first. Never accept its nearest-tile fallback.
            if (!points.length || points[0].x !== x || points[0].z !== z || points.some(point => !inPilotArea(point.x, point.z, player.level))) {
                this.event('destination_unreachable'); continue;
            }
            player.run = 0;
            player.queueWaypoints(route);
            this.destination = { x, z }; this.deadline = tick + 24; this.state = 'WANDERING';
            this.event('movement_destination', { x, z, waypoints: route.length });
            return;
        }
    }
    private pause(player: Player, tick: number) {
        player.clearWaypoints(); this.destination = null; this.state = 'IDLE';
        this.nextDecision = tick + 4 + Math.floor(this.random() * 7);
    }
}
