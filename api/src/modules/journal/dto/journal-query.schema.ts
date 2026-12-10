import { z } from 'zod';

const isoDate = z
    .string()
    .datetime({ offset: true })
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/));

export const JournalQuerySchema = z.object({
    from: isoDate.optional(),
    to: isoDate.optional(),
    cursor: z.coerce.number().int().min(0).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional().default(30),
});
export type JournalQueryType = z.infer<typeof JournalQuerySchema>;

export const RecapQuerySchema = z.object({
    from: isoDate.optional(),
    to: isoDate.optional(),
    list_id: z.string().uuid().or(z.literal('default')).optional(),
});
export type RecapQueryType = z.infer<typeof RecapQuerySchema>;
