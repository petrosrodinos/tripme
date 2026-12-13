import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { Limits } from '@/shared/config/limits/limits.config';
import { RateLimitService } from '@/shared/services/rate-limit/rate-limit.service';
import { nameOf } from '@/modules/groups/services/groups.service';
import { TripAccessService } from './trip-access.service';
import { TripNotifyService } from './trip-notify.service';
import type { CreateAnnouncementDto } from '../dto/workspace.dto';
import type { AnnouncementView } from '../interfaces/workspace.interface';

const HOUR = 3_600_000;
export const ANNOUNCEMENT_INCLUDE = { group: { select: { name: true } } } as const;

/**
 * Guide-to-group broadcasts (spec §12.10): a push to every traveller of the trip or one group, and an
 * SMS to those the push didn't reach when the sender asks for it and SMS is configured.
 */
@Injectable()
export class AnnouncementsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: TripAccessService,
        private readonly notify: TripNotifyService,
        private readonly rateLimit: RateLimitService,
    ) {}

    async list(userId: string, tripId: string): Promise<AnnouncementView[]> {
        await this.access.staff(userId, tripId);
        const rows = await this.prisma.tripAnnouncement.findMany({ where: { trip_uuid: tripId }, include: ANNOUNCEMENT_INCLUDE, orderBy: { created_at: 'desc' }, take: 100 });
        return this.toViews(rows);
    }

    async create(userId: string, tripId: string, dto: CreateAnnouncementDto): Promise<AnnouncementView & { sms_available: boolean }> {
        const { trip } = await this.access.staff(userId, tripId);
        if (dto.group_id) {
            const g = await this.prisma.travelGroup.findFirst({ where: { id: dto.group_id, trip_uuid: tripId }, select: { id: true } });
            if (!g) throw new NotFoundException('Group not found');
        }
        this.rateLimit.consume(`announce:${userId}`, Limits.agency.announcementsPerHour, HOUR, 'You have sent a lot of announcements — try again in a while.');
        const recipients = await this.access.travellerIds(tripId, dto.group_id);
        const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: trip.org_uuid }, select: { name: true, app_name: true } });
        const sender = org.app_name ?? org.name;
        const row = await this.prisma.tripAnnouncement.create({
            data: { trip_uuid: tripId, group_uuid: dto.group_id ?? null, author_uuid: userId, body: dto.body, sms_fallback: !!dto.sms_fallback, recipients: recipients.length },
        });
        const reached = await this.notify.push(recipients, { title: `${sender} · ${trip.name}`, body: dto.body, url: `/trip/${tripId}`, tag: `announcement-${row.id}` });
        const missed = recipients.filter((id) => !reached.has(id));
        const smsSent = dto.sms_fallback && missed.length ? await this.notify.text(missed, `${sender}: ${dto.body}`) : 0;
        const saved = await this.prisma.tripAnnouncement.update({ where: { id: row.id }, data: { push_sent: reached.size, sms_sent: smsSent }, include: ANNOUNCEMENT_INCLUDE });
        return { ...(await this.toViews([saved]))[0], sms_available: this.notify.smsEnabled };
    }

    async toViews(
        rows: {
            id: string;
            body: string;
            group_uuid: string | null;
            author_uuid: string | null;
            sms_fallback: boolean;
            recipients: number;
            push_sent: number;
            sms_sent: number;
            created_at: Date;
            group: { name: string } | null;
        }[],
    ): Promise<AnnouncementView[]> {
        const authorIds = [...new Set(rows.map((r) => r.author_uuid).filter((x): x is string => !!x))];
        const authors = authorIds.length ? await this.prisma.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, display_name: true, email: true } }) : [];
        const byId = new Map(authors.map((a) => [a.id, nameOf(a)]));
        return rows.map((r) => ({
            id: r.id,
            body: r.body,
            group_id: r.group_uuid,
            group_name: r.group?.name ?? null,
            author: r.author_uuid ? (byId.get(r.author_uuid) ?? null) : null,
            sms_fallback: r.sms_fallback,
            recipients: r.recipients,
            push_sent: r.push_sent,
            sms_sent: r.sms_sent,
            created_at: r.created_at,
        }));
    }
}
