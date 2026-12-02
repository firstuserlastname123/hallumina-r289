import {CoordGrid} from '#/engine/CoordGrid.js';
import type Player from '#/engine/entity/Player.js';

// NetworkPlayer.updateMap normally queues these triggers during client output.
// A headless Player has no network output turn. Mirror the same coordinate
// transition checks and call the same native queue APIs at that world phase.
// Never dispatch an event label or reset an event variable from this adapter.
export function updateNativeScene(p:Player){
    const mapZone=CoordGrid.packCoord(0,(p.x>>6)<<6,(p.z>>6)<<6);
    if(p.lastMapZone!==mapZone){
        if(p.lastMapZone!==-1){const {x,z}=CoordGrid.unpackCoord(p.lastMapZone);p.triggerMapzoneExit(x,z);}
        p.triggerMapzone((p.x>>6)<<6,(p.z>>6)<<6);p.lastMapZone=mapZone;
    }
    const zone=CoordGrid.packCoord(p.level,(p.x>>3)<<3,(p.z>>3)<<3);
    if(p.lastZone!==zone){
        p.buildArea.rebuildZones();
        if(p.lastZone!==-1){const {level,x,z}=CoordGrid.unpackCoord(p.lastZone);p.triggerZoneExit(level,x,z);}
        p.triggerZone(p.level,(p.x>>3)<<3,(p.z>>3)<<3);p.lastZone=zone;
    }
    p.cameraPackets.clear(); // camera output has no headless consumer
    p.updateAfkZones(); // same native AFK tracking as ordinary client output
}
