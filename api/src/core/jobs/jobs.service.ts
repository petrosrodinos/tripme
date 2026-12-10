import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { JobEvents } from './jobs.constants';
import { EnqueueJobInput, JobHandler } from './jobs.interfaces';

@Injectable()
export class JobsService {
    private readonly logger = new Logger(JobsService.name);
    private readonly handlers = new Map<string, JobHandler>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly events: EventEmitter2,
    ) {}

    registerHandler(type: string, handler: JobHandler) {
        this.handlers.set(type, handler);
    }

    getHandler(type: string): JobHandler | undefined {
        return this.handlers.get(type);
    }

    /**
     * Inserts a PENDING job. With a dedupe key, a second enqueue while the first is still pending or
     * running is a no-op (unique constraint); the key is released when the job finishes.
     */
    async enqueue(input: EnqueueJobInput): Promise<string | null> {
        try {
            const job = await this.prisma.backgroundJob.create({
                data: {
                    type: input.type,
                    payload: (input.payload ?? {}) as Prisma.InputJsonValue,
                    dedupe_key: input.dedupeKey,
                    priority: input.priority ?? 0,
                    run_after: input.runAfter ?? new Date(),
                    max_attempts: input.maxAttempts ?? 3,
                },
            });
            this.events.emit(JobEvents.KICK);
            return job.id;
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null;
            this.logger.error(`Failed to enqueue ${input.type}: ${(e as Error).message}`);
            throw e;
        }
    }

    /** Bulk insert in one statement; rows whose dedupe key is already queued are skipped. */
    async enqueueMany(inputs: EnqueueJobInput[]) {
        if (!inputs.length) return 0;
        const res = await this.prisma.backgroundJob.createMany({
            data: inputs.map((input) => ({
                type: input.type,
                payload: (input.payload ?? {}) as Prisma.InputJsonValue,
                dedupe_key: input.dedupeKey,
                priority: input.priority ?? 0,
                run_after: input.runAfter ?? new Date(),
                max_attempts: input.maxAttempts ?? 3,
            })),
            skipDuplicates: true,
        });
        if (res.count) this.events.emit(JobEvents.KICK);
        return res.count;
    }

    async retry(id: string) {
        const job = await this.prisma.backgroundJob.update({
            where: { id },
            data: { status: 'PENDING', attempts: 0, run_after: new Date(), locked_at: null, finished_at: null },
        });
        this.events.emit(JobEvents.KICK);
        return job;
    }
}
