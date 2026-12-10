import type { BackgroundJob } from 'generated/prisma';

export interface EnqueueJobInput {
    type: string;
    payload?: Record<string, unknown>;
    dedupeKey?: string;
    priority?: number;
    runAfter?: Date;
    maxAttempts?: number;
}

/** A handler may ask to be re-run later without it counting as a failed attempt. */
export type JobHandlerResult = void | { rescheduleInMs: number };
export type JobHandler = (payload: any, job: BackgroundJob) => Promise<JobHandlerResult>;
