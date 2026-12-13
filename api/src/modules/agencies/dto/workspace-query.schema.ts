import { z } from 'zod';

const page = z
    .string()
    .optional()
    .transform((v) => Math.max(1, v ? parseInt(v, 10) || 1 : 1));
const limit = z
    .string()
    .optional()
    .transform((v) => Math.min(100, Math.max(1, v ? parseInt(v, 10) || 25 : 25)));

export const CustomerQuerySchema = z.object({
    q: z.string().trim().max(100).optional(),
    tag: z.string().trim().max(30).optional(),
    trip_id: z.string().uuid().optional(),
    /** Only customers on two or more trips. */
    repeat: z
        .enum(['true', 'false'])
        .optional()
        .transform((v) => v === 'true'),
    page,
    limit,
});
export type CustomerQueryType = z.infer<typeof CustomerQuerySchema>;

export const AlertQuerySchema = z.object({
    status: z.enum(['open', 'resolved', 'all']).optional().default('open'),
    trip_id: z.string().uuid().optional(),
    page,
    limit,
});
export type AlertQueryType = z.infer<typeof AlertQuerySchema>;

export const KnowledgeQuerySchema = z.object({
    /** Entries for this trip only; leave out for the agency-wide ones. */
    trip_id: z.string().uuid().optional(),
});
export type KnowledgeQueryType = z.infer<typeof KnowledgeQuerySchema>;

export const PartnerQuerySchema = z.object({
    trip_id: z.string().uuid().optional(),
});
export type PartnerQueryType = z.infer<typeof PartnerQuerySchema>;
