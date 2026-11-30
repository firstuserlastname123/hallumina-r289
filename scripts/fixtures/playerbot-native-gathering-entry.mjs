// Use the established login service bootstrap before loading World or test hooks.
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {pathToFileURL} from 'node:url';
import net from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
const {default:environment}=await import(pathToFileURL(`${process.cwd()}/src/util/Environment.ts`));
assert(environment.login.enabled && environment.node.production && !environment.node.debug);
const login=new Worker(new URL('../../hallumina/gameplay-entry.mjs',import.meta.url),{workerData:process.cwd()});
login.on('error',error=>{console.error(error);process.exit(1);});
let ready=false;
for(let attempt=0;attempt<100&&!ready;attempt++){
 ready=await new Promise(resolve=>{const socket=net.createConnection(environment.login.port,'127.0.0.1');socket.on('connect',()=>{socket.destroy();resolve(true);});socket.on('error',()=>resolve(false));});
 if(!ready)await delay(100);
}
assert(ready,'Native login service not ready');
await import('./playerbot-native-gathering.mjs');
await import(pathToFileURL(`${process.cwd()}/src/app.ts`));
