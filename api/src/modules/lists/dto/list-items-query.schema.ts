import { z } from 'zod';
import { CATEGORY_IDS } from '@/shared/config/categories/categories.config';

export const ListItemsQuerySchema = z.object({
    cursor: z.coerce.number().int().min(0).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional().default(50),
    sort: z.enum(['added', 'name', 'distance', 'custom']).optional().default('added'),
    q: z.string().trim().max(100).optional(),
    category: z.enum(CATEGORY_IDS as [string, ...string[]]).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
});
export type ListItemsQueryType = z.infer<typeof ListItemsQuerySchema>;
