import assert from 'node:assert/strict';
import { configuration } from './Population.js';
import type { DatabaseSync } from 'node:sqlite';
import { toDbDate } from '#/db/query.js';
import { PlayerLoading } from '#/engine/entity/PlayerLoading.js';
import Packet from '#/io/Packet.js';
import Environment from '#/util/Environment.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import { durableSave, pilotEnabled, registeredBot, readNativeSave, ownershipDatabase, uuid } from './Accounts.js';

type Message = { type: string; username?: string; headlessId?: string; headlessSession?: string; socket?: string; nodeId: number; profile: string; save?: string; replyTo?: string };
type Socket = { send(data: string): void };
type Lease = { token: string; username: string; accountId: number; nodeId: number; profile: string; loginTime: string };
type Operation = { token: string; nodeId: number; profile: string; id?: string; username?: string; request?: Message; finished: boolean; canceled: boolean; lease?: Lease; completed?: 'cancel' | 'logout' };

// Process-local token records deliberately survive completion. Expiring a canceled
// token would let a delayed authentication request acquire ownership after its ack.
export class HeadlessSessions {
    private leases = new Map<string, Lease>();
    private operations = new Map<string, Operation>();
    private queues = new Map<string, Promise<void>>();
    private startup: Promise<void> = Promise.resolve();
    private definitionsLoaded = false;
    private historyLimit = configuration().maxOperationHistory;
    constructor(private fault: (stage: string) => void = () => {}) {}

    private context(message: Message, operation: Operation) {
        return message.nodeId === operation.nodeId && message.profile === operation.profile &&
            (!message.headlessId || !operation.id || message.headlessId === operation.id) &&
            (!message.username || !operation.username || message.username === operation.username);
    }

    async serial(message: Message, action: () => Promise<void>) {
        if (!pilotEnabled()) return action();
        if (message.type === 'world_startup') { this.startup = this.startup.then(action); return this.startup; }
        const token = message.type === 'player_login' && message.headlessId ? message.socket : message.headlessSession;
        let operation = token ? this.operations.get(token) : undefined;
        const local = message.nodeId === Environment.node.id && message.profile === 'main';
        // Register or cancel synchronously, before awaiting either the account queue
        // or bcrypt. Cancellation can therefore win even before authentication starts.
        if (token && uuid(token) && local) {
            if (!operation && message.type === 'player_login' && message.headlessId) {
                operation = { token, nodeId: message.nodeId, profile: message.profile, id: message.headlessId, username: message.username, request: message, finished: false, canceled: false };
                this.operations.set(token, operation);
            } else if (message.type === 'headless_abort') {
                if (!operation) {
                    operation = { token, nodeId: message.nodeId, profile: message.profile, id: message.headlessId, finished: true, canceled: true };
                    this.operations.set(token, operation);
                } else if (this.context(message, operation)) operation.canceled = true;
            }
        }
        const key = operation?.username ?? message.username ?? `token:${token ?? ''}`;
        const previous = this.queues.get(key) ?? Promise.resolve();
        const next = previous.catch(() => {}).then(() => this.startup).then(action);
        this.queues.set(key, next);
        try { await next; }
        finally {
            if (operation?.request === message) {
                operation.finished = true;
                // The native message contains the plaintext authentication
                // password. Keep only token/context/outcome after it finishes.
                delete operation.request;
            }
            if (this.queues.get(key) === next) this.queues.delete(key);
        }
    }

    loginAllowed(message: Message, account: { id: number; username: string; staffmodlevel: number } | undefined): boolean {
        if (this.leases.has(message.username!)) return false;
        if (!message.headlessId) return true;
        const operation = this.operations.get(message.socket!);
        if (this.operations.size >= this.historyLimit) return false;
        if (!operation || operation.request !== message || operation.canceled || operation.completed || !this.context(message, operation)) return false;
        try {
            const identity = registeredBot(message.headlessId);
            return Boolean(account && uuid(message.socket) && identity.username === message.username && identity.account_id === account.id && account.staffmodlevel === 0 && message.profile === 'main' && message.nodeId === Environment.node.id);
        } catch { return false; }
    }

    canAcquire(message: Message) {
        if (!message.headlessId) return true;
        const operation = this.operations.get(message.socket!);
        return Boolean(operation && operation.request === message && !operation.canceled && !operation.completed);
    }

    ownershipTime(message: Message, account: { id: number; username: string }) {
        const loginTime = toDbDate(new Date());
        if (message.headlessId) {
            const operation = this.operations.get(message.socket!)!;
            // Protect an uncertain SQL outcome as well as a confirmed acquisition.
            const lease = { token: operation.token, username: account.username, accountId: account.id, nodeId: message.nodeId, profile: message.profile, loginTime };
            operation.lease = lease; this.leases.set(account.username, lease);
        }
        return loginTime;
    }

