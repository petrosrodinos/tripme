import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';

export const AuditActions = {
    AUTH_REGISTER: 'auth.register',
    AUTH_LOGIN: 'auth.login',
    AUTH_LOGIN_FAILED: 'auth.login_failed',
    AUTH_LOGOUT: 'auth.logout',
    AUTH_PASSWORD_RESET_REQUESTED: 'auth.password_reset_requested',
    AUTH_PASSWORD_RESET: 'auth.password_reset',
    AUTH_PASSWORD_CHANGED: 'auth.password_changed',
    AUTH_EMAIL_CHANGED: 'auth.email_changed',
    ACCOUNT_DELETED: 'account.deleted',
    CONVERSATIONS_DELETED_ALL: 'conversations.deleted_all',
    LIST_DELETED: 'list.deleted',
    ADMIN_SUMMARY_REGENERATED: 'admin.summary_regenerated',
    ADMIN_SUMMARY_DELETED: 'admin.summary_deleted',
    ADMIN_JOB_RETRIED: 'admin.job_retried',
    ADMIN_ROLE_GRANTED: 'admin.role_granted',
} as const;

export interface AuditEntry {
    action: string;
    actorId?: string | null;
    targetType?: string;
    targetId?: string;
    metadata?: Record<string, unknown>;
    ip?: string | null;
}

@Injectable()
export class AuditService {
    private readonly logger = new Logger(AuditService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {}

    /** Fire-and-forget: audit failures never break the request. IPs are stored hashed. */
    log(entry: AuditEntry) {
        setImmediate(async () => {
            try {
                await this.prisma.auditLog.create({
                    data: {
                        action: entry.action,
                        actor_uuid: entry.actorId ?? null,
                        target_type: entry.targetType,
                        target_id: entry.targetId,
                        metadata: (entry.metadata ?? {}) as Prisma.InputJsonValue,
                        ip_hash: entry.ip ? this.hashIp(entry.ip) : null,
                    },
                });
            } catch (e) {
                this.logger.warn(`Audit log failed for ${entry.action}: ${(e as Error).message}`);
            }
        });
    }

    private hashIp(ip: string) {
        return createHash('sha256')
            .update(`${this.config.get('JWT_SECRET')}:${ip}`)
            .digest('hex')
            .slice(0, 32);
    }
}
