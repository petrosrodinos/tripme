# TripMe — Implementation Plan

Working plan derived from `docs/Product_Specification.md`. Engineering rules: `.claude/skills/build-app-from-spec/SKILL.md`, `.cursor/rules/*.mdc`, `DESIGN.MD`.

## Stack (existing template, extended)

- **API** (`api/`): NestJS 12, Prisma 7 (Postgres), AI SDK (`ai` + `@ai-sdk/openai`), GCS storage. Removed per spec §6.4: Redis, Bull, BullMQ, Bull Board (plus unused template integrations: GraphQL, Elasticsearch, Stripe, Twilio, SMTP).
- **App** (`app/`): React 19 + Vite + Tailwind v4 + shadcn/ui, TanStack Query (persisted to IndexedDB), Zustand, Google Maps JS (Advanced Markers), `vite-plugin-pwa`.

## Data model

All entities from spec §6.1 plus `RefreshToken` (per-device sessions, so logging out on one device does not affect others). Coordinates are plain floats; geo queries are bounding box in Prisma + Haversine in code (`shared/utils/geo`).

## API modules

| Area | Module / integration |
|---|---|
| Infra | `core/jobs` (Postgres `BackgroundJob` worker: event-emitter + `@Interval` claim loop + `@Cron` housekeeping), `shared/services/cache` (in-memory), `@nestjs/throttler`, `modules/audit`, `modules/metrics` (IntegrationCallLog, budgets, circuit breakers) |
| Integrations | `integrations/google-places`, `google-routes`, `google-static-maps`, `wikimedia` (Wikipedia + Wikidata), `weather` (Open-Meteo), `ai` (text, stream, structured, vision, web search tool) |
| Features | `auth` (+refresh/logout), `users` (`/me`, preferences, account deletion), `places` (nearby, search, autocomplete, details, summary, photos, identify), `conversations` (Q&A SSE), `lists`, `journal` (`/me/places`, photos, recap, CSV/GPX), `routes` (compute, POIs along route, schedule, fix, saved), `day-plans` (SSE), `weather`, `offline-packs`, `admin` |

Cross-cutting: every external call goes through `IntegrationCallService.track()` (timeouts, retries w/ backoff, circuit breaker, daily budget, aggregated stats). Every user resource query is scoped by `user_uuid`.

## App structure

- Shell: mobile bottom tab bar + bottom sheet (peek/half/full); desktop nav rail + 400px side panel + map; tablet collapsible panel.
- Screens: Explore (map, nearby list, filters, place sheet, Q&A), Routes (planner, timeline, schedule/fix, saved routes, day planner), Saved (lists, list detail, journal, recap), Profile (settings, conversations, offline areas), Admin.
- Offline: `PersistQueryClientProvider` + IndexedDB, `networkMode: 'offlineFirst'`, mutation defaults for replay, pack seeding under the online query keys, service worker for shell/fonts/thumbnails.

## Phases

1. Foundation — remove Redis/Bull, schema + migration, job worker, auth refresh/logout, preferences, default Favorites list, app shell + map + live location.
2. Nearby — Places + Wikipedia, dedup, caching, markers, list, filters.
3. Place details & AI summaries — Wikidata facts, summary generation (stream + dedupe), pre-warm jobs, attributions.
4. Ask about a place — conversations, SSE answers, web search, citations.
5. Lists & journal.
6. Routes & opening hours.
7. Weather & light.
8. AI day planner.
9. Photo lookup.
10. PWA, offline packs, admin, hardening.

## Assumptions (beyond spec §11)

- Access tokens are short-lived (15 min) JWTs; refresh tokens are opaque, hashed, rotated, one per device (30 days).
- Spec auth paths are served at the template's existing paths (`/auth/email/register`, `/auth/email/login`) plus `/auth/refresh` and `/auth/logout`.
- AI models default to OpenAI and are configured by env (`AI_SUMMARY_MODEL`, `AI_QA_MODEL`, `AI_PLANNER_MODEL`, `AI_VISION_MODEL`); web search uses OpenAI's native web-search tool through the AI SDK.
- Time zones for schedules come from Google Places `utcOffsetMinutes`; without it, the API falls back to the Google Time Zone API.
