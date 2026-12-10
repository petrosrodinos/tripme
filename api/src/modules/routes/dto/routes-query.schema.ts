import { z } from 'zod';

export const RoutesQuerySchema = z.object({
    cursor: z.coerce.number().int().min(0).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
    kind: z.enum(['ROUTE', 'DAY_PLAN']).optional(),
});
export type RoutesQueryType = z.infer<typeof RoutesQuerySchema>;
