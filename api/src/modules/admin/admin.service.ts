import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditActions, AuditService } from '@/core/audit/audit.service';
import { JobsService } from '@/core/jobs/jobs.service';
import { JobPriorities, JobTypes } from '@/core/jobs/jobs.constants';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { UsageService } from '@/core/observability/usage.service';
import { Integrations } from '@/core/observability/observability.constants';
import { SUMMARY_PROMPT_VERSION } from '@/modules/places/services/summaries.service';
import type { JobsQueryType, SummariesQueryType, UsageQueryType } from './dto/admin-query.schema';
import type { SummaryActionDto } from './dto/summary-action.dto';

const daysAgo = (n: number) => {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - n);
    return d;
};

/** Operator views. Aggregates only: admins never see conversations, lists, journals or photos. */
@Injectable()
export class AdminService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly calls: IntegrationCallService,
        private readonly usage: UsageService,
        private readonly jobs: JobsService,
        private readonly audit: AuditService,
    ) {}

    /** Status, last success, error rate and p95 per integration (today + last 7 days). */
    async integrations() {
        await Promise.all([this.calls.flush(), this.usage.flush()]);
        const since = daysAgo(6);
        const logs = await this.prisma.integrationCallLog.findMany({ where: { date: { gte: since } } });
        const live = this.calls.getLiveState();
        const today = daysAgo(0).getTime();
        return {
            data: Object.values(Integrations).map((name) => {
                const rows = logs.filter((l) => l.integration === name);
                const todayRows = rows.filter((r) => r.date.getTime() === today);
                const sum = (rs: typeof rows, k: 'call_count' | 'error_count' | 'cache_hits' | 'tokens') => rs.reduce((s, r) => s + r[k], 0);
                const calls7 = sum(rows, 'call_count');
                const errors7 = sum(rows, 'error_count');
                const callsToday = sum(todayRows, 'call_count');
                const errorsToday = sum(todayRows, 'error_count');
                const lastSuccess =
                    rows
                        .map((r) => r.last_success_at)
                        .filter(Boolean)
                        .sort((a, b) => b!.getTime() - a!.getTime())[0] ?? null;
                const lastErrorRow = rows.filter((r) => r.last_error_at).sort((a, b) => b.last_error_at!.getTime() - a.last_error_at!.getTime())[0];
                const p95 = Math.max(0, ...todayRows.map((r) => r.p95_ms));
                const state = live.find((l) => l.integration === name)!;
                const errorRate = callsToday ? errorsToday / callsToday : 0;
                const status = state.circuit_open ? 'DOWN' : state.budget_exhausted ? 'BUDGET_EXHAUSTED' : errorRate > 0.2 && callsToday >= 5 ? 'DEGRADED' : callsToday || calls7 ? 'OK' : 'IDLE';
                return {
                    integration: name,
                    status,
                    circuit_open: state.circuit_open,
                    budget: state.budget,
                    budget_exhausted: state.budget_exhausted,
                    calls_today: callsToday,
                    errors_today: errorsToday,
                    error_rate_today: Math.round(errorRate * 1000) / 10,
                    p95_ms_today: p95,
                    calls_7d: calls7,
                    errors_7d: errors7,
                    tokens_today: sum(todayRows, 'tokens'),
                    last_success_at: lastSuccess,
                    last_error_at: lastErrorRow?.last_error_at ?? null,
                    last_error: lastErrorRow?.last_error ?? null,
                };
            }),
        };
    }

    /** Daily external calls by API and SKU, tokens, cache hit rates, Q&A and feature aggregates. */
    async usageStats(q: UsageQueryType) {
        await Promise.all([this.calls.flush(), this.usage.flush()]);
        const since = daysAgo(q.days - 1);
        const [logs, counters] = await Promise.all([
            this.prisma.integrationCallLog.findMany({ where: { date: { gte: since } }, orderBy: [{ date: 'desc' }, { integration: 'asc' }, { sku: 'asc' }] }),
            this.prisma.usageCounter.findMany({ where: { date: { gte: since } }, orderBy: { date: 'desc' } }),
        ]);
        const day = (d: Date) => d.toISOString().slice(0, 10);
        const dates = [...new Set([...logs.map((l) => day(l.date)), ...counters.map((c) => day(c.date))])].sort().reverse();
        const metric = (date: string, m: string, dim?: string) =>
            counters.filter((c) => day(c.date) === date && c.metric === m && (dim === undefined || c.dimension === dim)).reduce((s, c) => s + c.value, 0);
        const daily = dates.map((date) => {
            const questions = metric(date, 'qa.questions');
            const nearby = metric(date, 'nearby.requests');
            const weather = metric(date, 'weather.requests');
            const packs = metric(date, 'offline_pack.built');
            return {
                date,
                ai_tokens: logs.filter((l) => day(l.date) === date && l.integration === Integrations.AI).reduce((s, l) => s + l.tokens, 0),
                qa: {
                    questions,
                    web_searches: metric(date, 'qa.web_searches'),
                    tokens: metric(date, 'qa.tokens'),
                    failures: metric(date, 'qa.failed'),
                    failure_rate: questions ? Math.round((metric(date, 'qa.failed') / questions) * 1000) / 10 : 0,
                    avg_latency_ms: questions ? Math.round(metric(date, 'qa.latency_ms_total') / questions) : 0,
                },
                summaries: {
                    generated: metric(date, 'summary.generated'),
                    cache_hits: metric(date, 'summary.cache_hit'),
                    no_sources: metric(date, 'summary.no_sources'),
                    failed: metric(date, 'summary.failed'),
                },
                nearby: { requests: nearby, cache_hit_rate: nearby ? Math.round((metric(date, 'nearby.cache_hit') / nearby) * 1000) / 10 : 0 },
                day_plans: {
                    success: metric(date, 'day_plan', 'success'),
                    repaired: metric(date, 'day_plan', 'repaired'),
                    failed: metric(date, 'day_plan', 'failed'),
                    too_few: metric(date, 'day_plan', 'too_few'),
                },
                photo_lookups: {
                    high: metric(date, 'photo_lookup', 'high'),
                    medium: metric(date, 'photo_lookup', 'medium'),
                    none: metric(date, 'photo_lookup', 'none'),
                    error: metric(date, 'photo_lookup', 'error'),
                },
                weather: { requests: weather, cache_hit_rate: weather ? Math.round((metric(date, 'weather.cache_hit') / weather) * 1000) / 10 : 0 },
                offline_packs: { built: packs, failed: metric(date, 'offline_pack.failed'), avg_bytes: packs ? Math.round(metric(date, 'offline_pack.bytes_total') / packs) : 0 },
            };
        });
        return {
            days: q.days,
            daily,
            calls: logs.map((l) => ({
                date: day(l.date),
                integration: l.integration,
                sku: l.sku,
                calls: l.call_count,
                errors: l.error_count,
                cache_hits: l.cache_hits,
                cache_hit_rate: l.call_count + l.cache_hits ? Math.round((l.cache_hits / (l.call_count + l.cache_hits)) * 1000) / 10 : 0,
                p95_ms: l.p95_ms,
                avg_ms: l.avg_ms,
                tokens: l.tokens,
            })),
        };
    }

    async jobsList(q: JobsQueryType) {
        const where: Prisma.BackgroundJobWhereInput = { ...(q.status ? { status: q.status } : {}), ...(q.type ? { type: q.type } : {}) };
        const offset = q.cursor ?? 0;
        const [rows, total, counts] = await Promise.all([
            this.prisma.backgroundJob.findMany({ where, orderBy: [{ updated_at: 'desc' }], skip: offset, take: q.limit }),
            this.prisma.backgroundJob.count({ where }),
            this.prisma.backgroundJob.groupBy({ by: ['status'], _count: { _all: true } }),
        ]);
        return {
            data: rows.map((j) => ({ ...j, payload: this.safePayload(j.payload) })),
            meta: {
                total,
                next_cursor: offset + q.limit < total ? String(offset + q.limit) : null,
                counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
                types: Object.values(JobTypes),
            },
        };
    }

    /** Job payloads only carry ids; never user content. */
    private safePayload(p: Prisma.JsonValue) {
        return p;
    }

    async retryJob(adminId: string, id: string) {
        const job = await this.prisma.backgroundJob.findUnique({ where: { id } });
        if (!job) throw new NotFoundException('Job not found');
        const updated = await this.jobs.retry(id);
        this.audit.log({ action: AuditActions.ADMIN_JOB_RETRIED, actorId: adminId, targetType: 'background_job', targetId: id, metadata: { type: job.type } });
        return updated;
    }

    async summaries(q: SummariesQueryType) {
        const where: Prisma.PlaceSummaryWhereInput = {
            prompt_version: SUMMARY_PROMPT_VERSION,
            ...(q.status ? { status: q.status } : {}),
            ...(q.q ? { place: { name: { contains: q.q, mode: 'insensitive' } } } : {}),
        };
        const offset = q.cursor ?? 0;
        const [rows, total] = await Promise.all([
            this.prisma.placeSummary.findMany({
                where,
                orderBy: { generated_at: 'desc' },
                skip: offset,
                take: q.limit,
                include: { place: { select: { id: true, name: true, primary_category: true } } },
            }),
            this.prisma.placeSummary.count({ where }),
        ]);
        return { data: rows, meta: { total, next_cursor: offset + q.limit < total ? String(offset + q.limit) : null } };
    }

    /** Queues regeneration (force) for the place's summaries, optionally one language / length. */
    async regenerate(adminId: string, placeId: string, dto: SummaryActionDto) {
        const place = await this.prisma.place.findUnique({ where: { id: placeId }, select: { id: true } });
        if (!place) throw new NotFoundException('Place not found');
        const existing = await this.prisma.placeSummary.findMany({
            where: { place_uuid: placeId, prompt_version: SUMMARY_PROMPT_VERSION, ...(dto.lang ? { language: dto.lang } : {}), ...(dto.length ? { length: dto.length } : {}) },
            select: { language: true, length: true },
        });
        const targets = existing.length ? existing : [{ language: dto.lang ?? 'en', length: dto.length ?? 'SHORT' }];
        await this.jobs.enqueueMany(
            targets.map((t) => ({
                type: JobTypes.SUMMARY_REGENERATE,
                payload: { placeId, language: t.language, length: t.length, force: true },
                dedupeKey: `summary-regen:${placeId}:${t.language}:${t.length}`,
                priority: JobPriorities.HIGH,
            })),
        );
        this.audit.log({ action: AuditActions.ADMIN_SUMMARY_REGENERATED, actorId: adminId, targetType: 'place', targetId: placeId, metadata: { targets } });
        return { queued: targets.length };
    }

    async deleteSummary(adminId: string, placeId: string, dto: SummaryActionDto) {
        const res = await this.prisma.placeSummary.deleteMany({
            where: { place_uuid: placeId, ...(dto.lang ? { language: dto.lang } : {}), ...(dto.length ? { length: dto.length } : {}) },
        });
        this.audit.log({ action: AuditActions.ADMIN_SUMMARY_DELETED, actorId: adminId, targetType: 'place', targetId: placeId, metadata: { deleted: res.count, lang: dto.lang, length: dto.length } });
        return { deleted: res.count };
    }
}
