import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import type { User } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';

export interface IssuedTokens {
    access_token: string;
    expires_in: number;
    refresh_token: string;
}

@Injectable()
export class TokenService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly jwt: JwtService,
        private readonly config: ConfigService,
    ) {}

    hash(token: string) {
        return createHash('sha256').update(token).digest('hex');
    }

    private async signAccess(user: Pick<User, 'id' | 'role'>) {
        const token = await this.jwt.signAsync(
            { id: user.id, role: user.role },
            { secret: this.config.get('JWT_SECRET'), expiresIn: (this.config.get('ACCESS_TOKEN_TTL') ?? '15m') as any },
        );
        const decoded = this.jwt.decode(token) as { exp: number };
        return { token, exp: decoded.exp };
    }

    /** Issues a new access token and a new refresh token (one row per device session). */
    async issue(user: Pick<User, 'id' | 'role'>, userAgent?: string): Promise<IssuedTokens> {
        const refresh = randomBytes(48).toString('base64url');
        const days = Number(this.config.get('REFRESH_TOKEN_TTL_DAYS') ?? 30);
        await this.prisma.refreshToken.create({
            data: {
                user_uuid: user.id,
                token_hash: this.hash(refresh),
                user_agent: userAgent?.slice(0, 255),
                expires_at: new Date(Date.now() + days * 86_400_000),
            },
        });
        const access = await this.signAccess(user);
        return { access_token: access.token, expires_in: Math.max(0, access.exp - Math.floor(Date.now() / 1000)), refresh_token: refresh };
    }

    /** Rotates a refresh token: the old one is revoked and a new pair is returned. */
    async rotate(refreshToken: string, userAgent?: string): Promise<IssuedTokens & { user: User }> {
        const row = await this.prisma.refreshToken.findUnique({ where: { token_hash: this.hash(refreshToken) }, include: { user: true } });
        if (!row || row.expires_at < new Date()) throw new UnauthorizedException({ message: 'Session expired', code: 'refresh_invalid' });
        if (row.revoked_at) {
            // Reuse of a rotated token: someone may have stolen it. Revoke every session of this user.
            await this.prisma.refreshToken.updateMany({ where: { user_uuid: row.user_uuid, revoked_at: null }, data: { revoked_at: new Date() } });
            throw new UnauthorizedException({ message: 'Session expired', code: 'refresh_reused' });
        }
        const revoked = await this.prisma.refreshToken.updateMany({
            where: { id: row.id, revoked_at: null },
            data: { revoked_at: new Date(), last_used_at: new Date() },
        });
        if (revoked.count !== 1) throw new UnauthorizedException({ message: 'Session expired', code: 'refresh_invalid' });
        const tokens = await this.issue(row.user, userAgent ?? row.user_agent ?? undefined);
        return { ...tokens, user: row.user };
    }

    /** Revokes only this device's session. */
    async revoke(refreshToken: string): Promise<string | null> {
        const row = await this.prisma.refreshToken.findUnique({ where: { token_hash: this.hash(refreshToken) } });
        if (!row) return null;
        await this.prisma.refreshToken.update({ where: { id: row.id }, data: { revoked_at: row.revoked_at ?? new Date() } });
        return row.user_uuid;
    }

    async revokeAllForUser(userId: string, exceptHash?: string) {
        await this.prisma.refreshToken.updateMany({
            where: { user_uuid: userId, revoked_at: null, ...(exceptHash ? { token_hash: { not: exceptHash } } : {}) },
            data: { revoked_at: new Date() },
        });
    }
}
