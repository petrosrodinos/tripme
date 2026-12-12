import { z } from 'zod';

export const TripQuerySchema = z.object({
    when: z.enum(['upcoming', 'ongoing', 'past', 'all']).optional().default('all'),
    page: z
        .string()
        .optional()
        .transform((v) => Math.max(1, v ? parseInt(v, 10) || 1 : 1)),
    limit: z
        .string()
        .optional()
        .transform((v) => Math.min(100, Math.max(1, v ? parseInt(v, 10) || 20 : 20))),
});

export type TripQueryType = z.infer<typeof TripQuerySchema>;
