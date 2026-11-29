import assert from 'node:assert/strict';
import fs from 'node:fs';

export const populationEnabled = () => process.env.HALLUMINA_PLAYERBOT_POPULATION === '1';
export const defaults = {
    initialTarget: 0, activationBatchSize: 5, activationIntervalSeconds: 30,
    maxConcurrentActivations: 2, staggerWithinBatch: true, humanSlotReserve: 50,
    drainBatchSize: 2, maxPendingDeactivations: 4, drainIntervalSeconds: 1, routeBudgetPerTick: 4,
    maxRetries: 2, retryCooldownSeconds: 60, rotationMinutes: 0,
    pauseOnPerformancePressure: true, tickPressureRatio: 0.8, tickRecoveryRatio: 0.5,
    pressureSamples: 10, recoverySeconds: 30, maxRssMiB: 0,
    maxSaveQueueAgeSeconds: 30, maxOperationHistory: 100000,
    regionCapacity: 200, localDensityLimit: 10, localDensityRadius: 4
};
export type PopulationConfig = typeof defaults;
export function configuration(): PopulationConfig {
    if (!populationEnabled()) return { ...defaults };
    const file = 'data/config/playerbot-population.json';
    if (!fs.existsSync(file)) return { ...defaults };
    const stat = fs.lstatSync(file);
    assert(stat.isFile() && stat.nlink === 1, 'unsafe_population_config');
    return validateConfiguration(JSON.parse(fs.readFileSync(file, 'utf8')));
}
export function validateConfiguration(value: Record<string, unknown>): PopulationConfig {
    assert(value && !Array.isArray(value) && typeof value === 'object', 'invalid_population_config');
    const config = { ...defaults };
    for (const [key, entry] of Object.entries(value)) {
        assert(Object.hasOwn(defaults, key), `unknown_population_config_${key}`);
        const name = key as keyof PopulationConfig;
        assert(typeof entry === typeof defaults[name], `invalid_population_config_${key}`);
        if (typeof entry === 'number') assert(Number.isFinite(entry) && entry >= 0, `invalid_population_config_${key}`);
        Object.assign(config, { [key]: entry });
    }
    for (const name of ['initialTarget', 'activationBatchSize', 'maxConcurrentActivations', 'humanSlotReserve', 'drainBatchSize', 'maxPendingDeactivations', 'routeBudgetPerTick', 'maxRetries', 'pressureSamples', 'maxOperationHistory', 'regionCapacity', 'localDensityLimit', 'localDensityRadius'] as const) {
        assert(Number.isSafeInteger(config[name]), `integer_population_config_${name}`);
    }
    assert(config.activationBatchSize > 0 && config.maxConcurrentActivations > 0 && config.drainBatchSize > 0 && config.maxPendingDeactivations > 0 && config.routeBudgetPerTick > 0 && config.pressureSamples >= 2 && config.maxOperationHistory > 0 && config.regionCapacity > 0 && config.localDensityLimit > 0, 'zero_population_budget');
    assert(config.activationIntervalSeconds >= 1 && config.drainIntervalSeconds >= 0.1 && config.retryCooldownSeconds >= 1, 'unsafe_population_interval');
    assert(config.maxOperationHistory > config.maxConcurrentActivations, 'insufficient_token_history');
    assert(config.tickRecoveryRatio < config.tickPressureRatio && config.tickPressureRatio <= 1, 'invalid_pressure_hysteresis');
    return config;
}

// Bounded rolling distributions, with lifetime totals/maxima retained separately.
export class Samples {
    private values: number[] = [];
    private cursor = 0;
    count = 0;
    total = 0;
    max = 0;
    add(value: number) {
        if (!Number.isFinite(value) || value < 0) return;
        this.count++; this.total += value; this.max = Math.max(this.max, value);
        if (this.values.length < 512) this.values.push(value);
        else { this.values[this.cursor] = value; this.cursor = (this.cursor + 1) % 512; }
    }
    window() {
        const values = this.values.length < 512 ? [...this.values] : [...this.values.slice(this.cursor), ...this.values.slice(0, this.cursor)];
        return { first: this.count - values.length, count: this.count, values };
    }
    summary() {
        const sorted = [...this.values].sort((a, b) => a - b);
        const percentile = (p: number) => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] ?? 0;
        return { count: this.count, mean: this.total / (this.count || 1), p95: percentile(0.95), p99: percentile(0.99), max: this.max, window: sorted.length };
    }
}
export class Pressure {
    paused = false;
    reason: string | null = null;
    private bad = 0;
    private healthyAt = 0;
    constructor(private config: PopulationConfig) {}
    observe(tickMs: number, intervalMs: number, rss: number, saveAgeMs: number, now: number) {
        const c = this.config;
        if (!c.pauseOnPerformancePressure) return;
        const reason = tickMs > intervalMs * c.tickPressureRatio ? 'world_tick' : c.maxRssMiB > 0 && rss > c.maxRssMiB * 1048576 ? 'memory' : saveAgeMs > c.maxSaveQueueAgeSeconds * 1000 ? 'save_queue' : null;
        this.bad = reason ? this.bad + 1 : 0;
        if (this.bad >= c.pressureSamples) { this.paused = true; this.reason = reason; }
        const healthy = !reason && tickMs < intervalMs * c.tickRecoveryRatio;
        if (!healthy) this.healthyAt = 0;
        else if (!this.healthyAt) this.healthyAt = now;
        if (this.paused && this.healthyAt && now - this.healthyAt >= c.recoverySeconds * 1000) { this.paused = false; this.reason = null; this.bad = 0; }
    }
}
