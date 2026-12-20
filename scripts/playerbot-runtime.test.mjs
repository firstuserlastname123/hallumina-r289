import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { root } from './verify-upstreams.mjs';
import { applyPlayerbotOverlay, inspectPlayerbotOverlay, verifyPlayerbotOverlay, overlaySources, supportFiles } from '../hallumina/playerbot-overlay.mjs';

function fixture() {
    const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'hallumina-playerbot-overlay-'));
    for (const [file, { original }] of Object.entries(overlaySources)) {
        fs.mkdirSync(path.dirname(path.join(runtime, 'engine', file)), { recursive: true });
        fs.writeFileSync(path.join(runtime, 'engine', file), original);
    }
    return runtime;
}
test('pinned overlay installs reproducibly, verifies support modules and restores pristine staged source', () => {
    const runtime = fixture();
    try {
        applyPlayerbotOverlay(runtime); verifyPlayerbotOverlay(runtime);
        assert(inspectPlayerbotOverlay(runtime).every(file => file.enabled));
        const before = Object.keys(overlaySources).map(file => fs.statSync(path.join(runtime, 'engine', file)).mtimeMs);
        applyPlayerbotOverlay(runtime);
        assert.deepEqual(Object.keys(overlaySources).map(file => fs.statSync(path.join(runtime, 'engine', file)).mtimeMs), before);
        const support = path.join(runtime, 'engine/src/hallumina', supportFiles[0]);
        const original = fs.readFileSync(support); fs.appendFileSync(support, '\n// drift\n');
        assert.throws(() => verifyPlayerbotOverlay(runtime), /differs|Unexpected staged support/);
        assert.throws(() => applyPlayerbotOverlay(runtime), /Unexpected staged support/);
        fs.writeFileSync(support, original);
        applyPlayerbotOverlay(runtime, false);
        assert(inspectPlayerbotOverlay(runtime).every(file => !file.enabled));
        assert(!fs.existsSync(path.join(runtime, 'engine/src/hallumina')));
    } finally { fs.rmSync(runtime, { recursive: true }); }
});
test('overlay preflights all files before writes and refuses aliases, unknown edits and checkout destinations', () => {
    const runtime = fixture();
    try {
        const alias = runtime + '-alias'; fs.symlinkSync(runtime, alias);
        try { assert.throws(() => applyPlayerbotOverlay(alias), /symlink/); }
        finally { fs.unlinkSync(alias); }
        const entries = Object.entries(overlaySources), last = path.join(runtime, 'engine', entries.at(-1)[0]);
        fs.appendFileSync(last, '\n// unknown\n');
        assert.throws(() => applyPlayerbotOverlay(runtime), /Unexpected staged source/);
        for (const [file, { original }] of entries.slice(0, -1)) assert.equal(fs.readFileSync(path.join(runtime, 'engine', file), 'utf8'), original);
        assert(!fs.existsSync(path.join(runtime, 'engine/src/hallumina')));
        fs.writeFileSync(last, entries.at(-1)[1].original);
        fs.renameSync(last, last + '.real'); fs.symlinkSync(last + '.real', last);
        assert.throws(() => applyPlayerbotOverlay(runtime), /symlink/);
        assert.throws(() => applyPlayerbotOverlay(root), /outside/);
    } finally { fs.rmSync(runtime, { recursive: true }); }
});
test('private runtime CLI rejects malformed requests before connecting', () => {
    for (const args of [[], ['activate'], ['activate', 'human'], ['status', 'extra'], ['deactivate', 'extra'], ['all']]) {
        const result = spawnSync(process.execPath, [path.join(root, 'scripts/playerbot-runtime.mjs'), ...args], { encoding: 'utf8' });
        assert.equal(result.status, 1); assert.match(result.stderr, /Usage:/);
    }
});
test('listener confinement permits only the opted-in private pilot Unix socket', () => {
    const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'hallumina-pilot-socket-'));
    const code = `import net from 'node:net'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
        const file = path.join(process.env.HALLUMINA_RUNTIME_DIR, 'playerbot-control.sock');
        assert.throws(() => net.createServer().listen({path:file+'.other'}), /private pilot/);
        const server=net.createServer(); await new Promise(r=>server.listen({path:file},r));
        fs.chmodSync(file,0o600); assert(fs.lstatSync(file).isSocket());
        await new Promise(r=>server.close(r));
        delete process.env.HALLUMINA_PLAYERBOT_PILOT;
        assert.throws(() => net.createServer().listen({path:file}), /private pilot/);`;
    try {
        const result = spawnSync(process.execPath, ['--import', path.join(root, 'hallumina/loopback.mjs'), '--input-type=module', '-e', code], { env: { ...process.env, HALLUMINA_RUNTIME_DIR: runtime, HALLUMINA_PLAYERBOT_PILOT: '1' }, encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
    } finally { fs.rmSync(runtime, { recursive: true }); }
});

