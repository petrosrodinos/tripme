import { z } from 'zod';

export const HealthQuerySchema = z.object({
    postgres: z
        .string()
        .optional()
        .transform((value) => value === 'true' || value === '1'),
});

export type HealthQueryType = z.infer<typeof HealthQuerySchema>;
