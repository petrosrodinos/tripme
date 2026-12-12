import { ConflictException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from 'generated/prisma';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditActions, AuditService } from '@/core/audit/audit.service';
import { GcsService } from '@/integrations/storage/gcs/services/gcs.service';
import { GcsFolders } from '@/integrations/storage/gcs/config/gcs-folders.config';
import { PasswordService } from '@/modules/auth/services/password.service';
import { ResendMailService } from '@/integrations/notifications/resend/services/mail.service';
import { EmailConfig } from '@/shared/constants/email';
import { LANGUAGE_CODES } from '@/shared/config/languages/languages.config';
import { ErrorCodes } from '@/shared/config/error-codes';
import { isPhoneConflict } from '@/shared/utils/phone/phone.utils';
import { UserEvents, type UserDeletingEvent, type UserPhoneSetEvent } from './users.events';
import { UpdateMeDto } from './dto/update-me.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@Injectable()
export class UsersService {
    private readonly logger = new Logger(UsersService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly passwords: PasswordService,
        private readonly gcs: GcsService,
        private readonly audit: AuditService,
        private readonly events: EventEmitter2,
        private readonly mail: ResendMailService,
    ) {}

    async getMe(userId: string) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, phone: true, display_name: true, role: true, created_at: true },
        });
        if (!user) throw new NotFoundException('User not found');
        return { ...user, preferences: await this.getPreferences(userId) };
    }

    /**
     * Saves the profile form: name, sign-in email and phone, only the fields sent. A new email takes
     * effect right away; the previous address gets a notice so an unexpected change doesn't go unnoticed.
     */
    async updateMe(userId: string, dto: UpdateMeDto, ip?: string) {
        const current = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
        if (!current) throw new NotFoundException('User not found');
        const data: { display_name?: string | null; phone?: string | null; email?: string } = {};
        if (dto.display_name !== undefined) data.display_name = dto.display_name.trim() || null;
        if (dto.phone !== undefined) data.phone = dto.phone || null;
        const emailChanged = dto.email !== undefined && dto.email !== current.email;
        if (emailChanged) data.email = dto.email;
        try {
            await this.prisma.user.update({ where: { id: userId }, data });
        } catch (e) {
            if (isPhoneConflict(e)) throw new ConflictException({ message: 'Another account already uses this phone number', code: ErrorCodes.Users.PHONE_TAKEN });
            // The only other unique field written here is the email.
            if (emailChanged && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ConflictException({ message: 'Another account already uses this email', code: ErrorCodes.Users.EMAIL_TAKEN });
            }
            throw e;
        }
        if (dto.phone) this.events.emit(UserEvents.PHONE_SET, { userId, phone: dto.phone } satisfies UserPhoneSetEvent);
        if (emailChanged) this.onEmailChanged(userId, current.email, data.email!, ip);
        return this.getMe(userId);
    }

    private onEmailChanged(userId: string, previous: string, next: string, ip?: string) {
        this.audit.log({ action: AuditActions.AUTH_EMAIL_CHANGED, actorId: userId, targetType: 'user', targetId: userId, ip });
        setImmediate(() => {
            this.mail
                .sendEmail({
                    to: previous,
                    from: EmailConfig.email_addresses.alert,
                    subject: EmailConfig.templates.email_changed.subject,
                    template_id: EmailConfig.templates.email_changed.template_id,
                    dynamic_template_data: { newEmail: next },
                })
                .catch((error: unknown) => this.logger.warn(`Email-changed notice failed: ${error instanceof Error ? error.message : String(error)}`));
        });
    }

    async getPreferences(userId: string) {
        // Older accounts may lack a row; create defaults on first read.
        const prefs = await this.prisma.userPreference.upsert({ where: { user_uuid: userId }, create: { user_uuid: userId }, update: {} });
        return { ...prefs, supported_languages: LANGUAGE_CODES };
    }

    async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
        await this.prisma.userPreference.upsert({ where: { user_uuid: userId }, create: { user_uuid: userId, ...dto }, update: dto });
        return this.getPreferences(userId);
    }

    changePassword(userId: string, dto: ChangePasswordDto) {
        return this.passwords.changePassword(userId, dto.current_password, dto.new_password, dto.refresh_token);
    }

    /**
     * Hard-deletes the account. Relations cascade (lists, routes, day plans, preferences, conversations,
     * journal, sessions, offline packs); stored journal files are removed from storage first.
     */
    async deleteMe(userId: string, password: string, ip?: string) {
        if (!(await this.passwords.verifyPassword(userId, password))) {
            throw new UnauthorizedException({ message: 'Password is incorrect', code: 'invalid_credentials' });
        }
        const documents = await this.prisma.document.findMany({ where: { user_uuid: userId }, select: { id: true, path: true } });
        const results = await Promise.allSettled(documents.map((d) => this.gcs.deleteImage({ filename: d.path })));
        let failed = results.filter((r) => r.status === 'rejected').length;
        // Sweep the user's whole storage folder too: catches files with no document row (failed uploads) and retries any delete above that failed.
        try {
            await this.gcs.deleteByPrefix(`${GcsFolders.journal}/${userId}/`);
            failed = 0;
        } catch (e) {
            this.logger.warn(`Account deletion: could not sweep storage folder for ${userId}: ${(e as Error).message}`);
        }
        if (failed) this.logger.warn(`Account deletion: ${failed} stored file(s) could not be removed and will be orphaned`);
        // Lets other modules tidy up first (e.g. hand group ownership to another member).
        await this.events.emitAsync(UserEvents.DELETING, { userId } satisfies UserDeletingEvent);
        await this.prisma.$transaction([this.prisma.document.deleteMany({ where: { user_uuid: userId } }), this.prisma.user.delete({ where: { id: userId } })]);
        this.audit.log({ action: AuditActions.ACCOUNT_DELETED, actorId: null, targetType: 'user', targetId: userId, ip, metadata: { files_removed: documents.length - failed } });
        return { message: 'Account deleted' };
    }
}
