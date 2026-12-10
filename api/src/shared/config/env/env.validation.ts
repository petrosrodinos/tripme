import { z } from 'zod';
import { parseCorsUrls } from '../cors';

const bool = (fallback: boolean) => z.preprocess((v) => (v === undefined || v === '' ? fallback : v === true || v === 'true' || v === '1'), z.boolean());

const EnvSchema = z.object({
    NODE_ENV: z.enum(['local', 'development', 'test', 'staging', 'production']),
    PORT: z.coerce.number().default(3000),
    APP_URL: z.string().url().optional(),
    LANDING_URL: z.string().url().optional(),
    CORS_URLS: z.preprocess(parseCorsUrls, z.array(z.string().url()).optional()),
    API_URL: z.string().url().optional(),
    DATABASE_URL: z.string().url(),

    JWT_SECRET: z.string().min(1),
    JWT_EXPIRATION_TIME: z.string().optional(),
    ACCESS_TOKEN_TTL: z.string().default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),

    RESEND_API_KEY: z.string().optional(),
    RESEND_FROM: z.string().optional(),
    ADMIN_EMAILS: z.string().optional(),
    WIKIMEDIA_CONTACT: z.string().optional(),
    SWAGGER_ENABLED: z.string().optional(),

    GOOGLE_MAPS_API_KEY: z.string().optional(),
    GCS_PROJECT_ID: z.string().optional(),
    GCS_BUCKET_NAME: z.string().optional(),
    GCS_CREDENTIALS_JSON_BASE64: z.string().optional(),
    GCS_CREDENTIALS: z.string().optional(),

    OPENAI_API_KEY: z.string().optional(),
    AI_ENABLED: bool(true),
    AI_SUMMARY_MODEL: z.string().default('gpt-5.4-mini'),
    AI_QA_MODEL: z.string().default('gpt-5.4-mini'),
    AI_PLANNER_MODEL: z.string().default('gpt-5.4-mini'),
    AI_VISION_MODEL: z.string().default('gpt-5.4-mini'),
    WEB_SEARCH_ENABLED: bool(true),

    WEATHER_API_URL: z.string().url().default('https://api.open-meteo.com/v1/forecast'),

    // Web Push (rain alerts). Generate with `npx web-push generate-vapid-keys`; push is off when unset.
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    VAPID_SUBJECT: z.string().default('https://tripme.logiqdev.com'),

    // Daily budgets per external API (calls/day). 0 = unlimited.
    BUDGET_GOOGLE_PLACES_DAILY: z.coerce.number().default(20000),
    BUDGET_GOOGLE_ROUTES_DAILY: z.coerce.number().default(10000),
    BUDGET_GOOGLE_STATIC_MAPS_DAILY: z.coerce.number().default(2000),
    BUDGET_AI_DAILY: z.coerce.number().default(20000),
    BUDGET_WEB_SEARCH_DAILY: z.coerce.number().default(2000),
    BUDGET_WEATHER_DAILY: z.coerce.number().default(9000),

    JOB_WORKER_INTERVAL_MS: z.coerce.number().default(5000),
    JOB_WORKER_CONCURRENCY: z.coerce.number().default(3),
    JOB_WORKER_ENABLED: bool(true),
});

export function validateEnv(config: Record<string, unknown>) {
    const parsed = EnvSchema.safeParse(config);

    if (!parsed.success) {
        console.error(parsed.error.format());
        throw new Error('Invalid environment variables');
    }

    return parsed.data;
}

export type EnvConfig = z.infer<typeof EnvSchema>;
