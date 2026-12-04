import fs from 'node:fs';
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { runtimeInfo, lock, assertStopped, requireBuild } from './runtime-lib.mjs';
import { openStore, preview, provision, list, audit, disable, enable, assertAncestry } from '../hallumina/playerbots/store.mjs';

const usage = 'Usage: playerbots.mjs preview --count N [--seed S] [--archetype TYPE] [--profiles FILE] | create --batch ID --count N [--seed S] [--archetype TYPE] [--profiles FILE] | resume --batch ID | list [--archetype TYPE] [--status enabled|disabled|pending|ready] | audit | disable|enable --id UUID';
let release, store;
try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: Object.fromEntries(['count', 'seed', 'archetype', 'status', 'batch', 'id', 'profiles'].map(name => [name, { type: 'string' }])) });
    const [command] = positionals;
    const allowed = { preview: ['count', 'seed', 'archetype', 'profiles'], create: ['count', 'batch', 'seed', 'archetype', 'profiles'], resume: ['batch'], list: ['archetype', 'status'], audit: [], disable: ['id'], enable: ['id'] };
    assert(positionals.length === 1 && Object.hasOwn(allowed, command), usage);
    assert(Object.keys(values).every(name => allowed[command].includes(name)), usage);
    const { profiles, ...options } = values;
    if (profiles !== undefined) options.diverse = JSON.parse(fs.readFileSync(profiles, 'utf8'));
    if (options.count !== undefined) { assert(/^[1-9][0-9]{0,3}$/.test(options.count), 'Count must be an integer from 1 to 1000.'); options.count = Number(options.count); assert(options.count <= 1000); }
    if (command === 'create') assert(options.count && options.batch, usage);
    if (command === 'resume') assert(options.batch, usage);
    if (['disable', 'enable'].includes(command)) assert(options.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(options.id), 'Supply a valid playerbot UUID.');
    assertAncestry(process.env.HALLUMINA_RUNTIME_DIR);
    const info = runtimeInfo();
    release = lock(info.runtime);
    await assertStopped(info.config);
    requireBuild(info.engine);
    store = openStore(info, { write: ['create', 'resume', 'disable', 'enable'].includes(command), create: ['create', 'resume'].includes(command) });
    let result;
    if (['create', 'resume'].includes(command)) {
        result = await provision(store, { ...options, resume: command === 'resume', progress: ({ processed, total }) => { if (processed % 25 === 0 || processed === total) console.error(`Playerbots: processed ${processed}/${total}`); } });
        if (result.failed) process.exitCode = 1;
    } else if (command === 'preview') result = preview(store, options);
    else if (command === 'list') result = list(store, options);
    else if (command === 'disable') result = disable(store, options.id);
    else if (command === 'enable') result = enable(store, options.id);
    else { result = audit(store); if (!result.ok) process.exitCode = 1; }
    console.log(JSON.stringify(result, null, 2));
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { store?.close(); release?.(); }
