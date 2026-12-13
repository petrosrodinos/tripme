import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { KnowledgeEntry } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { AgenciesService } from './agencies.service';
import type { CreateKnowledgeDto, UpdateKnowledgeDto } from '../dto/workspace.dto';
import type { KnowledgeView } from '../interfaces/workspace.interface';

/** What the agency teaches its AI guide (spec §12.9): agency-wide notes and notes for one trip. Staff manage them. */
@Injectable()
export class KnowledgeService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly agencies: AgenciesService,
    ) {}

    async list(userId: string, orgId: string, tripId?: string): Promise<KnowledgeView[]> {
        await this.agencies.assertStaff(orgId, userId);
        if (tripId) await this.assertTrip(orgId, tripId);
        const rows = await this.prisma.knowledgeEntry.findMany({ where: { org_uuid: orgId, trip_uuid: tripId ?? null }, orderBy: { updated_at: 'desc' } });
        return rows.map(toView);
    }

    async create(userId: string, orgId: string, dto: CreateKnowledgeDto) {
        await this.agencies.assertStaff(orgId, userId);
        if (dto.trip_id) await this.assertTrip(orgId, dto.trip_id);
        const count = await this.prisma.knowledgeEntry.count({ where: { org_uuid: orgId } });
        if (count >= Limits.agency.maxKnowledgeEntries) {
            throw new UnprocessableEntityException({ message: `An agency can keep at most ${Limits.agency.maxKnowledgeEntries} notes`, code: ErrorCodes.Agencies.KNOWLEDGE_LIMIT_REACHED });
        }
        const row = await this.prisma.knowledgeEntry.create({ data: { org_uuid: orgId, trip_uuid: dto.trip_id ?? null, title: dto.title, body: dto.body, created_by_uuid: userId } });
        return toView(row);
    }

    async update(userId: string, orgId: string, id: string, dto: UpdateKnowledgeDto) {
        await this.agencies.assertStaff(orgId, userId);
        await this.find(orgId, id);
        if (dto.trip_id) await this.assertTrip(orgId, dto.trip_id);
        const row = await this.prisma.knowledgeEntry.update({ where: { id }, data: { title: dto.title, body: dto.body, trip_uuid: dto.trip_id } });
        return toView(row);
    }

    async remove(userId: string, orgId: string, id: string) {
        await this.agencies.assertStaff(orgId, userId);
        await this.find(orgId, id);
        await this.prisma.knowledgeEntry.delete({ where: { id } });
        return { deleted: true };
    }

    private async find(orgId: string, id: string) {
        const row = await this.prisma.knowledgeEntry.findFirst({ where: { id, org_uuid: orgId } });
        if (!row) throw new NotFoundException('Note not found');
        return row;
    }

    private async assertTrip(orgId: string, tripId: string) {
        const trip = await this.prisma.trip.findFirst({ where: { id: tripId, org_uuid: orgId }, select: { id: true } });
        if (!trip) throw new NotFoundException('Trip not found');
    }
}

const toView = (r: KnowledgeEntry): KnowledgeView => ({ id: r.id, title: r.title, body: r.body, trip_id: r.trip_uuid, created_at: r.created_at, updated_at: r.updated_at });
