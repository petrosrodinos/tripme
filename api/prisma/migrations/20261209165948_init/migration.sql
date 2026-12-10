-- CreateEnum
CREATE TYPE "AuthRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('LOGO', 'BANNER', 'IMAGE', 'VIDEO', 'AUDIO', 'PDF', 'DOCUMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "Units" AS ENUM ('METRIC', 'IMPERIAL');

-- CreateEnum
CREATE TYPE "TravelMode" AS ENUM ('WALK', 'BICYCLE', 'DRIVE');

-- CreateEnum
CREATE TYPE "Theme" AS ENUM ('SYSTEM', 'LIGHT', 'DARK');

-- CreateEnum
CREATE TYPE "PlaceCategory" AS ENUM ('LANDMARK', 'MUSEUM', 'RELIGIOUS', 'NATURE', 'VIEWPOINT', 'HISTORIC', 'CULTURE', 'FOOD', 'OTHER');

-- CreateEnum
CREATE TYPE "PlaceSource" AS ENUM ('GOOGLE_PLACES', 'WIKIPEDIA', 'WIKIDATA');

-- CreateEnum
CREATE TYPE "SummaryLength" AS ENUM ('SHORT', 'LONG');

-- CreateEnum
CREATE TYPE "SummaryStatus" AS ENUM ('GENERATING', 'READY', 'FAILED', 'NO_SOURCES', 'HIDDEN');

-- CreateEnum
CREATE TYPE "RouteKind" AS ENUM ('ROUTE', 'DAY_PLAN');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('COMPLETE', 'STREAMING', 'STOPPED', 'FAILED');

-- CreateEnum
CREATE TYPE "OfflinePackSource" AS ENUM ('AREA', 'LIST', 'ROUTE');

