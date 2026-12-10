import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { isRetryable, sleep } from '@/shared/utils/http/http.utils';
import { IntegrationBudgetEnv, IntegrationName, Integrations } from './observability.constants';
import { BudgetExhaustedError, IntegrationUnavailableError } from './observability.errors';

export interface TrackOptions<T> {
    timeoutMs?: number;
    retries?: number;
    /** Skip the daily budget check (e.g. admin-triggered calls still count but are not blocked). */
    skipBudget?: boolean;
    /** Extract tokens used from the result, for AI calls. */
    tokens?: (result: T) => number;
    signal?: AbortSignal;
}

interface Bucket {
    integration: string;
    sku: string;
    date: string;
    calls: number;
    errors: number;
    cacheHits: number;
    tokens: number;
    samples: number[];
    totalMs: number;
    lastSuccessAt?: Date;
    lastErrorAt?: Date;
    lastError?: string;
    // deltas since last flush
    dCalls: number;
    dErrors: number;
    dCacheHits: number;
    dTokens: number;
    dirty: boolean;
}

interface Breaker {
    failures: number;
    openedUntil: number;
}

const MAX_SAMPLES = 500;
const BREAKER_THRESHOLD = 5;
const BREAKER_COOLDOWN_MS = 30_000;

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Wraps every external call with a timeout, retries with exponential backoff, a circuit breaker and a
 * daily budget, and aggregates call/error/latency/token stats into IntegrationCallLog (spec §6, §3.16).
 */
@Injectable()
export class IntegrationCallService implements OnModuleInit, OnApplicationShutdown {
    private readonly logger = new Logger(IntegrationCallService.name);
    private readonly buckets = new Map<string, Bucket>();
    private readonly breakers = new Map<string, Breaker>();
    private readonly dailyCalls = new Map<string, number>(); // `${integration}|${date}`

    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {}

    async onModuleInit() {
        // Seed today's counts so budgets survive restarts.
        try {
            const rows = await this.prisma.integrationCallLog.findMany({ where: { date: new Date(today()) } });
            for (const r of rows) {
                const key = `${r.integration}|${today()}`;
                this.dailyCalls.set(key, (this.dailyCalls.get(key) ?? 0) + r.call_count);
            }
        } catch (e) {
            this.logger.warn(`Could not seed integration budgets: ${(e as Error).message}`);
        }
    }

    async onApplicationShutdown() {
        await this.flush();
    }

    budgetFor(integration: IntegrationName): number {
        const env = IntegrationBudgetEnv[integration];
        return env ? Number(this.config.get(env) ?? 0) : 0;
    }

    callsToday(integration: IntegrationName): number {
        return this.dailyCalls.get(`${integration}|${today()}`) ?? 0;
    }

    isBudgetExhausted(integration: IntegrationName): boolean {
        const budget = this.budgetFor(integration);
        return budget > 0 && this.callsToday(integration) >= budget;
    }

    isCircuitOpen(integration: IntegrationName): boolean {
        const b = this.breakers.get(integration);
        return !!b && b.openedUntil > Date.now();
    }

    /** True when calls to the integration would currently be refused. */
    isAvailable(integration: IntegrationName): boolean {
        return !this.isCircuitOpen(integration) && !this.isBudgetExhausted(integration);
    }

    async track<T>(integration: IntegrationName, sku: string, fn: (signal: AbortSignal) => Promise<T>, opts: TrackOptions<T> = {}): Promise<T> {
        if (this.isCircuitOpen(integration)) throw new IntegrationUnavailableError(integration);
        if (!opts.skipBudget && this.isBudgetExhausted(integration)) throw new BudgetExhaustedError(integration);

        const retries = opts.retries ?? 2;
        const timeoutMs = opts.timeoutMs ?? 8000;
        let attempt = 0;
        let lastError: unknown;

        while (attempt <= retries) {
            const started = Date.now();
            const signals = [AbortSignal.timeout(timeoutMs), opts.signal].filter(Boolean) as AbortSignal[];
            const signal = signals.length > 1 ? AbortSignal.any(signals) : signals[0];
            this.countCall(integration);
            try {
                const result = await fn(signal);
                this.record(integration, sku, Date.now() - started, null, opts.tokens ? safeTokens(opts.tokens, result) : 0);
                this.breakerSuccess(integration);
                return result;
            } catch (error) {
                lastError = error;
                const cancelledByCaller = opts.signal?.aborted;
                this.record(integration, sku, Date.now() - started, cancelledByCaller ? null : error, 0);
                if (cancelledByCaller) throw error;
                this.breakerFailure(integration);
                if (attempt >= retries || !isRetryable(error) || this.isCircuitOpen(integration)) break;
                await sleep(Math.min(4000, 300 * 2 ** attempt + Math.random() * 200));
                attempt++;
            }
        }
        throw lastError;
    }

    recordCacheHit(integration: IntegrationName | string, sku = '') {
        const b = this.bucket(integration, sku);
        b.cacheHits++;
        b.dCacheHits++;
        b.dirty = true;
    }

    /** Adds tokens to an integration's stats without counting a call (streamed AI responses). */
    recordTokens(integration: IntegrationName, sku: string, tokens: number) {
        const b = this.bucket(integration, sku);
        b.tokens += tokens;
        b.dTokens += tokens;
        b.dirty = true;
    }

