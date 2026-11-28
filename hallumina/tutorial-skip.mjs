// Hallumina overlay for Content a6080908; never write an upstream checkout.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { root, manifest } from '../scripts/verify-upstreams.mjs';
import { externalPath } from '../scripts/runtime-lib.mjs';

export const guidePath = 'content/scripts/tutorial/scripts/guides/runescape_guide.rs2';
const completionPath = 'content/scripts/tutorial/scripts/tutorial.rs2';
const digest = text => createHash('sha256').update(text).digest('hex');
const original = execFileSync('git', ['show', `${manifest.upstreams.content.commit}:${guidePath.slice(8)}`], { cwd: path.join(root, 'content'), encoding: 'utf8' });
assert.equal(digest(original), '438bff2ad9a607fd7b71809491e198b319b67f8f55f63702b58495adadac0892', 'Review the tutorial overlay before updating Content.');
const before = `if (map_live = false) {
    ~chatnpc("<p,neutral>Do you want to skip the tutorial?");
    def_int $choice = ~p_choice2("Yes please.", 1, "No, thank you.", 2);
    if ($choice = 1) {
        %tutorial = ^tutorial_complete;
        @tutorial_complete;
    }
}`;
const after = `// Hallumina: only the initial post-design stage on Tutorial Island is eligible.
if (%tutorial ! ^newbie_basics_instructor_designed_character | ~in_tutorial_island(coord) = false) {
    return;
}
~chatnpc("<p,neutral>Do you want to skip the tutorial?");
def_int $choice = ~p_choice2("Yes please.", 1, "No, thank you.", 2);
if ($choice = 1) {
    // Dialogue suspends; recheck before the destructive native completion.
    if (%tutorial ! ^newbie_basics_instructor_designed_character | ~in_tutorial_island(coord) = false) {
        return;
    }
    @tutorial_complete;
}`;
assert.equal(original.split(before).length, 2, 'Expected exactly one upstream skip block.');
export const patchedGuide = original.replace(before, after);
export const originalGuide = original;

// Refuse aliases at every ancestor, including the final file. Runtime operations
// require a stopped, administrator-owned world with no external file writers.
function regularFile(runtime, relative) {
    let file = runtime;
    for (const part of relative.split('/')) {
        file = path.join(file, part);
        assert(!fs.lstatSync(file).isSymbolicLink(), `Refusing tutorial overlay symlink: ${file}`);
    }
    const stat = fs.statSync(file);
    assert(stat.isFile() && stat.nlink === 1, `Expected an unaliased regular file: ${file}`);
    return file;
}

export function atomicWrite(file, text) {
    const temporary = `${file}.${randomUUID()}.tmp`;
    try {
        fs.writeFileSync(temporary, text, { flag: 'wx', mode: 0o600 });
        fs.renameSync(temporary, file);
    } finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
}

export function inspectTutorialOverlay(requested) {
    const runtime = externalPath(requested);
    const file = regularFile(runtime, guidePath);
    const source = fs.readFileSync(file, 'utf8');
    assert(source === original || source === patchedGuide, `Unexpected staged RuneScape Guide: ${file}; refusing to patch. Restore/review the exact pinned source.`);
    assert.equal(digest(fs.readFileSync(regularFile(runtime, completionPath))), '6ed5cf12e14625defa28ced8d4c15c242b5c86dbd8f3962e132fe28957429b91', 'Native tutorial completion changed; review its full side effects first.');
    return { file, enabled: source === patchedGuide };
}

export function tutorialSkipEnabled(runtime) {
    const file = path.join(runtime, 'hallumina-content.json');
    if (!fs.existsSync(file)) return true;
    regularFile(runtime, 'hallumina-content.json');
    const settings = JSON.parse(fs.readFileSync(file));
    assert.deepEqual(Object.keys(settings), ['tutorialSkip']);
    assert.equal(typeof settings.tutorialSkip, 'boolean');
    return settings.tutorialSkip;
}

export function applyTutorialOverlay(runtime, enabled = tutorialSkipEnabled(runtime)) {
    const state = inspectTutorialOverlay(runtime);
    if (state.enabled === enabled) return false;
    atomicWrite(state.file, enabled ? patchedGuide : original);
    return true;
}
