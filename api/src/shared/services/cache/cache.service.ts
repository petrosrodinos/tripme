import { Inject, Injectable } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';

@Injectable()
export class CacheService {
    private readonly inflight = new Map<string, Promise<unknown>>();

    constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

    async set<T>(key: string, value: T, ttlMs?: number): Promise<void> {
        await this.cache.set(key, value, ttlMs);
    }

    async get<T>(key: string): Promise<T | undefined> {
        return (await this.cache.get<T>(key)) ?? undefined;
    }

    async delete(key: string): Promise<void> {
        await this.cache.del(key);
    }

    /**
     * Returns the cached value or computes it once; concurrent callers for the same key share one
     * computation. `onHit` lets callers count cache hits.
     */
    async wrap<T>(key: string, ttlMs: number, compute: () => Promise<T>, onHit?: () => void): Promise<T> {
        const cached = await this.get<T>(key);
        if (cached !== undefined) {
            onHit?.();
            return cached;
        }
        const existing = this.inflight.get(key) as Promise<T> | undefined;
        if (existing) return existing;
        const promise = (async () => {
            try {
                const value = await compute();
                if (value !== undefined) await this.set(key, value, ttlMs);
                return value;
            } finally {
                this.inflight.delete(key);
            }
        })();
        this.inflight.set(key, promise);
        return promise;
    }
}
