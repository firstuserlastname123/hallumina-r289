import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type Player from '#/engine/entity/Player.js';
import { PlayerLoading } from '#/engine/entity/PlayerLoading.js';
import Packet from '#/io/Packet.js';
import { pilotEnabled, requirePilot, uuid } from './Accounts.js';
import { Wander, inPilotArea, type BehaviorController } from './Behavior.js';

type NativeWorld = typeof import('#/engine/World.js').default;
type Phase = 'ACTIVATING' | 'IDLE' | 'WANDERING' | 'DEACTIVATING';
type Session = { id: string; token: string; username: string; phase: Phase; player?: Player; controller?: BehaviorController; desired: boolean; leaseTick: number; requestedAt: number; abortAt: number; aborting: boolean; progressTick: number; lastPosition: string; loginReceived: boolean; abortAttempts: number; retryAt: number; recovery: string | null; };
type Response = { type?: string; id?: string; token?: string; username?: string; reply?: number; reason?: string; success?: boolean; headlessSession?: string; save?: Uint8Array | null; staffmodlevel?: number; members?: boolean; muted_until?: string; messageCount?: number; };

export class PlayerbotRuntime {
    private session: Session | null = null;
    private ready = false;
    private world?: NativeWorld;
    private ticks = 0;
    private lastSummary = 0;
    private lastSummaryTime = Date.now();
    private metrics = { successfulActivations: 0, failedActivations: 0, movementAttempts: 0, movementFailures: 0, completedMoves: 0, completedLogouts: 0, failedSaves: 0, controllerErrors: 0, controllerMs: 0, maxControllerMs: 0, maxWorldTickMs: 0, stateTicks: {} as Record<string, number> };
    constructor(private now: () => number = Date.now) {}

