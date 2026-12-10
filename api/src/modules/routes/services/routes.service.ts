import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { GoogleRoutesService } from '@/integrations/google/routes/google-routes.service';
import { Limits } from '@/shared/config/limits/limits.config';
import { normalizeLanguage } from '@/shared/config/languages/languages.config';
import type { ComputeRouteDto, SaveRouteDto, UpdateRouteDto } from '../dto/route.dto';
import type { RoutesQueryType } from '../dto/routes-query.schema';
import { ScheduleService } from './schedule.service';

@Injectable()
export class RoutesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly routes: GoogleRoutesService,
        private readonly schedule: ScheduleService,
    ) {}

    private assertStops(count: number, kind: 'ROUTE' | 'DAY_PLAN' = 'ROUTE') {
        const max = kind === 'DAY_PLAN' ? Limits.routes.maxDayPlanStops : Limits.routes.maxStops;
        if (count > max) throw new BadRequestException(`A ${kind === 'DAY_PLAN' ? 'day plan' : 'route'} can have up to ${max} stops`);
    }

    /** Route (+ up to 2 alternatives when there are no stops). */
    async compute(dto: ComputeRouteDto, kind: 'ROUTE' | 'DAY_PLAN' = 'ROUTE') {
        this.assertStops(dto.stops?.length ?? 0, kind);
        const departure = this.schedule.resolveDeparture(dto.departure_at);
        const routes = await this.routes.computeRoutes({
            origin: dto.origin,
            destination: dto.destination,
            intermediates: dto.stops ?? [],
            mode: dto.mode,
            departureTime: departure,
            alternatives: true,
            language: normalizeLanguage(dto.lang),
        });
        if (!routes.length) throw new NotFoundException({ message: 'No route found between these points', code: 'route_not_found' });
        return { data: routes.slice(0, 3).map((r, i) => ({ ...r, index: i, is_alternative: i > 0 })), departure_at: departure.toISOString() };
    }

    async list(userId: string, q: RoutesQueryType) {
        const where: Prisma.RouteWhereInput = { user_uuid: userId, ...(q.kind ? { kind: q.kind } : {}) };
        const offset = q.cursor ?? 0;
        const [rows, total] = await Promise.all([
            this.prisma.route.findMany({
                where,
                orderBy: { updated_at: 'desc' },
                skip: offset,
                take: q.limit,
                select: {
                    id: true,
                    name: true,
                    kind: true,
                    travel_mode: true,
                    origin: true,
                    destination: true,
                    stops: true,
                    departure_at: true,
                    distance_m: true,
                    duration_s: true,
                    created_at: true,
                    updated_at: true,
                },
            }),
            this.prisma.route.count({ where }),
        ]);
        return {
            data: rows.map(({ stops, ...r }) => ({ ...r, stop_count: Array.isArray(stops) ? stops.length : 0 })),
            meta: { total, next_cursor: offset + q.limit < total ? String(offset + q.limit) : null },
        };
    }

    async get(userId: string, id: string) {
        const route = await this.prisma.route.findFirst({ where: { id, user_uuid: userId } });
        if (!route) throw new NotFoundException({ message: 'Route not found', code: 'route_not_found' });
        return route;
    }

    async create(userId: string, dto: SaveRouteDto) {
        const kind = dto.kind ?? 'ROUTE';
        this.assertStops(dto.stops?.length ?? 0, kind);
        const geometry = await this.geometry(dto);
        return this.prisma.route.create({
            data: {
                user_uuid: userId,
                name: dto.name.trim(),
                kind,
                travel_mode: dto.mode,
                origin: dto.origin as unknown as Prisma.InputJsonValue,
                destination: dto.destination as unknown as Prisma.InputJsonValue,
                stops: (dto.stops ?? []) as unknown as Prisma.InputJsonValue,
                departure_at: dto.departure_at ? new Date(dto.departure_at) : null,
                corridor_m: dto.corridor_m ?? Limits.routes.corridorDefaults[dto.mode],
                categories: dto.categories ?? [],
                plan_input: (dto.plan_input ?? undefined) as Prisma.InputJsonValue | undefined,
                ...geometry,
            },
        });
    }

    async update(userId: string, id: string, dto: UpdateRouteDto) {
        const route = await this.get(userId, id);
        if (dto.stops) this.assertStops(dto.stops.length, route.kind);
        const geometryChanged = !!(dto.origin || dto.destination || dto.stops || dto.mode);
        const merged = {
            origin: dto.origin ?? (route.origin as any),
            destination: dto.destination ?? (route.destination as any),
            stops: dto.stops ?? (route.stops as any),
            mode: dto.mode ?? route.travel_mode,
        };
        const geometry = geometryChanged ? await this.geometry({ ...merged, departure_at: dto.departure_at ?? undefined } as ComputeRouteDto) : {};
        return this.prisma.route.update({
            where: { id: route.id },
            data: {
                ...(dto.name ? { name: dto.name.trim() } : {}),
                ...(dto.origin ? { origin: dto.origin as unknown as Prisma.InputJsonValue } : {}),
                ...(dto.destination ? { destination: dto.destination as unknown as Prisma.InputJsonValue } : {}),
                ...(dto.stops ? { stops: dto.stops as unknown as Prisma.InputJsonValue } : {}),
                ...(dto.mode ? { travel_mode: dto.mode } : {}),
                ...(dto.departure_at !== undefined ? { departure_at: dto.departure_at ? new Date(dto.departure_at) : null } : {}),
                ...(dto.corridor_m ? { corridor_m: dto.corridor_m } : {}),
                ...(dto.categories ? { categories: dto.categories } : {}),
                ...geometry,
            },
        });
    }

    async remove(userId: string, id: string) {
        const route = await this.get(userId, id);
        await this.prisma.route.delete({ where: { id: route.id } });
        return { message: 'Route deleted' };
    }

    private async geometry(dto: ComputeRouteDto & { encoded_polyline?: string; distance_m?: number; duration_s?: number }) {
        if (dto.encoded_polyline && dto.distance_m != null && dto.duration_s != null) {
            return { encoded_polyline: dto.encoded_polyline, distance_m: dto.distance_m, duration_s: dto.duration_s };
        }
        const [r] = await this.routes.computeRoutes({ origin: dto.origin, destination: dto.destination, intermediates: dto.stops ?? [], mode: dto.mode, language: normalizeLanguage(dto.lang) });
        if (!r) throw new NotFoundException({ message: 'No route found between these points', code: 'route_not_found' });
        return { encoded_polyline: r.encoded_polyline, distance_m: r.distance_m, duration_s: r.duration_s };
    }
}
