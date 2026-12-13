import { Global, Injectable, Module } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { Limits } from '@/shared/config/limits/limits.config';

const DAY = 86_400_000;

export interface AgencyGrounding {
    organization: string;
    trip: { id: string; name: string; starts_on: string; ends_on: string };
    /** "Title: body" blocks, trip-specific ones first, within the grounding budget. */
    entries: { title: string; body: string; scope: 'trip' | 'agency' }[];
}

/**
 * What an agency told the AI guide (spec §12.9), for a traveller on one of its trips: the trip's own
 * notes first, then the agency-wide ones. Kept apart from the agencies module so place Q&A can use it.
 */
@Injectable()
export class AgencyContextService {
    constructor(private readonly prisma: PrismaService) {}

    /** The user's agency trip that is running or starts within two weeks (soonest first), with its knowledge. */
    async forUser(userId: string, now = new Date()): Promise<AgencyGrounding | null> {
        const membership = await this.prisma.groupMember.findFirst({
            where: {
                user_uuid: userId,
                group: { trip: { starts_on: { lte: new Date(now.getTime() + 14 * DAY) }, ends_on: { gte: new Date(now.getTime() - 2 * DAY) } } },
            },
            orderBy: { group: { trip: { starts_on: 'asc' } } },
            select: { group: { select: { trip: { select: { id: true } } } } },
        });
        const tripId = membership?.group.trip?.id;
        return tripId ? this.forTrip(tripId) : null;
    }

    async forTrip(tripId: string): Promise<AgencyGrounding | null> {
        const trip = await this.prisma.trip.findUnique({ where: { id: tripId }, include: { organization: { select: { name: true } } } });
        if (!trip) return null;
        const rows = await this.prisma.knowledgeEntry.findMany({
            where: { org_uuid: trip.org_uuid, OR: [{ trip_uuid: trip.id }, { trip_uuid: null }] },
            orderBy: [{ updated_at: 'desc' }],
            select: { title: true, body: true, trip_uuid: true },
        });
        const ordered = [...rows.filter((r) => r.trip_uuid), ...rows.filter((r) => !r.trip_uuid)];
        let budget = Limits.agency.knowledgeGroundingChars;
        const entries: AgencyGrounding['entries'] = [];
        for (const r of ordered) {
            if (budget <= 0) break;
            const body = r.body.length > budget ? `${r.body.slice(0, budget)}…` : r.body;
            budget -= body.length + r.title.length;
            entries.push({ title: r.title, body, scope: r.trip_uuid ? 'trip' : 'agency' });
        }
        return {
            organization: trip.organization.name,
            trip: { id: trip.id, name: trip.name, starts_on: trip.starts_on.toISOString().slice(0, 10), ends_on: trip.ends_on.toISOString().slice(0, 10) },
            entries,
        };
    }

    /** The grounding as prompt text. */
    static format(g: AgencyGrounding): string {
        return [
            `Trip: "${g.trip.name}" (${g.trip.starts_on} to ${g.trip.ends_on}), organised by ${g.organization}.`,
            ...g.entries.map((e) => `[${e.scope === 'trip' ? 'Trip note' : 'Agency note'}] ${e.title}:\n${e.body}`),
        ].join('\n\n');
    }
}

@Global()
@Module({ providers: [AgencyContextService], exports: [AgencyContextService] })
export class AgencyContextModule {}
