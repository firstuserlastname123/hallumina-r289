import type Player from '#/engine/entity/Player.js';
import type {TrainingSite} from './TrainingSites.js';
import type {Circuit} from './GatheringTravel.js';
import {worldGraph} from './WorldGraph.js';
import {navigationAccess} from './NavigationSafety.js';

// Bounds constrain discovery. PR12 access and collision still authorize movement.
export function regionalCircuit(site:TrainingSite,p:Player):Circuit {
 if(!site.enabled||site.navigation==='unsupported')throw Error('unsupported_training_site');
 return {id:site.id,area:site.area,bankArea:site.bankArea??site.area,path:[site.anchor],entry:[site.anchor],permitted:t=>navigationAccess(worldGraph(),p).tile(t)};
}
