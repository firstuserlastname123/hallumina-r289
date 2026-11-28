// Curated stems, with at most one era-appropriate alternate spelling per stem.
// Stable seed and upstream canonicalization make the checked-in result reproducible.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { distribution, toSafeName, toDisplayName, validateCatalog } from '../hallumina/playerbots/catalog.mjs';

const pools = {
    combat: `noobk1ll3r|xX pwn3r Xx|d3adly str|1 hit ko|str p0wer|rune pker|i own j00|dds spec|pure 4 lyfe|xX 0wn3d Xx|eat my rune|range me bro|whip it|ice barrager|d scim dude|tank ranger|mage n range|zamorak pure|str nub|def is lame|0 def pure|p00n you|edge pker|rune scimmy|arrow rain|spec n run|wildy champ|rune 2h|obby mauler|sword fury|dark archer|ko pl0x|pray melee|owned again|z0mg dead|skull ranger|lil berserk|big axeman|fight m3|range ftw|super str|blade master|d3ath blow|low hp lol|rune knight|iron pure|one def kid|red cape pk|sara sword|rapid fire|str 2 win|pure dreams|h1tman|teh dueler|soul slicer|adamant kid|chaos mage|dbow dream|axe of doom|deadly mike|slash happy|u eat first|steel fury|mad monk|ranged robin|f2p legend|pk jonny|prayer nub|pwnage time|missed spec|bronze hero|swordman|last arrow|pker paul|tiny tank|str tommy|duel addict|black scim|silent ko|d3athwish|melee mark|rune sam|bow to me|tuna eater|shield bash|angry mage|cruel fate|fatal rune|d3fender|red splat|runite rage|hilt hunter|blade kid|fast scim`,
    skiller: `l33t Sk1ll3r|99 wc pl0x|yew ch0pp3r|fish4lyfe|miner dude|cookin n00b|wc lvl 99|flax picker|0nly sk1lls|rune crafter|oak chopper|lobster lad|willow kid|coal bagger|smithy jim|fletch this|herb hunter|shark fisher|firemak3r|crafty kate|iron miner|maple logs|fly fishin|net fisher|rune smith|gem cutter|bow stringer|lvl3 skilla|cook master|salmon sam|trout tom|woodcut joe|tree hugger|pick n mine|tin ore|copper dude|coal n cake|burnt lobs|spinnin flax|nature rune|law runner|ess miner|yew longbow|gold smith|clay potter|apple farmer|cabbage kid|seed sower|herby girl|agile amy|gnome laps|nimble nick|fishy pete|shrimpy|oak plank|anvil adam|steel bar|mithril man|needle n bob|leather lad|fire n ash|bonfire ben|log burner|tinder tom|wood n ore|bank my fish|swordfishy|willow witch|bow maker|coal dust|gemmy|craft gal|garden gnome|spade man|rake n hoe|farm fresh|potion pete|water vial|snape grass|limpwurt lad|guam girl|tarromin|harralander|rune essence|air crafter|mind altar|muddy boots|pickaxe pat|fletch fred|silly smith|big fishy|yew wish|lil skiller|lvl 3 life`,
    merchant: `buying lobs|selling yews|merch4life|bank saler|g0ld tr4der|rune seller|cheap lobs|trade pl0x|big merch|gp 4 sale|varrok mart|falador shop|world 2 dude|shark sale|lob shop|rune deals|partyhat guy|santa buyer|mask trader|red mask plz|bank bargain|cash stack|coin crazy|barter bob|law seller|ess for sale|yew market|rune trader|buy low|sell high|lob bargain|gems 4 u|ore broker|bow shop|whip buyer|nature sales|chaos deals|coal seller|steel supply|bulk fish|cheap arrows|flax seller|coin collector|tradin tim|shopkeeper|rune prices|lobby buyer|east bank|dye dealer|gp goblin|tin trader|unid herbs|merch mike|sword seller|obby seller|price check`,
    adventurer: `quest cape|dragon slaya|elvish soul|lost knight|rune wander|dark wizard|demon slaya|sir arthur|lady elaine|merlin boy|guthix mage|zamorak son|sara paladin|white wolf|silver fang|blue dragon|black raven|dwarf friend|gnome hero|morytania|elven arrow|rune seeker|kharid lad|camelot kid|ardougne lad|draynor dusk|varrok hero|falador fox|taverly mage|brimhaven|karamja kid|desert rose|pirate jack|sir questal|map reader|lost in rs|wild quest|goblin bane|ogre hunter|ghost talker|witch helper|vampire van|dragon fire|squire ben|holy grail|excaliburr|runes n lore|ancient tome|mystic moon|moon blade|shadow elf|ranger evan|riddle dude|clue chaser|treasure tom|chest seeker|mudskipper|sailor sid|barrows bro|veracs fan|iron dragon|slayer sarah|dusty helm|fremmy fred|lyre player|troll biter|druid robes|kingdom kid|brave alice|guthix oak`,
    ordinary: `andrew|matthew|daniel|steven|richard|james|david|michael|thomas|oliver|nathan|joshua|jordan|samuel|ryan|benjamin|william|george|alexander|christopher|patrick|robert|kevin|brian|scott|mark|peter|adam|luke|aaron|ethan|jason|connor|harry|callum|dylan|jack|liam|sean|owen|jackson|timothy|nick|chris|andy|tommy|bobby|jonny|robby|mikey|sarah|emma|hannah|rebecca|jessica|laura|katie|lucy|sophie|alice|rachel|amy|megan|emily|ellie|anna|kate|jenny|lauren|lisa|natalie|chelsea|gemma|holly|ruby|amber|grace|charlie|jamie|taylor|robin|casey|morgan|cameron|ben n jerry|matt plays|dave smith|joe bloggs|super paul|karl jones|simon says|jammy dodger|sparky|snowball|blue robin|red squirrel|golden duck|purple frog|mystic bob|lord steve`,
    casual: `add me plz|wuts a rune|plz help me|gimme gp|free stuf plz|follow me|lol im n00b|im lvl 3|where varrok|my main 99|lost my axe|how 2 fish|need a gf|where bank|rune scaper|new kid|just playin|happy noob|broke again|no coins|free armour|help a nub|lumby noob|hello rs|i like cake|burnt toast|toast eater|chicken man|cow killer|goblin kid|rat slayer|banana hat|cheesy chips|mud pie|pie eater|potato king|cabbage fan|nooblet|nooby doo|teh n00b|wut is this|my first acc|not a pker|fishing lol|cant mine|oops i died|lost in lum|newb power|where am i|need iron|bronze nub|tin hat|rubber duck|fluffy cat|big sandwich|c00kie kid|cheez dood|lil pancake|silly goose|clumsy joe|sleepy sam|bad speller|walking nub|lucky penny|spare rune`,
    social: `dance plz|wave 2 me|chill dude|happy chappy|party time|cya at bank|best mates|hi im bob|lolz rofl|just chillin|fally friend|meet at lum|blue scarf|pink cape|music man|dance queen|cool kid|bored again|loopy lou|funny bunny|smiley sam|sunny day|crazy katie|chatty cat|talk 2 me|m8s 4 ever|nice 2 meet|big grin|witty will|rs buddy|old friend|blue moon|little star|sweet pea|jolly roger|silly billy|moon dancer|fancy boots|bob n weave|hey its me|tea n cake|green hat|marsh mallow|soup dragon`,
    wilderness: `wildy walker|deep wild|lava runner|rune roamer|mage bank|edge lurker|green drag|skull island|frozen north|rogue ranger|wild scout|dark trail|bone yard|lava maze|mossy rune|red dragon|wild hunter|ice warrior|chaos altar|skull n bone|spooky path|wolf tracks|lonely wild|wild fern|north star|cape hunter|black knight|muddy trail|rune outlaw|bandit ben`
};

