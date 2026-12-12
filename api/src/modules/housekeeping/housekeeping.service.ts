import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { Limits } from '@/shared/config/limits/limits.config';

const AUDIT_RETENTION_DAYS = 365;
const STALE_STREAM_MS = 5 * 60_000;

/** Periodic cleanup (§6.4): sessions, reset tokens, interrupted answers, old audit entries. */
@Injectable()
export class HousekeepingService {
    private readonly logger = new Logger(HousekeepingService.name);

    constructor(private readonly prisma: PrismaService) {}

    /** Answers left STREAMING by a crash/restart become retryable failures. */
    @Cron(CronExpression.EVERY_5_MINUTES)
    async failStaleStreams() {
        const res = await this.prisma.placeConversationMessage.updateMany({
            where: { status: 'STREAMING', created_at: { lt: new Date(Date.now() - STALE_STREAM_MS) } },
            data: { status: 'FAILED' },
        });
        if (res.count) this.logger.warn(`Marked ${res.count} interrupted answer(s) as failed`);
    }

    @Cron(CronExpression.EVERY_DAY_AT_3AM)
    async purgeTokens() {
        const now = new Date();
        const [refresh, resets] = await Promise.all([
            this.prisma.refreshToken.deleteMany({ where: { OR: [{ expires_at: { lt: now } }, { revoked_at: { lt: new Date(now.getTime() - 7 * 86_400_000) } }] } }),
            this.prisma.passwordResetToken.deleteMany({ where: { expires_at: { lt: now } } }),
        ]);
        const audit = await this.prisma.auditLog.deleteMany({ where: { created_at: { lt: new Date(now.getTime() - AUDIT_RETENTION_DAYS * 86_400_000) } } });
        this.logger.log(`Housekeeping: ${refresh.count} refresh token(s), ${resets.count} reset token(s), ${audit.count} audit entr(ies) purged`);
    }

    /** Group invites past their expiry stop being pending; old last-known positions are deleted. */
    @Cron(CronExpression.EVERY_HOUR)
    async purgeGroupData() {
        const now = new Date();
        const [invites, locations] = await Promise.all([
            this.prisma.groupInvite.updateMany({ where: { status: 'PENDING', expires_at: { lt: now } }, data: { status: 'EXPIRED' } }),
            this.prisma.userLocation.deleteMany({ where: { updated_at: { lt: new Date(now.getTime() - Limits.groups.locationRetentionMs) } } }),
        ]);
        if (invites.count || locations.count) this.logger.log(`Housekeeping: ${invites.count} group invite(s) expired, ${locations.count} stale location(s) deleted`);
    }
}
