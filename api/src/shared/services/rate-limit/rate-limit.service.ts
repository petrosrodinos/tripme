import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { ErrorCodes } from '@/shared/config/error-codes';

export const TOO_FAST_MESSAGE = "You're going a bit fast — try again in a minute.";

export class TooManyRequestsError extends HttpException {
    constructor(message = TOO_FAST_MESSAGE, retryAfterSeconds?: number) {
        super({ message, code: ErrorCodes.RateLimit.TOO_MANY_REQUESTS, retry_after: retryAfterSeconds }, HttpStatus.TOO_MANY_REQUESTS);
    }
}

/**
 * In-memory fixed-window counters for limits that @nestjs/throttler cannot express
 * (e.g. "summary generation, cache misses only", "per email" auth limits).
 */
@Injectable()
export class RateLimitService {
    private readonly windows = new Map<string, { count: number; resetAt: number }>();

    /** Returns false when the limit would be passed (and does not count the attempt). `cost` counts one call as several (bulk requests). */
    tryConsume(key: string, limit: number, windowMs: number, cost = 1): boolean {
        const now = Date.now();
        const w = this.windows.get(key);
        if (!w || w.resetAt <= now) {
            if (cost > limit) return false;
            this.windows.set(key, { count: cost, resetAt: now + windowMs });
            return true;
        }
        if (w.count + cost > limit) return false;
        w.count += cost;
        return true;
    }

    consume(key: string, limit: number, windowMs: number, message?: string, cost = 1) {
        if (!this.tryConsume(key, limit, windowMs, cost)) {
            const w = this.windows.get(key);
            throw new TooManyRequestsError(message, w ? Math.ceil((w.resetAt - Date.now()) / 1000) : undefined);
        }
    }

    remaining(key: string, limit: number): number {
        const w = this.windows.get(key);
        if (!w || w.resetAt <= Date.now()) return limit;
        return Math.max(0, limit - w.count);
    }

    @Interval(5 * 60 * 1000)
    cleanup() {
        const now = Date.now();
        for (const [k, w] of this.windows) if (w.resetAt <= now) this.windows.delete(k);
    }
}