    private assertOwnership(connection: DatabaseSync, lease: Lease) {
        const account = connection.prepare('SELECT id FROM account WHERE id=? AND username=?').get(lease.accountId, lease.username);
        assert(account, 'account_identity_changed');
        const row = connection.prepare('SELECT logged_in,login_time FROM account_login WHERE account_id=? AND profile=?').get(lease.accountId, lease.profile);
        assert(row && row.logged_in === lease.nodeId && row.login_time === lease.loginTime, 'ownership_row_changed');
        // Native account_login has no token column. Pair its exact stamp with the
        // latest native session token, including replacements in the same second.
        const session = connection.prepare('SELECT uuid,world FROM session WHERE account_id=? AND profile=? ORDER BY rowid DESC LIMIT 1').get(lease.accountId, lease.profile);
        assert(session?.uuid === lease.token && session.world === lease.nodeId, 'session_token_replaced');
    }

    acquired(message: Message) {
        if (!message.headlessId) return;
        const connection = ownershipDatabase(true);
        try { this.assertOwnership(connection.database, this.operations.get(message.socket!)!.lease!); }
        finally { connection.close(); }
    }

    async handle(message: Message, socket: Socket): Promise<boolean> {
        const reply = (response: number) => socket.send(JSON.stringify({ replyTo: message.replyTo, response }));
        if (message.type === 'headless_stats') {
            socket.send(JSON.stringify({ replyTo: message.replyTo, response: 0, stats: this.stats() })); return true;
        }
        if (message.type === 'headless_ready') { reply(pilotEnabled() ? 0 : 7); return true; }
        if (message.type === 'player_force_logout' && this.leases.has(message.username!)) return true;
        const token = message.headlessSession;
        if (!token) return false;
        if (!['player_logout', 'player_autosave', 'headless_abort'].includes(message.type)) { reply(7); return true; }
        const operation = this.operations.get(token);
        if (!pilotEnabled() || !operation || !this.context(message, operation)) { reply(7); return true; }
        if (message.type !== 'headless_abort' && message.username !== operation.username) { reply(7); return true; }
        if (operation.completed) { reply(0); return true; }
        const lease = operation.lease;
        if (!lease) {
            if (message.type === 'headless_abort' && operation.canceled && operation.finished) {
                operation.completed = 'cancel'; reply(0);
            } else reply(7);
            return true;
        }
        if (this.leases.get(lease.username) !== lease) { reply(7); return true; }
        try {
            let raw: Buffer | undefined;
            if (message.type !== 'headless_abort') {
                if (!this.definitionsLoaded) { VarPlayerType.load('data/pack'); this.definitionsLoaded = true; }
                raw = Buffer.from(message.save!, 'base64');
                assert(PlayerLoading.verify(new Packet(raw)), 'invalid_save');
                const old = PlayerLoading.load(lease.username, new Packet(readNativeSave(lease.username)), null);
                const packet = new Packet(raw), player = PlayerLoading.load(lease.username, packet, null);
                assert.equal(packet.pos, raw.length - 4, 'lossy_save');
                assert(Buffer.from(player.save()).equals(raw) && player.playtime >= old.playtime, 'save_progress_would_regress');
            }
            // This strict connection throws on BEGIN/UPDATE/COMMIT failures. Its
            // synchronous write transaction prevents account/session replacement
            // between the ownership check, file publication and verified release.
            const connection = ownershipDatabase();
            try {
                const database = connection.database;
                database.exec('BEGIN IMMEDIATE');
                try {
                    this.assertOwnership(database, lease);
                    if (raw) { this.fault('before_save'); durableSave(lease.username, raw, token); this.fault('after_save'); }
                    if (message.type !== 'player_autosave') {
                        this.fault('before_update');
                        const result = database.prepare('UPDATE account_login SET logged_in=0,login_time=NULL,logged_out=?,logout_time=? WHERE account_id=? AND profile=? AND logged_in=? AND login_time=?')
                            .run(lease.nodeId, toDbDate(new Date()), lease.accountId, lease.profile, lease.nodeId, lease.loginTime);
                        assert.equal(Number(result.changes), 1, 'ownership_release_matched_zero_rows');
                        this.fault('after_update');
                        const released = database.prepare('SELECT logged_in,login_time FROM account_login WHERE account_id=? AND profile=?').get(lease.accountId, lease.profile);
                        assert(released?.logged_in === 0 && released.login_time === null, 'ownership_release_not_confirmed');
                    }
                    connection.validate(); this.fault('before_commit'); database.exec('COMMIT');
                    if (message.type !== 'player_autosave') {
                        operation.completed = message.type === 'headless_abort' ? 'cancel' : 'logout';
                        this.leases.delete(lease.username);
                    }
                } catch (error) {
                    if (database.isTransaction) database.exec('ROLLBACK');
                    throw error;
                }
            } finally { connection.close(); }
            if (message.type === 'player_autosave') return true;
            this.fault('before_ack'); reply(0);
        } catch {
            console.error(JSON.stringify({ component: 'playerbot-login', event: 'save_or_release_failed', username: lease.username })); reply(7);
        }
        return true;
    }

    stats() {
        const operations = Array.from(this.operations.values());
        return { operations: operations.length, pending: operations.filter(op => !op.finished).length, completed: operations.filter(op => op.completed).length, canceled: operations.filter(op => op.canceled).length, leases: this.leases.size, accountQueues: this.queues.size, historyLimit: this.historyLimit };
    }

    blocksUntokenedSave(message: Message) {
        return this.leases.has(message.username!) && !message.headlessSession && ['player_logout', 'player_autosave'].includes(message.type);
    }
}