test('overlay write failures restore exact staged bytes and preserve unrelated/persistent files', () => {
    for (const [point, index] of [['before_engine_write', 0], ['after_engine_write', 0], ['after_engine_write', 2], ['after_support_write', 2], ['before_verify', undefined]]) {
        const runtime = fixture();
        try {
            fs.mkdirSync(path.join(runtime, 'engine/data/players/main'), { recursive: true });
            fs.writeFileSync(path.join(runtime, 'engine/data/players/main/protected.sav'), 'protected fixture bytes');
            const before = Object.fromEntries(Object.keys(overlaySources).map(file => [file, fs.readFileSync(path.join(runtime, 'engine', file))]));
            assert.throws(() => applyPlayerbotOverlay(runtime, true, { fault(stage, info) { if (stage === point && (index === undefined || index === info.index)) throw new Error('injected installation fault'); } }), /automatically restored/);
            for (const [file, bytes] of Object.entries(before)) assert(fs.readFileSync(path.join(runtime, 'engine', file)).equals(bytes));
            assert(!fs.existsSync(path.join(runtime, 'engine/src/hallumina')));
            assert.equal(fs.readFileSync(path.join(runtime, 'engine/data/players/main/protected.sav'), 'utf8'), 'protected fixture bytes');
            applyPlayerbotOverlay(runtime); verifyPlayerbotOverlay(runtime);
        } finally { fs.rmSync(runtime, { recursive: true }); }
    }
});
test('failed automatic rollback is explicit, blocks startup verification and can be repaired', () => {
    const runtime = fixture();
    try {
        assert.throws(() => applyPlayerbotOverlay(runtime, true, { fault(stage, info) {
            if ((stage === 'after_engine_write' && info.index === 2) || stage === 'before_restore') throw new Error('injected rollback failure');
        } }), /rollback was incomplete/);
        assert(fs.existsSync(path.join(runtime, '.hallumina-playerbot-install-failed.json')));
        assert.throws(() => inspectPlayerbotOverlay(runtime), /rollback failed/);
        applyPlayerbotOverlay(runtime); verifyPlayerbotOverlay(runtime);
        assert(!fs.existsSync(path.join(runtime, '.hallumina-playerbot-install-failed.json')));
        applyPlayerbotOverlay(runtime, false);
        assert(inspectPlayerbotOverlay(runtime).every(file => file.pristine));
    } finally { fs.rmSync(runtime, { recursive: true }); }
});
for (const [revision, manifestFile] of [['04ab94d', 'playerbot-overlay-v1.json'], ['4826e1d', 'playerbot-overlay-pr5.json'], ['c5a587d','playerbot-overlay-pr6.json'], ['b9858b3','playerbot-overlay-pr7.json'], ['ee7a7c340cb7efdb3e8e1048a2b2ea3093614326','playerbot-overlay-pr8-v1.json']]) {
test(`recognized released ${revision} installation upgrades safely; unknown edits remain refused`, () => {
    const runtime = fixture();
    const legacy = JSON.parse(fs.readFileSync(path.join(root, 'hallumina', manifestFile)));
    const hash = bytes => createHash('sha256').update(bytes).digest('hex');
    try {
        const historical = execFileSync('git', ['show', revision + ':hallumina/playerbot-overlay.mjs'], { cwd: root, encoding: 'utf8' });
        const functions = historical.slice(historical.indexOf('function once('), historical.indexOf('const originals =')).replace('export function patchedSource', 'function patchedSource');
        const patchHistorical = new Function('assert', functions + '; return patchedSource;')(assert);
        for (const [file, { original }] of Object.entries(overlaySources)) {
            const old = patchHistorical(file, original);
            if (legacy.engine[file]) assert.equal(hash(old), legacy.engine[file]);
            else assert.equal(old,original); // this release did not overlay the new integration file
            fs.writeFileSync(path.join(runtime, 'engine', file), old);
        }
        fs.mkdirSync(path.join(runtime, 'engine/src/hallumina'));
        for (const name of Object.keys(legacy.support)) {
            const relative = name === 'paths.mjs' ? 'hallumina/playerbots/paths.mjs' : 'hallumina/playerbots/autonomous/' + name;
            const old = execFileSync('git', ['show', revision + ':' + relative], { cwd: root });
            assert.equal(hash(old), legacy.support[name]); fs.writeFileSync(path.join(runtime, 'engine/src/hallumina', name), old);
        }
        assert.throws(() => verifyPlayerbotOverlay(runtime), /current|differs/);
        applyPlayerbotOverlay(runtime); verifyPlayerbotOverlay(runtime);
        applyPlayerbotOverlay(runtime, false); assert(inspectPlayerbotOverlay(runtime).every(file => file.pristine));
    } finally { fs.rmSync(runtime, { recursive: true }); }
});
}

