export type EventKind = 'swarm'|'genie'|'dwarf'|'old_man'|'plant'|'box'|'mime'|'maze'|'dryad'|'ent'|'lost_axe'|'troll'|'big_fish'|'whirlpool'|'golem'|'mining_gas'|'lost_pickaxe'|'zombie'|'shade'|'watchman'|'chest_gas'|'unknown';
export const generalEvents: Record<number,EventKind>={1:'swarm',2:'genie',3:'dwarf',4:'old_man',5:'plant',6:'box',7:'mime',8:'maze',100:'mime',101:'mime',102:'mime'};
export function npcEvent(name:string):EventKind|undefined {
    if(name==='macro_swarm')return 'swarm';
    if(name==='macro_geni')return 'genie';
    if(name==='macro_dwarf')return 'dwarf';
    if(name==='macro_mage')return 'old_man';
    if(name.startsWith('macro_triffidseed'))return 'plant';
    if(name.startsWith('macro_dryhadguardian_'))return 'dryad';
    if(name.startsWith('macro_ent_'))return 'ent';
    if(name.startsWith('macro_rivertrollguardian_'))return 'troll';
    // Big Fish changes a shared fishing spot. Only the affected player's
    // native Big Fish script and inventory observation establish the event.
    if(name.startsWith('macro_whirlpool_'))return 'whirlpool';
    if(name.startsWith('macro_golemguardian_'))return 'golem';
    if(/^macro_zombie[1-6]$/.test(name))return 'zombie';
    if(/^macro_shade[1-6]$/.test(name))return 'shade';
    if(/^macro_watchman[1-6]$/.test(name))return 'watchman';
    return undefined;
}
