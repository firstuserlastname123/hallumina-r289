export type RecoveryHistory = {
    windowAt: number;
    attempts: number;
    switches: number;
    confirmed: number;
    pendingActivity?: string;
};

// Observation only. XP and transfer evidence comes from native Players and
// existing controller receipts. Walking and controller updates are excluded.
export class Productivity {
    static readonly windowTicks = 300;
    static readonly failureGraceTicks = 600;
    static readonly inactivityTicks = 1200;
    static readonly recoveryWindowMs = 600_000;
    private activityStartedTick: number;
    private lastProgressTick?: number;
    private lastProgressAt?: number;
    private failures = 0;
    interruptions = 0;
    constructor(tick: number, readonly recovery: RecoveryHistory = { windowAt: 0, attempts: 0, switches: 0, confirmed: 0 }) {
        this.activityStartedTick = tick;
    }
    progress(tick: number, now: number, activity?: string) {
        this.lastProgressTick = tick;
        this.lastProgressAt = now;
        this.failures = 0;
        if (activity && this.recovery.pendingActivity === activity) {
            this.recovery.confirmed++;
            delete this.recovery.pendingActivity;
            return true;
        }
        return false;
    }
    failure(reason: string) {
        if (reason === 'RESOURCE_INTERRUPTED') this.interruptions++;
        if (['RESOURCE_INTERRUPTED','RESOURCE_UNREACHABLE','NATIVE_ACTION_TIMEOUT','NO_SUITABLE_RESOURCE','NO_REACHABLE_RESOURCE','NO_REACHABLE_TREE','NO_LEGAL_TARGET'].includes(reason)) this.failures++;
    }
    exhausted(tick: number) {
        const age = tick - Math.max(this.lastProgressTick ?? this.activityStartedTick, this.activityStartedTick);
        return age >= Productivity.inactivityTicks || age >= Productivity.failureGraceTicks && this.failures >= 3;
    }
    attempt(now: number) {
        if (now - this.recovery.windowAt >= Productivity.recoveryWindowMs) {
            this.recovery.windowAt = now;
            this.recovery.attempts = 0;
        }
        if (this.recovery.attempts >= 2) return false;
        this.recovery.attempts++;
        return true;
    }
    switchActivity(activity: string) {
        this.recovery.switches++;
        this.recovery.pendingActivity = activity;
    }
    beginActivity(tick: number) {
        this.activityStartedTick = tick;
        this.failures = 0;
    }
    snapshot(tick: number) {
        return {
            ticksSinceProgress: this.lastProgressTick === undefined ? null : tick - this.lastProgressTick,
            lastProgressAt: this.lastProgressAt ?? null,
            observationTicks: tick - this.activityStartedTick,
            progressWithinWindow: this.lastProgressTick !== undefined && tick - this.lastProgressTick <= Productivity.windowTicks,
            sustainedInactivity: tick - (this.lastProgressTick ?? this.activityStartedTick) >= Productivity.failureGraceTicks,
            failuresSinceProgress: this.failures,
            resourceInterruptions: this.interruptions,
            recovery: { ...this.recovery }
        };
    }
}