export function generateCatalog() {
    let seed = 2892007;
    const random = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
    const result = [], seen = new Set();
    for (const [archetype, count] of Object.entries(distribution)) {
        const stems = pools[archetype].split('|');
        const add = name => {
            if (name.length > 12) return;
            const username = toSafeName(name);
            if (seen.has(username)) return;
            seen.add(username);
            result.push({ username, name, displayName: toDisplayName(username), archetype });
        };
        const start = result.length;
        for (const stem of stems) { if (result.length - start < count) add(stem); }
        // Shuffle the second pass; suffixes recall old login names and birth years.
        const shuffled = stems.map(stem => ({ stem, order: random(1_000_000) })).sort((a, b) => a.order - b.order);
        for (const { stem } of shuffled) {
            if (result.length - start === count) break;
            const suffix = ['7', '13', '42', '69', '88', '91', '92', '93', '94', '007', '2004', '2005'][random(12)];
            const compact = stem.replaceAll(' ', '');
            add((compact.length + suffix.length <= 12 ? compact : compact.slice(0, 12 - suffix.length)) + suffix);
        }
        assert.equal(result.length - start, count, `Need more curated ${archetype} stems`);
    }
    return validateCatalog(result);
}

const output = JSON.stringify(generateCatalog(), null, 2) + '\n';
const file = new URL('../hallumina/playerbots/catalog.json', import.meta.url);
if (process.argv[2] === '--check') assert.equal(fs.readFileSync(file, 'utf8'), output, 'Catalog differs; regenerate and review.');
else { assert.equal(process.argv.length, 2, 'Usage: generate-playerbot-catalog.mjs [--check]'); fs.writeFileSync(file, output); }
