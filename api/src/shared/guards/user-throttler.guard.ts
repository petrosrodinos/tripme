import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerLimitDetail } from '@nestjs/throttler';
import { decode } from 'jsonwebtoken';
import { TooManyRequestsError } from '@/shared/services/rate-limit/rate-limit.service';

/**
 * Global throttler that limits per user (from the bearer token's subject) and falls back to the IP.
 * The token is only decoded here, not verified: a forged token is rejected by JwtGuard right after,
 * so it cannot be used to spend anyone else's quota.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
    protected async getTracker(req: Record<string, any>): Promise<string> {
        const auth: string | undefined = req.headers?.authorization;
        if (auth?.startsWith('Bearer ')) {
            const payload = decode(auth.slice(7)) as { id?: string } | null;
            if (payload?.id) return `user:${payload.id}`;
        }
        return `ip:${req.ips?.length ? req.ips[0] : req.ip}`;
    }

    protected async throwThrottlingException(_context: ExecutionContext, detail: ThrottlerLimitDetail): Promise<void> {
        throw new TooManyRequestsError(undefined, Math.ceil(detail.timeToBlockExpire ?? detail.ttl / 1000));
    }
}
