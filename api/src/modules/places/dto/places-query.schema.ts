import { z } from 'zod';
import { CATEGORY_IDS } from '@/shared/config/categories/categories.config';
import { Limits } from '@/shared/config/limits/limits.config';

export const latSchema = z.coerce.number().min(-90).max(90);
export const lngSchema = z.coerce.number().min(-180).max(180);
const optionalBool = z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1');
const lang = z.string().max(5).optional().default('en');

/** Snaps a radius to the nearest allowed value (§3.3). */
const radius = z.coerce
    .number()
    .optional()
    .transform((v) => {
        const r = v ?? Limits.nearby.defaultRadius;
        return (Limits.nearby.radii as readonly number[]).reduce((best, x) => (Math.abs(x - r) < Math.abs(best - r) ? x : best), Limits.nearby.defaultRadius);
    });

const categories = z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((s) => s.trim().toUpperCase()) : []))
    .pipe(z.array(z.enum(CATEGORY_IDS as [string, ...string[]])));

export const NearbyQuerySchema = z.object({
    lat: latSchema,
    lng: lngSchema,
    radius,
    categories,
    sort: z.enum(['recommended', 'nearest', 'top_rated']).optional().default('recommended'),
    lang,
    boost_indoor: optionalBool,
    limit: z.coerce.number().int().min(1).max(200).optional().default(100),
    cursor: z.coerce.number().int().min(0).optional(),
});
export type NearbyQueryType = z.infer<typeof NearbyQuerySchema>;

export const SearchQuerySchema = z.object({
    q: z.string().trim().min(2).max(120),
    lat: latSchema.optional(),
    lng: lngSchema.optional(),
    lang,
});
export type SearchQueryType = z.infer<typeof SearchQuerySchema>;

export const AutocompleteQuerySchema = z.object({
    input: z.string().trim().min(2).max(120),
    session_token: z.string().max(100).optional(),
    lat: latSchema.optional(),
    lng: lngSchema.optional(),
    lang,
});
export type AutocompleteQueryType = z.infer<typeof AutocompleteQuerySchema>;

export const PlaceDetailsQuerySchema = z.object({ lang, lat: latSchema.optional(), lng: lngSchema.optional() });
export type PlaceDetailsQueryType = z.infer<typeof PlaceDetailsQuerySchema>;

export const SummaryQuerySchema = z.object({
    lang,
    length: z
        .string()
        .optional()
        .default('short')
        .transform((v) => (v.toLowerCase() === 'long' ? 'LONG' : 'SHORT') as 'SHORT' | 'LONG'),
    stream: optionalBool,
});
export type SummaryQueryType = z.infer<typeof SummaryQuerySchema>;

export const PhotoQuerySchema = z.object({
    w: z.coerce.number().int().min(64).max(1600).default(400),
    exp: z.coerce.number().int(),
    sig: z.string().min(10).max(64),
});
export type PhotoQueryType = z.infer<typeof PhotoQuerySchema>;
