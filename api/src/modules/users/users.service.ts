import { Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditActions, AuditService } from '@/core/audit/audit.service';
import { GcsService } from '@/integrations/storage/gcs/services/gcs.service';
import { GcsFolders } from '@/integrations/storage/gcs/config/gcs-folders.config';
import { PasswordService } from '@/modules/auth/services/password.service';
import { LANGUAGE_CODES } from '@/shared/config/languages/languages.config';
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
    ) {}

    async getMe(userId: string) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, display_name: true, role: true, created_at: true },
        });
        if (!user) throw new NotFoundException('User not found');
        return { ...user, preferences: await this.getPreferences(userId) };
    }

    async updateMe(userId: string, dto: UpdateMeDto) {
        await this.prisma.user.update({ where: { id: userId }, data: { display_name: dto.display_name?.trim() || null } });
        return this.getMe(userId);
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
        await this.prisma.$transaction([this.prisma.document.deleteMany({ where: { user_uuid: userId } }), this.prisma.user.delete({ where: { id: userId } })]);
        this.audit.log({ action: AuditActions.ACCOUNT_DELETED, actorId: null, targetType: 'user', targetId: userId, ip, metadata: { files_removed: documents.length - failed } });
        return { message: 'Account deleted' };
    }
}