-- CreateEnum
CREATE TYPE "OfflinePackStatus" AS ENUM ('BUILDING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "password" TEXT NOT NULL,
    "display_name" TEXT,
    "role" "AuthRole" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_agent" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "last_used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "user_uuid" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "units" "Units" NOT NULL DEFAULT 'METRIC',
    "default_travel_mode" "TravelMode" NOT NULL DEFAULT 'WALK',
    "default_radius_m" INTEGER NOT NULL DEFAULT 1000,
    "default_categories" TEXT[] DEFAULT ARRAY['LANDMARK', 'MUSEUM', 'RELIGIOUS', 'NATURE', 'VIEWPOINT', 'HISTORIC', 'CULTURE']::TEXT[],
    "theme" "Theme" NOT NULL DEFAULT 'SYSTEM',
    "proximity_alerts" BOOLEAN NOT NULL DEFAULT true,
    "visit_suggestions" BOOLEAN NOT NULL DEFAULT true,
    "intro_completed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("user_uuid")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimetype" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL DEFAULT 'LOGO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "places" (
    "id" TEXT NOT NULL,
    "google_place_id" TEXT,
    "wikidata_id" TEXT,
    "wikipedia_title" TEXT,
    "wikipedia_lang" TEXT,
    "name" TEXT NOT NULL,
    "primary_category" "PlaceCategory" NOT NULL DEFAULT 'OTHER',
    "google_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "notability_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "source_flags" "PlaceSource"[] DEFAULT ARRAY[]::"PlaceSource"[],
    "rating" DOUBLE PRECISION,
    "rating_count" INTEGER,
    "thumbnail_ref" TEXT,
    "thumbnail_url" TEXT,
    "google_cached_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "place_source_snapshots" (
    "id" TEXT NOT NULL,
    "place_uuid" TEXT NOT NULL,
    "source" "PlaceSource" NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_url" TEXT,
    "language" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "place_source_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "place_summaries" (
    "id" TEXT NOT NULL,
    "place_uuid" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "length" "SummaryLength" NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "source_refs" JSONB NOT NULL DEFAULT '[]',
    "model" TEXT,
    "prompt_version" TEXT NOT NULL,
    "status" "SummaryStatus" NOT NULL DEFAULT 'GENERATING',
    "error" TEXT,
    "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "place_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "place_lists" (
    "id" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "emoji" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "item_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "place_lists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "place_list_items" (
    "id" TEXT NOT NULL,
    "list_uuid" TEXT NOT NULL,
    "place_uuid" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "snapshot_name" TEXT NOT NULL,
    "snapshot_category" "PlaceCategory" NOT NULL,
    "snapshot_lat" DOUBLE PRECISION NOT NULL,
    "snapshot_lng" DOUBLE PRECISION NOT NULL,
    "snapshot_thumbnail_url" TEXT,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "place_list_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_places" (
    "id" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "place_uuid" TEXT NOT NULL,
    "note" VARCHAR(500),
    "visited" BOOLEAN NOT NULL DEFAULT false,
    "visited_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_photos" (
    "id" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "place_uuid" TEXT NOT NULL,
    "document_uuid" TEXT NOT NULL,
    "caption" TEXT,
    "taken_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journal_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routes" (
    "id" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "RouteKind" NOT NULL DEFAULT 'ROUTE',
    "travel_mode" "TravelMode" NOT NULL,
    "origin" JSONB NOT NULL,
    "destination" JSONB NOT NULL,
    "stops" JSONB NOT NULL DEFAULT '[]',
    "departure_at" TIMESTAMP(3),
    "corridor_m" INTEGER NOT NULL DEFAULT 300,
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "plan_input" JSONB,
    "encoded_polyline" TEXT NOT NULL,
    "distance_m" INTEGER NOT NULL,
    "duration_s" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "place_conversations" (
    "id" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "place_uuid" TEXT NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "message_count" INTEGER NOT NULL DEFAULT 0,
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "place_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "place_conversation_messages" (
    "id" TEXT NOT NULL,
    "conversation_uuid" TEXT NOT NULL,
    "role" "MessageRole" NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "citations" JSONB NOT NULL DEFAULT '[]',
    "status" "MessageStatus" NOT NULL DEFAULT 'COMPLETE',
    "used_web_search" BOOLEAN NOT NULL DEFAULT false,
    "web_search_unavailable" BOOLEAN NOT NULL DEFAULT false,
    "model" TEXT,
    "prompt_version" TEXT,
    "tokens_in" INTEGER,
    "tokens_out" INTEGER,
    "latency_ms" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "place_conversation_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offline_packs" (
    "id" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "source" "OfflinePackSource" NOT NULL,
    "source_id" TEXT,
    "bbox" JSONB NOT NULL,
    "language" TEXT NOT NULL,
    "include_food" BOOLEAN NOT NULL DEFAULT false,
    "status" "OfflinePackStatus" NOT NULL DEFAULT 'BUILDING',
    "place_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "place_count" INTEGER NOT NULL DEFAULT 0,
    "size_bytes" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "built_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "offline_packs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "background_jobs" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "run_after" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMP(3),
    "last_error" TEXT,
    "dedupe_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "background_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_call_logs" (
    "id" TEXT NOT NULL,
    "integration" TEXT NOT NULL,
    "sku" TEXT NOT NULL DEFAULT '',
    "date" DATE NOT NULL,
    "call_count" INTEGER NOT NULL DEFAULT 0,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "cache_hits" INTEGER NOT NULL DEFAULT 0,
    "p95_ms" INTEGER NOT NULL DEFAULT 0,
    "avg_ms" INTEGER NOT NULL DEFAULT 0,
    "tokens" INTEGER NOT NULL DEFAULT 0,
    "last_success_at" TIMESTAMP(3),
    "last_error_at" TIMESTAMP(3),
    "last_error" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_call_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_counters" (
    "id" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "dimension" TEXT NOT NULL DEFAULT '',
    "date" DATE NOT NULL,
    "value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usage_counters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_uuid" TEXT,
    "action" TEXT NOT NULL,
    "target_type" TEXT,
    "target_id" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "ip_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_phone_idx" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_uuid_idx" ON "password_reset_tokens"("user_uuid");

-- CreateIndex
CREATE INDEX "password_reset_tokens_expires_at_idx" ON "password_reset_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_uuid_idx" ON "refresh_tokens"("user_uuid");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "documents_user_uuid_idx" ON "documents"("user_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "places_google_place_id_key" ON "places"("google_place_id");

-- CreateIndex
CREATE UNIQUE INDEX "places_wikidata_id_key" ON "places"("wikidata_id");

-- CreateIndex
CREATE INDEX "places_lat_lng_idx" ON "places"("lat", "lng");

-- CreateIndex
CREATE INDEX "places_wikipedia_lang_wikipedia_title_idx" ON "places"("wikipedia_lang", "wikipedia_title");

-- CreateIndex
CREATE INDEX "place_source_snapshots_expires_at_idx" ON "place_source_snapshots"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "place_source_snapshots_place_uuid_source_language_key" ON "place_source_snapshots"("place_uuid", "source", "language");

-- CreateIndex
CREATE INDEX "place_summaries_status_idx" ON "place_summaries"("status");

-- CreateIndex
CREATE UNIQUE INDEX "place_summaries_place_uuid_language_length_prompt_version_key" ON "place_summaries"("place_uuid", "language", "length", "prompt_version");

-- CreateIndex
CREATE INDEX "place_lists_user_uuid_position_idx" ON "place_lists"("user_uuid", "position");

-- CreateIndex
CREATE UNIQUE INDEX "place_lists_user_uuid_name_key" ON "place_lists"("user_uuid", "name");

-- CreateIndex
CREATE INDEX "place_list_items_list_uuid_position_idx" ON "place_list_items"("list_uuid", "position");

-- CreateIndex
CREATE INDEX "place_list_items_list_uuid_added_at_idx" ON "place_list_items"("list_uuid", "added_at");

-- CreateIndex
CREATE INDEX "place_list_items_place_uuid_idx" ON "place_list_items"("place_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "place_list_items_list_uuid_place_uuid_key" ON "place_list_items"("list_uuid", "place_uuid");

-- CreateIndex
CREATE INDEX "user_places_user_uuid_visited_at_idx" ON "user_places"("user_uuid", "visited_at");

-- CreateIndex
CREATE UNIQUE INDEX "user_places_user_uuid_place_uuid_key" ON "user_places"("user_uuid", "place_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "journal_photos_document_uuid_key" ON "journal_photos"("document_uuid");

-- CreateIndex
CREATE INDEX "journal_photos_user_uuid_place_uuid_idx" ON "journal_photos"("user_uuid", "place_uuid");

-- CreateIndex
CREATE INDEX "routes_user_uuid_updated_at_idx" ON "routes"("user_uuid", "updated_at");

-- CreateIndex
CREATE INDEX "place_conversations_user_uuid_last_message_at_idx" ON "place_conversations"("user_uuid", "last_message_at");

-- CreateIndex
CREATE INDEX "place_conversations_user_uuid_place_uuid_last_message_at_idx" ON "place_conversations"("user_uuid", "place_uuid", "last_message_at");

-- CreateIndex
CREATE INDEX "place_conversation_messages_conversation_uuid_created_at_idx" ON "place_conversation_messages"("conversation_uuid", "created_at");

-- CreateIndex
CREATE INDEX "offline_packs_user_uuid_created_at_idx" ON "offline_packs"("user_uuid", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "background_jobs_dedupe_key_key" ON "background_jobs"("dedupe_key");

-- CreateIndex
CREATE INDEX "background_jobs_status_run_after_idx" ON "background_jobs"("status", "run_after");

-- CreateIndex
CREATE INDEX "background_jobs_type_status_idx" ON "background_jobs"("type", "status");

-- CreateIndex
CREATE INDEX "integration_call_logs_date_idx" ON "integration_call_logs"("date");

-- CreateIndex
CREATE UNIQUE INDEX "integration_call_logs_integration_sku_date_key" ON "integration_call_logs"("integration", "sku", "date");

-- CreateIndex
CREATE INDEX "usage_counters_date_idx" ON "usage_counters"("date");

-- CreateIndex
CREATE UNIQUE INDEX "usage_counters_metric_dimension_date_key" ON "usage_counters"("metric", "dimension", "date");

-- CreateIndex
CREATE INDEX "audit_logs_actor_uuid_created_at_idx" ON "audit_logs"("actor_uuid", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at");

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "place_source_snapshots" ADD CONSTRAINT "place_source_snapshots_place_uuid_fkey" FOREIGN KEY ("place_uuid") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "place_summaries" ADD CONSTRAINT "place_summaries_place_uuid_fkey" FOREIGN KEY ("place_uuid") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "place_lists" ADD CONSTRAINT "place_lists_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "place_list_items" ADD CONSTRAINT "place_list_items_list_uuid_fkey" FOREIGN KEY ("list_uuid") REFERENCES "place_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "place_list_items" ADD CONSTRAINT "place_list_items_place_uuid_fkey" FOREIGN KEY ("place_uuid") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_places" ADD CONSTRAINT "user_places_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_places" ADD CONSTRAINT "user_places_place_uuid_fkey" FOREIGN KEY ("place_uuid") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_photos" ADD CONSTRAINT "journal_photos_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_photos" ADD CONSTRAINT "journal_photos_place_uuid_fkey" FOREIGN KEY ("place_uuid") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_photos" ADD CONSTRAINT "journal_photos_document_uuid_fkey" FOREIGN KEY ("document_uuid") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routes" ADD CONSTRAINT "routes_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "place_conversations" ADD CONSTRAINT "place_conversations_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "place_conversations" ADD CONSTRAINT "place_conversations_place_uuid_fkey" FOREIGN KEY ("place_uuid") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "place_conversation_messages" ADD CONSTRAINT "place_conversation_messages_conversation_uuid_fkey" FOREIGN KEY ("conversation_uuid") REFERENCES "place_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offline_packs" ADD CONSTRAINT "offline_packs_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
