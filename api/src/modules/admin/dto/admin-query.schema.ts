import { z } from 'zod';

export const UsageQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(90).optional().default(7) });
export type UsageQueryType = z.infer<typeof UsageQuerySchema>;

export const JobsQuerySchema = z.object({
    status: z.enum(['PENDING', 'RUNNING', 'DONE', 'FAILED']).optional(),
    type: z.string().max(60).optional(),
    cursor: z.coerce.number().int().min(0).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional().default(30),
});
export type JobsQueryType = z.infer<typeof JobsQuerySchema>;

export const SummariesQuerySchema = z.object({
    q: z.string().trim().max(100).optional(),
    status: z.enum(['GENERATING', 'READY', 'FAILED', 'NO_SOURCES', 'HIDDEN']).optional(),
    cursor: z.coerce.number().int().min(0).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional().default(30),
});
export type SummariesQueryType = z.infer<typeof SummariesQuerySchema>;