    /** Records an externally-timed call (e.g. a streamed AI response measured by the caller). */
    recordCall(integration: IntegrationName, sku: string, durationMs: number, error: unknown | null, tokens = 0) {
        this.countCall(integration);
        this.record(integration, sku, durationMs, error, tokens);
        if (error) this.breakerFailure(integration);
        else this.breakerSuccess(integration);
    }

    /** Live state for the admin health screen. */
    getLiveState() {
        const integrations = Object.values(Integrations);
        return integrations.map((name) => {
            const b = this.breakers.get(name);
            return {
                integration: name,
                circuit_open: this.isCircuitOpen(name),
                consecutive_failures: b?.failures ?? 0,
                calls_today: this.callsToday(name),
                budget: this.budgetFor(name),
                budget_exhausted: this.isBudgetExhausted(name),
            };
        });
    }

    private countCall(integration: string) {
        const key = `${integration}|${today()}`;
        this.dailyCalls.set(key, (this.dailyCalls.get(key) ?? 0) + 1);
    }

    private bucket(integration: string, sku: string): Bucket {
        const date = today();
        const key = `${integration}|${sku}|${date}`;
        let b = this.buckets.get(key);
        if (!b) {
            b = { integration, sku, date, calls: 0, errors: 0, cacheHits: 0, tokens: 0, samples: [], totalMs: 0, dCalls: 0, dErrors: 0, dCacheHits: 0, dTokens: 0, dirty: false };
            this.buckets.set(key, b);
        }
        return b;
    }

    private record(integration: string, sku: string, ms: number, error: unknown | null, tokens: number) {
        const b = this.bucket(integration, sku);
        b.calls++;
        b.dCalls++;
        b.totalMs += ms;
        if (b.samples.length < MAX_SAMPLES) b.samples.push(ms);
        else b.samples[Math.floor(Math.random() * MAX_SAMPLES)] = ms;
        b.tokens += tokens;
        b.dTokens += tokens;
        if (error) {
            b.errors++;
            b.dErrors++;
            b.lastErrorAt = new Date();
            b.lastError = String((error as Error)?.message ?? error).slice(0, 500);
            this.logger.warn(`${integration}/${sku} failed in ${ms}ms: ${b.lastError}`);
        } else {
            b.lastSuccessAt = new Date();
        }
        b.dirty = true;
    }

    private breakerSuccess(integration: string) {
        this.breakers.set(integration, { failures: 0, openedUntil: 0 });
    }

    private breakerFailure(integration: string) {
        const b = this.breakers.get(integration) ?? { failures: 0, openedUntil: 0 };
        b.failures++;
        if (b.failures >= BREAKER_THRESHOLD) {
            b.openedUntil = Date.now() + BREAKER_COOLDOWN_MS;
            this.logger.error(`Circuit opened for ${integration} after ${b.failures} consecutive failures`);
        }
        this.breakers.set(integration, b);
    }

    @Interval(30_000)
    async flush() {
        const dirty = [...this.buckets.entries()].filter(([, b]) => b.dirty);
        for (const [key, b] of dirty) {
            const sorted = [...b.samples].sort((x, y) => x - y);
            const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
            const avg = b.calls ? Math.round(b.totalMs / b.calls) : 0;
            const delta = { calls: b.dCalls, errors: b.dErrors, hits: b.dCacheHits, tokens: b.dTokens };
            b.dCalls = b.dErrors = b.dCacheHits = b.dTokens = 0;
            b.dirty = false;
            try {
                await this.prisma.integrationCallLog.upsert({
                    where: { integration_sku_date: { integration: b.integration, sku: b.sku, date: new Date(b.date) } },
                    create: {
                        integration: b.integration,
                        sku: b.sku,
                        date: new Date(b.date),
                        call_count: delta.calls,
                        error_count: delta.errors,
                        cache_hits: delta.hits,
                        tokens: delta.tokens,
                        p95_ms: p95,
                        avg_ms: avg,
                        last_success_at: b.lastSuccessAt,
                        last_error_at: b.lastErrorAt,
                        last_error: b.lastError,
                    },
                    update: {
                        call_count: { increment: delta.calls },
                        error_count: { increment: delta.errors },
                        cache_hits: { increment: delta.hits },
                        tokens: { increment: delta.tokens },
                        p95_ms: p95,
                        avg_ms: avg,
                        ...(b.lastSuccessAt ? { last_success_at: b.lastSuccessAt } : {}),
                        ...(b.lastErrorAt ? { last_error_at: b.lastErrorAt, last_error: b.lastError } : {}),
                    },
                });
            } catch (e) {
                // Put the deltas back so they are not lost.
                b.dCalls += delta.calls;
                b.dErrors += delta.errors;
                b.dCacheHits += delta.hits;
                b.dTokens += delta.tokens;
                b.dirty = true;
                this.logger.warn(`Failed to flush integration stats: ${(e as Error).message}`);
            }
            if (b.date !== today() && !b.dirty) this.buckets.delete(key);
        }
    }
}

function safeTokens<T>(fn: (r: T) => number, r: T): number {
    try {
        return fn(r) || 0;
    } catch {
        return 0;
    }
}