    start(world: NativeWorld) {
        if (!pilotEnabled()) return;
        requirePilot(); this.world = world;
        const runtime = path.dirname(process.cwd()), socketPath = path.join(runtime, 'playerbot-control.sock');
        assert(!fs.existsSync(socketPath), 'Control socket exists; verify old processes stopped before removing it.');
        const server = net.createServer(socket => {
            let buffer = '', handled = false;
            socket.setTimeout(5000, () => socket.destroy());
            socket.on('error', () => {});
            socket.on('data', data => {
                if (handled) return;
                buffer += data.toString('utf8');
                if (buffer.length > 4096) { socket.destroy(); return; }
                if (!buffer.includes('\n')) return;
                handled = true;
                try { socket.end(JSON.stringify(this.control(JSON.parse(buffer))) + '\n'); }
                catch (error) { socket.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : 'control_failed' }) + '\n'); }
            });
        });
        server.on('error', () => { this.event('control_error'); this.stop('control_error'); });
        server.listen({ path: socketPath }, () => { fs.chmodSync(socketPath, 0o600); this.event('pilot_control_ready'); });
        process.once('exit', () => { try { fs.unlinkSync(socketPath); } catch { /* no socket after failed listen */ } });
    }

    private control(request: { command?: string; id?: string }) {
        const world = this.world!;
        assert(Object.keys(request).every(key => ['command', 'id'].includes(key)), 'invalid_control_fields');
        if (request.command === 'status') return { ok: true, ...this.status() };
        if (request.command === 'deactivate') { this.stop('administrator'); return { ok: true, ...this.status() }; }
        assert.equal(request.command, 'activate', 'unknown_control_command');
        assert(uuid(request.id), 'invalid_identity'); assert(this.ready, 'login_service_not_ready');
        assert(!world.shutdownSoon, 'world_shutting_down'); assert(!this.session, 'pilot_capacity_reserved');
        this.session = { id: request.id, token: randomUUID(), username: '', phase: 'ACTIVATING', desired: true, leaseTick: world.currentTick + 10, requestedAt: this.now(), abortAt: 0, aborting: false, progressTick: world.currentTick, lastPosition: '', loginReceived: false, abortAttempts: 0, retryAt: 0, recovery: null };
        this.event('activation_requested');
        world.headlessRequest({ type: 'headless_login', id: this.session.id, token: this.session.token });
        return { ok: true, ...this.status() };
    }

    status() {
        const s = this.session;
        return { enabled: pilotEnabled(), ready: this.ready, tick: this.world?.currentTick ?? 0,
            active: s?.player?.isActive ? 1 : 0, pendingActivation: s?.phase === 'ACTIVATING' ? 1 : 0,
            pendingDeactivation: s?.phase === 'DEACTIVATING' ? 1 : 0, state: s?.phase ?? 'OFFLINE',
            id: s?.id ?? null, username: s?.username ?? null, slot: s?.player?.slot ?? null,
            location: s?.player ? { x: s.player.x, z: s.player.z, level: s.player.level } : null,
            ownershipUnresolved: Boolean(s?.aborting), recovery: s?.recovery ?? null,
            cancellationAttempts: s?.abortAttempts ?? 0, nextCancellationRetryAt: s?.retryAt ?? null, metrics: this.metrics };
    }

    private event(event: string, extra: Record<string, unknown> = {}) {
        const s = this.session;
        console.log(JSON.stringify({ component: 'playerbot-runtime', event, id: s?.id, username: s?.username || undefined, tick: this.world?.currentTick ?? 0, state: s?.phase ?? 'OFFLINE', ...extra }));
    }

    tick(world: NativeWorld) {
        if (!pilotEnabled()) return;
        this.world = world; this.ticks++;
        this.metrics.maxWorldTickMs = Math.max(this.metrics.maxWorldTickMs, world.lastCycleStats[0]);
        const s = this.session;
        this.metrics.stateTicks[s?.phase ?? 'OFFLINE'] = (this.metrics.stateTicks[s?.phase ?? 'OFFLINE'] ?? 0) + 1;
        if (world.shutdownSoon) this.stop('world_shutdown');
        if (s) {
            if (s.phase === 'ACTIVATING' && this.now() - s.requestedAt > 30_000) { this.metrics.failedActivations++; this.stop('activation_timeout'); }
            if (s.aborting && this.now() >= s.retryAt) this.abort();
            const player = s.player;
            if (player?.isActive && s.desired && !player.loggingOut) {
                const position = `${player.x},${player.z},${player.level}`;
                if (position !== s.lastPosition) { s.lastPosition = position; s.progressTick = world.currentTick; }
                if (world.currentTick - s.progressTick > 100) this.stop('behavior_stalled');
                const started = performance.now();
                try {
                    s.controller!.tick(player, world.currentTick); s.leaseTick = world.currentTick + 10;
                    s.phase = s.controller!.state;
                } catch { this.fail(player); }
                const elapsed = performance.now() - started;
                this.metrics.controllerMs += elapsed; this.metrics.maxControllerMs = Math.max(this.metrics.maxControllerMs, elapsed);
            }
            if (player?.isActive && !s.desired) player.requestLogout = true;
        }
        if (this.ticks - this.lastSummary >= 100 && Date.now() - this.lastSummaryTime >= 60_000) {
            this.lastSummary = this.ticks; this.lastSummaryTime = Date.now(); this.event('pilot_metrics', this.status());
        }
    }

    manages(player: Player) { return this.session?.player === player; }
    token(player: Player) { return this.manages(player) ? this.session!.token : undefined; }
    expired(player: Player, tick: number) { return this.manages(player) && (!this.session!.desired || tick > this.session!.leaseTick); }
    settled() { return !this.session; }

    private stop(reason: string) {
        const s = this.session; if (!s || !s.desired) return;
        this.event('deactivation_requested', { reason }); s.desired = false; s.phase = 'DEACTIVATING';
        s.player?.clearWaypoints();
        if (s.player?.isActive) s.player.requestLogout = true;
        else {
            if (s.player) this.world!.newPlayers.delete(s.player);
            this.abort(); // token cancellation is authoritative even without a username/Player
        }
    }

    fail(player: Player) { if (this.manages(player)) { this.metrics.controllerErrors++; this.event('unexpected_error'); this.stop('controller_or_simulation_error'); } }

    admit(world: NativeWorld, player: Player, available: boolean) {
        if (!this.manages(player)) return true;
        const duplicate = Array.from(world.playerLoop.all()).some(other => other.username === player.username);
        if (!this.session!.desired || world.shutdownSoon || world.logoutRequests.has(player.username) || duplicate || !available) {
            this.metrics.failedActivations++; this.event('admission_refused', { reason: !available ? 'world_full' : 'world_or_session_unavailable' });
            this.session!.desired = false; this.session!.phase = 'DEACTIVATING'; this.abort(); return false;
        }
        return true;
    }

    entered(player: Player) {
        if (!this.manages(player)) return;
        const s = this.session!; s.phase = 'IDLE'; s.leaseTick = this.world!.currentTick + 10;
        s.controller = new Wander((name, extra) => {
            if (name === 'movement_attempt') { this.metrics.movementAttempts++; return; }
            if (name === 'destination_unreachable') { this.metrics.movementFailures++; if (this.metrics.movementFailures % 10 !== 1) return; }
            if (name === 'movement_completed') this.metrics.completedMoves++;
            this.event(name, extra);
        });
        this.metrics.successfulActivations++; this.event('world_entered', { slot: player.slot, x: player.x, z: player.z, level: player.level });
    }

    admissionError(world: NativeWorld, player: Player) {
        this.metrics.failedActivations++; this.event('native_login_trigger_failed');
        this.session!.desired = false; this.session!.phase = 'DEACTIVATING';
        // Registration already allocated a slot. Remove via native cleanup/save, never abort ownership early.
        world.removePlayer(player);
    }

    saveSubmitted(player: Player) {
        if (!this.manages(player)) return;
        this.session!.desired = false; this.session!.phase = 'DEACTIVATING'; this.event('save_submitted');
    }

    onMessage(world: NativeWorld, message: Response): boolean {
        if (message.type === 'headless_ready') { this.ready = Boolean(message.success); return true; }
        const s = this.session;
        if (message.type === 'player_logout') {
            const buffered = message.username ? world.logoutRequests.get(message.username) : undefined;
            if (buffered?.headlessSession && buffered.headlessSession !== message.headlessSession) return true;
            // A delayed acknowledgement from an earlier token must not clear a
            // later headless or human logout buffer in World's native handler.
            if (message.headlessSession && (!s || message.headlessSession !== s.token || message.username !== s.username)) return true;
            if (s && message.username === s.username && message.headlessSession === s.token) {
                if (s.player?.isActive || buffered?.headlessSession !== s.token) return true;
                if (message.success) { this.metrics.completedLogouts++; this.event('logout_acknowledged'); this.finish(); }
                else { this.metrics.failedSaves++; this.event('save_failed_retaining_ownership'); }
            }
            return false; // native code must also clear its logout buffer
        }
        if (!['headless_login', 'headless_abort'].includes(message.type ?? '')) return false;
        if (!s || message.token !== s.token) return true;
        if (message.type === 'headless_abort') {
            if (!s.aborting || s.player?.isActive || (s.username && world.logoutRequests.get(s.username)?.headlessSession === s.token)) return true;
            if (message.success) { this.event('unentered_session_released'); this.finish(); }
            else { s.recovery = 'Restore connectivity to the same authoritative login service; ownership remains unresolved.'; this.event('abort_failed_retaining_reservation'); }
            return true;
        }
        if (s.aborting || !s.desired || s.loginReceived) return true;
        s.loginReceived = true;
        s.username = message.username ?? '';
        if (message.reply !== 0 || !message.save?.length) {
            this.metrics.failedActivations++; this.event('activation_failed', { reply: message.reply, reason: message.reason });
            this.abort(); return true;
        }
        this.event('account_session_acquired');
        try {
            assert.equal(message.staffmodlevel, 0, 'privileged_account');
            const raw = Buffer.from(message.save), packet = new Packet(raw);
            assert(PlayerLoading.verify(new Packet(raw)), 'invalid_save');
            const player = PlayerLoading.load(s.username, packet, null);
            assert(packet.pos === raw.length - 4 && Buffer.from(player.save()).equals(raw), 'lossy_save');
            assert(inPilotArea(player.x, player.z, player.level), 'saved_location_outside_pilot_area');
            s.player = player; player.session = s.token; player.staffModLevel = message.staffmodlevel!;
            player.members = Boolean(message.members); player.muted_until = message.muted_until ? new Date(message.muted_until) : null;
            player.messageCount = message.messageCount ?? 0;
            this.event('native_character_loaded', { x: player.x, z: player.z, level: player.level });
            if (!s.desired || world.shutdownSoon) this.abort(); else world.newPlayers.add(player);
        } catch (error) {
            this.metrics.failedActivations++;
            const reason = error instanceof Error && /^[a-z_]{1,60}$/.test(error.message) ? error.message : 'invalid_native_character';
            this.event('native_load_refused', { reason }); this.abort();
        }
        return true;
    }

    private abort() {
        const s = this.session!;
        if (s.player?.isActive || (s.username && this.world!.logoutRequests.get(s.username)?.headlessSession === s.token)) return;
        if (s.aborting && this.now() < s.retryAt) return;
        s.phase = 'DEACTIVATING'; s.desired = false; s.aborting = true; s.abortAt = this.now(); s.abortAttempts++;
        s.retryAt = this.now() + Math.min(30_000, 1000 * 2 ** Math.min(s.abortAttempts - 1, 5));
        s.recovery = 'Awaiting authoritative token cancellation; restore connectivity to the same login service if replies remain unavailable.';
        this.world!.headlessRequest({ type: 'headless_abort', id: s.id, token: s.token });
    }
    private finish() {
        const player = this.session?.player;
        if (player && !player.isActive) { this.world?.newPlayers.delete(player); player.cleanup(); }
        this.event('playerbot_stopped'); this.session = null;
    }
}

export default new PlayerbotRuntime();
