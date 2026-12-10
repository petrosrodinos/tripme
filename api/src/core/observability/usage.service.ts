import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '@/core/databases/prisma/prisma.service';

/** Aggregated product usage counters for the admin area. Holds no user content or identifiers. */
@Injectable()
export class UsageService implements OnApplicationShutdown {
    private readonly logger = new Logger(UsageService.name);
    private readonly pending = new Map<string, { metric: string; dimension: string; date: string; value: number }>();

    increment(metric: string, dimension = '', value = 1) {
        const date = new Date().toISOString().slice(0, 10);
        const key = `${metric}|${dimension}|${date}`;
        const entry = this.pending.get(key) ?? { metric, dimension, date, value: 0 };
        entry.value += value;
        this.pending.set(key, entry);
    }

    async onApplicationShutdown() {
        await this.flush();
    }

    @Interval(30_000)
    async flush() {
        const entries = [...this.pending.values()];
        this.pending.clear();
        for (const e of entries) {
            try {
                await this.prisma.usageCounter.upsert({
                    where: { metric_dimension_date: { metric: e.metric, dimension: e.dimension, date: new Date(e.date) } },
                    create: { metric: e.metric, dimension: e.dimension, date: new Date(e.date), value: e.value },
                    update: { value: { increment: e.value } },
                });
            } catch (err) {
                this.logger.warn(`Failed to flush usage counter ${e.metric}: ${(err as Error).message}`);
                const key = `${e.metric}|${e.dimension}|${e.date}`;
                const existing = this.pending.get(key);
                this.pending.set(key, { ...e, value: e.value + (existing?.value ?? 0) });
            }
        }
    }

    constructor(private readonly prisma: PrismaService) {}
}