test('PR13 installations upgrade through recorded support hashes and retain unknown-edit protection', () => {
    const runtime = fixture();
    const previous = JSON.parse(fs.readFileSync(path.join(root, 'hallumina/playerbot-overlay-pr13.json')));
    try {
        applyPlayerbotOverlay(runtime);
        for (const [name, hash] of Object.entries(previous.support)) {
            const bytes = execFileSync('git', ['show', 'ee969ee7ee1d54139f47a9f3b177fcd8489193a7:hallumina/playerbots/autonomous/' + name], { cwd: root });
            assert.equal(createHash('sha256').update(bytes).digest('hex'), hash);
            fs.writeFileSync(path.join(runtime, 'engine/src/hallumina', name), bytes);
        }
        const file = path.join(runtime, 'engine/src/hallumina/PlayerbotRuntime.ts');
        const original = fs.readFileSync(file);
        fs.appendFileSync(file, '\n// unrecognized edit\n');
        assert.throws(() => applyPlayerbotOverlay(runtime), /Unexpected staged support/);
        fs.writeFileSync(file, original);
        applyPlayerbotOverlay(runtime);
        verifyPlayerbotOverlay(runtime);
    } finally { fs.rmSync(runtime, { recursive: true }); }
});

test('reviewed PR14 installation upgrades without changing private persistence',()=>{
    const runtime=fixture();
    try{
        applyPlayerbotOverlay(runtime);
        const file=path.join(runtime,'engine/src/hallumina/PlayerbotRuntime.ts');
        const old=execFileSync('git',['show','9fc2a379beeafddeeae1f5a83d4c087f38a610ca:hallumina/playerbots/autonomous/PlayerbotRuntime.ts'],{cwd:root});
        fs.writeFileSync(file,old);
        const protectedFile=path.join(runtime,'playerbots/autonomous-plans/protected.json');
        fs.mkdirSync(path.dirname(protectedFile),{recursive:true});fs.writeFileSync(protectedFile,'private fixture intent');
        applyPlayerbotOverlay(runtime);verifyPlayerbotOverlay(runtime);
        assert.equal(fs.readFileSync(protectedFile,'utf8'),'private fixture intent');
        assert(!fs.readFileSync(file).equals(old));
    }finally{fs.rmSync(runtime,{recursive:true});}
});

