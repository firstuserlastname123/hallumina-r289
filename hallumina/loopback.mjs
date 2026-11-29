// Loaded by Node in the game process AND its native worker threads. Upstream
// hard-codes wildcard listeners; confine TCP, HTTP and WS without source patches.
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
    if (typeof args[0] === 'object' && args[0] !== null) {
        if ('path' in args[0]) {
            const runtime = process.env.HALLUMINA_RUNTIME_DIR;
            if ((process.env.HALLUMINA_PLAYERBOT_PILOT !== '1' && process.env.HALLUMINA_PLAYERBOT_POPULATION !== '1') || !runtime || !path.isAbsolute(runtime) ||
                args[0].path !== path.join(runtime, 'playerbot-control.sock') || fs.realpathSync(runtime) !== runtime ||
                (fs.statSync(runtime).mode & 0o077) !== 0) throw new Error('Only the private pilot control socket is allowed.');
            return listen.apply(this, args);
        }
        if (!('port' in args[0])) throw new Error('Hallumina requires TCP loopback listeners.');
        args[0] = { ...args[0], host: '127.0.0.1' };
    } else if (typeof args[0] === 'number') {
        if (typeof args[1] === 'string') args[1] = '127.0.0.1';
        else args.splice(1, 0, '127.0.0.1');
    } else throw new Error('Unsupported listener; refusing a potentially public binding.');
    return listen.apply(this, args);
};
