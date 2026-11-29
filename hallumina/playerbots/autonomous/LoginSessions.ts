import assert from 'node:assert/strict';
import { db, toDbDate } from '#/db/query.js';
import { PlayerLoading } from '#/engine/entity/PlayerLoading.js';
import Packet from '#/io/Packet.js';
import Environment from '#/util/Environment.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import { durableSave, pilotEnabled, registeredBot, uuid } from './Accounts.js';

type Message = { type: string; username?: string; headlessId?: string; headlessSession?: string; socket?: string; nodeId: number; profile: string; save?: string; replyTo?: string };
type Socket = { send(data: string): void };
type Lease = { token: string; nodeId: number; profile: string };

// Lives in the native login service, not a sidecar that edits account_login.
export class HeadlessSessions {
    private leases = new Map<string, Lease>();
    private completed = new Map<string, string>();
    private queues = new Map<string, Promise<void>>();
    private startup: Promise<void> = Promise.resolve();
    private definitionsLoaded = false;

    async serial(message: Message, operation: () => Promise<void>) {
        if (!pilotEnabled()) return operation();
        if (message.type === 'world_startup') {
            this.startup = this.startup.then(operation); return this.startup;
        }
        const key = message.username ?? '';
        const previous = this.queues.get(key) ?? Promise.resolve();
        const next = previous.catch(() => {}).then(() => this.startup).then(operation);
        this.queues.set(key, next);
        try { await next; } finally { if (this.queues.get(key) === next) this.queues.delete(key); }
    }

    loginAllowed(message: Message, account: { id: number; username: string; staffmodlevel: number } | undefined): boolean {
        if (this.leases.has(message.username!)) return false; // includes human reconnects and pending saves
        if (!message.headlessId) return true;
        try {
            const identity = registeredBot(message.headlessId);
            return Boolean(account && uuid(message.socket) && identity.username === message.username && identity.account_id === account.id && account.staffmodlevel === 0 && message.profile === 'main' && message.nodeId === Environment.node.id);
        } catch { return false; }
    }

    acquired(message: Message) {
        if (message.headlessId) this.leases.set(message.username!, { token: message.socket!, nodeId: message.nodeId, profile: message.profile });
    }

    async handle(message: Message, socket: Socket): Promise<boolean> {
        const reply = (response: number) => socket.send(JSON.stringify({ replyTo: message.replyTo, response }));
        if (message.type === 'headless_ready') { reply(pilotEnabled() ? 0 : 7); return true; }
        const token = message.headlessSession;
        if (message.type === 'player_force_logout' && this.leases.has(message.username!)) return true;
        if (!token) return false;
        // No un-tokened or stale-token save may overwrite an active headless lease.
        if (!['player_logout', 'player_autosave', 'headless_abort'].includes(message.type)) { reply(7); return true; }
        const username = message.username!;
        if (this.completed.get(token) === username) { reply(0); return true; }
        const lease = this.leases.get(username);
        if (!lease) {
            // Abort after failed/no-response activation: nothing was acquired on this service.
            reply(message.type === 'headless_abort' ? 0 : 7); return true;
        }
        if (lease.token !== token || lease.nodeId !== message.nodeId || lease.profile !== message.profile) { reply(7); return true; }
        try {
            if (message.type !== 'headless_abort') {
                if (!this.definitionsLoaded) { VarPlayerType.load('data/pack'); this.definitionsLoaded = true; }
                const raw = Buffer.from(message.save!, 'base64');
                assert(PlayerLoading.verify(new Packet(raw)), 'invalid_save');
                // Native parser and playtime guard are also used by ordinary persistence.
                const { readNativeSave } = await import('./Accounts.js');
                const old = PlayerLoading.load(username, new Packet(readNativeSave(username)), null);
                const packet = new Packet(raw), player = PlayerLoading.load(username, packet, null);
                assert.equal(packet.pos, raw.length - 4, 'lossy_save');
                assert(Buffer.from(player.save()).equals(raw) && player.playtime >= old.playtime, 'save_progress_would_regress');
                durableSave(username, raw, token);
                if (message.type === 'player_autosave') return true;
            }
            const account = await db.selectFrom('account').select('id').where('username', '=', username).executeTakeFirstOrThrow();
            await db.updateTable('account_login').set({ logged_in: 0, login_time: null, logged_out: message.nodeId, logout_time: toDbDate(new Date()) })
                .where('account_id', '=', account.id).where('profile', '=', message.profile).where('logged_in', '=', message.nodeId).executeTakeFirstOrThrow();
            this.leases.delete(username); this.completed.set(token, username);
            if (this.completed.size > 256) this.completed.delete(this.completed.keys().next().value!);
            reply(0);
        } catch {
            // Keep ownership; World retains the exact save buffer and retries. No false success.
            console.error(JSON.stringify({ component: 'playerbot-login', event: 'save_or_release_failed', username })); reply(7);
        }
        return true;
    }

    blocksUntokenedSave(message: Message) {
        return this.leases.has(message.username!) && !message.headlessSession && ['player_logout', 'player_autosave'].includes(message.type);
    }
}
