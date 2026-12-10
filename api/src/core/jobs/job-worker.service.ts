import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import type { BackgroundJob } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { JobEvents } from './jobs.constants';
import { JobsService } from './jobs.service';

const STUCK_AFTER_MS = 10 * 60 * 1000;
const BACKOFF_BASE_MS = 15_000;

/**
 * Postgres-backed job worker (spec §6.4). Polls on an interval, claims jobs with a conditional
 * update (PENDING → RUNNING) so two ticks never run the same job, retries with exponential backoff
 * and resets jobs stuck in RUNNING after a crash.
 */
@Injectable()
export class JobWorkerService implements OnModuleInit, OnApplicationShutdown {
    private readonly logger = new Logger(JobWorkerService.name);
    private running = 0;
    private ticking = false;
    private stopped = false;
    private kickTimer: NodeJS.Timeout | null = null;
    private readonly concurrency: number;
    private readonly enabled: boolean;

    constructor(
        private readonly prisma: PrismaService,
        private readonly jobs: JobsService,
        private readonly scheduler: SchedulerRegistry,
        config: ConfigService,
    ) {
        this.concurrency = Number(config.get('JOB_WORKER_CONCURRENCY') ?? 3);
        this.enabled = config.get('JOB_WORKER_ENABLED') !== false;
        const intervalMs = Number(config.get('JOB_WORKER_INTERVAL_MS') ?? 5000);
        if (this.enabled) {
            const handle = setInterval(() => void this.tick(), intervalMs);
            this.scheduler.addInterval('job-worker', handle);
        }
    }

    onModuleInit() {
        if (this.enabled) this.logger.log(`Job worker started (concurrency ${this.concurrency})`);
    }

    onApplicationShutdown() {
        this.stopped = true;
    }

    @OnEvent(JobEvents.KICK)
    onKick() {
        if (!this.enabled || this.kickTimer) return;
        this.kickTimer = setTimeout(() => {
            this.kickTimer = null;
            void this.tick();
        }, 250);
    }

    async tick() {
        if (this.ticking || this.stopped) return;
        this.ticking = true;
        try {
            await this.resetStuck();
            const free = this.concurrency - this.running;
            if (free <= 0) return;
            const candidates = await this.prisma.backgroundJob.findMany({
                where: { status: 'PENDING', run_after: { lte: new Date() } },
                orderBy: [{ priority: 'desc' }, { run_after: 'asc' }],
                take: free * 2,
                select: { id: true },
            });
            let claimedCount = 0;
            for (const { id } of candidates) {
                if (claimedCount >= free) break;
                const claimed = await this.claim(id);
                if (!claimed) continue;
                claimedCount++;
                this.running++;
                void this.run(claimed).finally(() => {
                    this.running--;
                    this.onKick();
                });
            }
        } catch (e) {
            this.logger.error(`Job worker tick failed: ${(e as Error).message}`);
        } finally {
            this.ticking = false;
        }
    }

    private async claim(id: string): Promise<BackgroundJob | null> {
        return this.prisma.$transaction(async (tx) => {
            const res = await tx.backgroundJob.updateMany({
                where: { id, status: 'PENDING' },
                data: { status: 'RUNNING', locked_at: new Date(), attempts: { increment: 1 } },
            });
            if (res.count !== 1) return null;
            return tx.backgroundJob.findUnique({ where: { id } });
        });
    }

    private async run(job: BackgroundJob) {
        const handler = this.jobs.getHandler(job.type);
        const started = Date.now();
        if (!handler) {
            await this.fail(job, `No handler registered for job type ${job.type}`, true);
            return;
        }
        try {
            const result = await handler(job.payload, job);
            if (result && 'rescheduleInMs' in result) {
                await this.prisma.backgroundJob.update({
                    where: { id: job.id },
                    data: { status: 'PENDING', locked_at: null, attempts: { decrement: 1 }, run_after: new Date(Date.now() + result.rescheduleInMs) },
                });
                return;
            }
            await this.prisma.backgroundJob.update({
                where: { id: job.id },
                data: { status: 'DONE', locked_at: null, finished_at: new Date(), dedupe_key: null, last_error: null },
            });
            this.logger.log(`job=${job.type} id=${job.id} status=DONE ms=${Date.now() - started}`);
        } catch (e) {
            await this.fail(job, (e as Error)?.message ?? String(e));
        }
    }

    private async fail(job: BackgroundJob, message: string, permanent = false) {
        const exhausted = permanent || job.attempts >= job.max_attempts;
        const backoff = BACKOFF_BASE_MS * 2 ** Math.max(0, job.attempts - 1);
        this.logger.warn(`job=${job.type} id=${job.id} attempt=${job.attempts}/${job.max_attempts} failed: ${message}`);
        await this.prisma.backgroundJob.update({
            where: { id: job.id },
            data: exhausted
                ? { status: 'FAILED', locked_at: null, finished_at: new Date(), last_error: message.slice(0, 2000), dedupe_key: null }
                : { status: 'PENDING', locked_at: null, last_error: message.slice(0, 2000), run_after: new Date(Date.now() + backoff) },
        });
    }

    private async resetStuck() {
        const res = await this.prisma.backgroundJob.updateMany({
            where: { status: 'RUNNING', locked_at: { lt: new Date(Date.now() - STUCK_AFTER_MS) } },
            data: { status: 'PENDING', locked_at: null },
        });
        if (res.count) this.logger.warn(`Reset ${res.count} stuck job(s) to PENDING`);
    }

    /** Housekeeping: drop finished jobs older than 7 days. */
    @Cron(CronExpression.EVERY_DAY_AT_3AM)
    async purgeOldJobs() {
        const res = await this.prisma.backgroundJob.deleteMany({
            where: { status: 'DONE', finished_at: { lt: new Date(Date.now() - 7 * 86_400_000) } },
        });
        if (res.count) this.logger.log(`Purged ${res.count} finished job(s)`);
    }
}