test('merged PR16 staged code upgrades while native persistence and unknown-edit protection survive',()=>{
    const runtime=fixture(),previous=JSON.parse(fs.readFileSync(path.join(root,'hallumina/playerbot-overlay-pr16-merged.json')));
    try{
        applyPlayerbotOverlay(runtime);
        const player='src/engine/entity/Player.ts';
        const old=overlaySources[player].patched.replace(
            'const entryName = script.fp > 0 ? script.frames[0].script.name : script.script.name;\n        const entrySource = script.fp > 0 ? script.frames[0].script.fileName : script.script.fileName;',
            'const entryName = script.script.name;'
        ).replace('entrySource, state === ScriptState.FINISHED','script.script.fileName').replace(', scriptContext }',' }').replace('observeBeforeNativeScript(this, scriptContext(script))','observeBeforeNativeScript(this)').replace(', scriptContext(script));',');');
        assert.equal(createHash('sha256').update(old).digest('hex'),previous.engine[player]);
        fs.writeFileSync(path.join(runtime,'engine',player),old);
        for(const name of ['PlayerbotRuntime.ts','RandomEvents.ts','Banking.ts','NativeObservation.ts','Productivity.ts']){
            const bytes=execFileSync('git',['show','f23b78f829ca2313c9ea3c3c6b912b27f80ec19a:hallumina/playerbots/autonomous/'+name],{cwd:root});
            assert.equal(createHash('sha256').update(bytes).digest('hex'),previous.support[name]);
            fs.writeFileSync(path.join(runtime,'engine/src/hallumina',name),bytes);
        }
        const persistence=path.join(runtime,'engine/data/players/main/retained.sav');
        fs.mkdirSync(path.dirname(persistence),{recursive:true});fs.writeFileSync(persistence,'byte-preservation fixture');
        applyPlayerbotOverlay(runtime);verifyPlayerbotOverlay(runtime);
        assert.equal(fs.readFileSync(persistence,'utf8'),'byte-preservation fixture');
        fs.appendFileSync(path.join(runtime,'engine/src/hallumina/EnduranceRecovery.ts'),'\n// unreviewed edit\n');
        assert.throws(()=>applyPlayerbotOverlay(runtime),/Unexpected staged support/);
    }finally{fs.rmSync(runtime,{recursive:true});}
});

for(const [revision,receipt] of [['bed5b44a6a03b3feca2e39e24b2b70df2046823f','bed5b44'],['1769c39522ef203dc83fde3fd58ccae760a599a6','1769c39'],['fe2a0e00cdb44466cca51ab4bf56c3a109c877b7','fe2a0e0'],['c23abb4de99b89e1299e5bc8433a152bd7b649c4','c23abb4'],['db9b1e4c4ffbd1332caeb5d1d9dfdb5a46e438b4','db9b1e4']])test('published PR17 '+receipt+' upgrades without changing saves or accepting unknown NPC edits',()=>{
    const runtime=fixture(),previous=JSON.parse(fs.readFileSync(path.join(root,'hallumina/playerbot-overlay-pr17-'+receipt+'.json')));
    try{
        applyPlayerbotOverlay(runtime);
        for(const [name,hash] of Object.entries(previous.support)){
            const relative=name==='paths.mjs'?'hallumina/playerbots/paths.mjs':'hallumina/playerbots/autonomous/'+name;
            const bytes=execFileSync('git',['show',revision+':'+relative],{cwd:root,maxBuffer:16*1024*1024});
            assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);fs.writeFileSync(path.join(runtime,'engine/src/hallumina',name),bytes);
        }
        if(receipt==='c23abb4'){
            const player='src/engine/entity/Player.ts';
            const old=overlaySources[player].patched.replace(', scriptContext }',' }').replace('observeBeforeNativeScript(this, scriptContext(script))','observeBeforeNativeScript(this)').replace(', scriptContext(script));',');');
            assert.equal(createHash('sha256').update(old).digest('hex'),previous.engine[player]);fs.writeFileSync(path.join(runtime,'engine',player),old);
            const inv='src/engine/script/handlers/InvOps.ts';fs.writeFileSync(path.join(runtime,'engine',inv),overlaySources[inv].original);
        }
        const npc=path.join(runtime,'engine/src/engine/entity/Npc.ts');fs.writeFileSync(npc,overlaySources['src/engine/entity/Npc.ts'].original);
        const save=path.join(runtime,'engine/data/players/main/retained.sav');fs.mkdirSync(path.dirname(save),{recursive:true});fs.writeFileSync(save,'exact private save fixture');
        applyPlayerbotOverlay(runtime);verifyPlayerbotOverlay(runtime);assert.equal(fs.readFileSync(save,'utf8'),'exact private save fixture');
        if(receipt==='c23abb4'){
            const inv='src/engine/script/handlers/InvOps.ts';fs.appendFileSync(path.join(runtime,'engine',inv),'\n// unknown native inventory edit\n');
            assert.throws(()=>applyPlayerbotOverlay(runtime),/Unexpected staged source/);fs.writeFileSync(path.join(runtime,'engine',inv),overlaySources[inv].patched);
        }
        fs.appendFileSync(npc,'\n// unknown NPC change\n');assert.throws(()=>applyPlayerbotOverlay(runtime),/Unexpected staged source/);
    }finally{fs.rmSync(runtime,{recursive:true});}
});
