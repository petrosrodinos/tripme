import { z } from 'zod';

export const PackDataQuerySchema = z.object({ cursor: z.coerce.number().int().min(0).optional() });
export type PackDataQueryType = z.infer<typeof PackDataQuerySchema>;
