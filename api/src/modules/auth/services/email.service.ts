import { ConfigService } from '@nestjs/config';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as bcrypt from 'bcrypt';
import { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditActions, AuditService } from '@/core/audit/audit.service';
import { RateLimitService } from '@/shared/services/rate-limit/rate-limit.service';
import { DEFAULT_LIST_NAME } from '@/modules/lists/lists.constants';
import { UserEvents, type UserPhoneSetEvent, type UserRegisteredEvent } from '@/modules/users/users.events';
import { ErrorCodes } from '@/shared/config/error-codes';
import { isPhoneConflict } from '@/shared/utils/phone/phone.utils';
import { RegisterEmailDto } from '../dto/register-email.dto';
import { LoginEmailDto } from '../dto/login-email.dto';
import { TokenService } from './token.service';
import { AuthRoles } from '../interfaces/auth.interface';
import type { RequestMeta } from '../interfaces/auth.interface';

const LOGIN_FAILS_PER_EMAIL = 10;
const LOGIN_FAIL_WINDOW_MS = 15 * 60 * 1000;

@Injectable()
export class EmailAuthService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly tokens: TokenService,
        private readonly audit: AuditService,
        private readonly rateLimit: RateLimitService,
        private readonly config: ConfigService,
        private readonly events: EventEmitter2,
    ) {}

    /** Accounts listed in ADMIN_EMAILS get the ADMIN role (bootstrap for operators). */
    private isAdminEmail(email: string): boolean {
        const list = (this.config.get<string>('ADMIN_EMAILS') ?? '')
            .split(',')
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean);
        return list.includes(email.toLowerCase());
    }

    /** Creates the user, their preferences and the default "Favorites" list in one transaction. */
    async register(dto: RegisterEmailDto, meta: RequestMeta) {
        const hashedPassword = await bcrypt.hash(dto.password, 10);
        let user;
        try {
            user = await this.prisma.$transaction(async (tx) => {
                const created = await tx.user.create({
                    data: {
                        email: dto.email,
                        password: hashedPassword,
                        role: this.isAdminEmail(dto.email) ? AuthRoles.ADMIN : AuthRoles.USER,
                        display_name: dto.display_name?.trim() || null,
                        phone: dto.phone || null,
                    },
                });
                await tx.userPreference.create({ data: { user_uuid: created.id } });
                await tx.placeList.create({ data: { user_uuid: created.id, name: DEFAULT_LIST_NAME, is_default: true, position: 0 } });
                return created;
            });
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                if (isPhoneConflict(e)) throw new ConflictException({ message: 'An account with this phone number already exists', code: ErrorCodes.Users.PHONE_TAKEN });
                throw new ConflictException({ message: 'An account with this email already exists', code: 'email_taken' });
            }
            throw e;
        }
        if (user.phone) this.events.emit(UserEvents.PHONE_SET, { userId: user.id, phone: user.phone } satisfies UserPhoneSetEvent);
        // Awaited so an agency invite is accepted before the app opens the console.
        await this.events.emitAsync(UserEvents.REGISTERED, { userId: user.id, email: user.email, agencyInvite: dto.agency_invite } satisfies UserRegisteredEvent);
        this.audit.log({ action: AuditActions.AUTH_REGISTER, actorId: user.id, targetType: 'user', targetId: user.id, ip: meta.ip });
        const issued = await this.tokens.issue(user, meta.userAgent);
        return { ...issued, user: this.publicUser(user) };
    }

    async login(dto: LoginEmailDto, meta: RequestMeta) {
        const key = `login-fail:${dto.email}`;
        if (this.rateLimit.remaining(key, LOGIN_FAILS_PER_EMAIL) === 0) {
            this.rateLimit.consume(key, LOGIN_FAILS_PER_EMAIL, LOGIN_FAIL_WINDOW_MS, 'Too many sign-in attempts. Try again in a few minutes.');
        }
        const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
        const ok = user?.password ? await bcrypt.compare(dto.password, user.password) : false;
        if (!user || !ok) {
            this.rateLimit.tryConsume(key, LOGIN_FAILS_PER_EMAIL, LOGIN_FAIL_WINDOW_MS);
            this.audit.log({ action: AuditActions.AUTH_LOGIN_FAILED, actorId: user?.id, ip: meta.ip });
            throw new UnauthorizedException({ message: 'Invalid email or password', code: 'invalid_credentials' });
        }
        let current = user;
        if (current.role !== AuthRoles.ADMIN && this.isAdminEmail(current.email)) {
            current = await this.prisma.user.update({ where: { id: user.id }, data: { role: AuthRoles.ADMIN } });
            this.audit.log({ action: AuditActions.ADMIN_ROLE_GRANTED, actorId: null, targetType: 'user', targetId: user.id, metadata: { via: 'ADMIN_EMAILS' } });
        }
        this.audit.log({ action: AuditActions.AUTH_LOGIN, actorId: user.id, targetType: 'user', targetId: user.id, ip: meta.ip });
        const issued = await this.tokens.issue(current, meta.userAgent);
        return { ...issued, user: this.publicUser(current) };
    }

    async refresh(refreshToken: string, meta: RequestMeta) {
        const { user, ...issued } = await this.tokens.rotate(refreshToken, meta.userAgent);
        return { ...issued, user: this.publicUser(user) };
    }

    async logout(refreshToken: string, meta: RequestMeta) {
        const userId = await this.tokens.revoke(refreshToken);
        if (userId) this.audit.log({ action: AuditActions.AUTH_LOGOUT, actorId: userId, ip: meta.ip });
        return { message: 'Logged out' };
    }

    publicUser(user: { id: string; email: string; phone: string | null; display_name: string | null; role: string; created_at: Date }) {
        return { id: user.id, email: user.email, phone: user.phone, display_name: user.display_name, role: user.role, created_at: user.created_at };
    }
}
