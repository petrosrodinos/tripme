-- CreateEnum
CREATE TYPE "ItineraryKind" AS ENUM ('STOP', 'MEETING', 'MEAL', 'HOTEL', 'TRANSFER', 'FREE_TIME');

-- CreateEnum
CREATE TYPE "TripAlertKind" AS ENUM ('SOS', 'DRIFT', 'MISSED_MEETING', 'WEATHER');

-- CreateEnum
CREATE TYPE "PartnerRequestStatus" AS ENUM ('REQUESTED', 'CONFIRMED', 'DECLINED', 'CANCELLED');

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "app_name" TEXT,
ADD COLUMN     "brand_color" TEXT,
ADD COLUMN     "custom_domain" TEXT,
ADD COLUMN     "logo_path" TEXT,
ADD COLUMN     "review_url" TEXT,
ADD COLUMN     "support_phone" TEXT,
ADD COLUMN     "website" TEXT;

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "drift_alert_m" INTEGER,
ADD COLUMN     "next_trip_text" TEXT,
ADD COLUMN     "next_trip_title" TEXT,
ADD COLUMN     "next_trip_url" TEXT,
ADD COLUMN     "recap_sent_at" TIMESTAMP(3),
ADD COLUMN     "review_url" TEXT;

-- CreateTable
CREATE TABLE "agency_customers" (
    "id" TEXT NOT NULL,
    "org_uuid" TEXT NOT NULL,
    "user_uuid" TEXT,
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agency_customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_entries" (
    "id" TEXT NOT NULL,
    "org_uuid" TEXT NOT NULL,
    "trip_uuid" TEXT,
    "title" VARCHAR(120) NOT NULL,
    "body" TEXT NOT NULL,
    "created_by_uuid" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itinerary_items" (
    "id" TEXT NOT NULL,
    "trip_uuid" TEXT NOT NULL,
    "group_uuid" TEXT,
    "day" DATE NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "kind" "ItineraryKind" NOT NULL DEFAULT 'STOP',
    "title" VARCHAR(120) NOT NULL,
    "notes" TEXT,
    "place_name" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "address" TEXT,
    "local_address" TEXT,
    "place_id" TEXT,
    "outdoor" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "itinerary_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_announcements" (
    "id" TEXT NOT NULL,
    "trip_uuid" TEXT NOT NULL,
    "group_uuid" TEXT,
    "author_uuid" TEXT,
    "body" VARCHAR(500) NOT NULL,
    "sms_fallback" BOOLEAN NOT NULL DEFAULT false,
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "push_sent" INTEGER NOT NULL DEFAULT 0,
    "sms_sent" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_alerts" (
    "id" TEXT NOT NULL,
    "trip_uuid" TEXT NOT NULL,
    "group_uuid" TEXT,
    "user_uuid" TEXT,
    "kind" "TripAlertKind" NOT NULL,
    "message" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "dedupe_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),
    "resolved_by_uuid" TEXT,

    CONSTRAINT "trip_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emergency_cards" (
    "user_uuid" TEXT NOT NULL,
    "full_name" TEXT,
    "insurance_provider" TEXT,
    "insurance_policy" TEXT,
    "insurance_phone" TEXT,
    "allergies" TEXT,
    "medications" TEXT,
    "medical_notes" TEXT,
    "blood_type" TEXT,
    "emergency_contact_name" TEXT,
    "emergency_contact_phone" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "emergency_cards_pkey" PRIMARY KEY ("user_uuid")
);

-- CreateTable
CREATE TABLE "partner_places" (
    "id" TEXT NOT NULL,
    "org_uuid" TEXT NOT NULL,
    "trip_uuid" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "price_text" TEXT,
    "booking_url" TEXT,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "address" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_requests" (
    "id" TEXT NOT NULL,
    "partner_uuid" TEXT NOT NULL,
    "trip_uuid" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "note" VARCHAR(500),
    "status" "PartnerRequestStatus" NOT NULL DEFAULT 'REQUESTED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_questions" (
    "id" TEXT NOT NULL,
    "trip_uuid" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "failed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_questions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agency_customers_org_uuid_updated_at_idx" ON "agency_customers"("org_uuid", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "agency_customers_org_uuid_user_uuid_key" ON "agency_customers"("org_uuid", "user_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "agency_customers_org_uuid_email_key" ON "agency_customers"("org_uuid", "email");

-- CreateIndex
CREATE UNIQUE INDEX "agency_customers_org_uuid_phone_key" ON "agency_customers"("org_uuid", "phone");

-- CreateIndex
CREATE INDEX "knowledge_entries_org_uuid_trip_uuid_idx" ON "knowledge_entries"("org_uuid", "trip_uuid");

-- CreateIndex
CREATE INDEX "itinerary_items_trip_uuid_day_idx" ON "itinerary_items"("trip_uuid", "day");

-- CreateIndex
CREATE INDEX "trip_announcements_trip_uuid_created_at_idx" ON "trip_announcements"("trip_uuid", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "trip_alerts_dedupe_key_key" ON "trip_alerts"("dedupe_key");

-- CreateIndex
CREATE INDEX "trip_alerts_trip_uuid_resolved_at_idx" ON "trip_alerts"("trip_uuid", "resolved_at");

-- CreateIndex
CREATE INDEX "trip_alerts_user_uuid_kind_resolved_at_idx" ON "trip_alerts"("user_uuid", "kind", "resolved_at");

-- CreateIndex
CREATE INDEX "partner_places_org_uuid_trip_uuid_idx" ON "partner_places"("org_uuid", "trip_uuid");

-- CreateIndex
CREATE INDEX "partner_requests_trip_uuid_status_idx" ON "partner_requests"("trip_uuid", "status");

-- CreateIndex
CREATE UNIQUE INDEX "partner_requests_partner_uuid_trip_uuid_user_uuid_key" ON "partner_requests"("partner_uuid", "trip_uuid", "user_uuid");

-- CreateIndex
CREATE INDEX "trip_questions_trip_uuid_user_uuid_created_at_idx" ON "trip_questions"("trip_uuid", "user_uuid", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_custom_domain_key" ON "organizations"("custom_domain");

-- AddForeignKey
ALTER TABLE "agency_customers" ADD CONSTRAINT "agency_customers_org_uuid_fkey" FOREIGN KEY ("org_uuid") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_customers" ADD CONSTRAINT "agency_customers_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_org_uuid_fkey" FOREIGN KEY ("org_uuid") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_trip_uuid_fkey" FOREIGN KEY ("trip_uuid") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_trip_uuid_fkey" FOREIGN KEY ("trip_uuid") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_group_uuid_fkey" FOREIGN KEY ("group_uuid") REFERENCES "travel_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_announcements" ADD CONSTRAINT "trip_announcements_trip_uuid_fkey" FOREIGN KEY ("trip_uuid") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_announcements" ADD CONSTRAINT "trip_announcements_group_uuid_fkey" FOREIGN KEY ("group_uuid") REFERENCES "travel_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_alerts" ADD CONSTRAINT "trip_alerts_trip_uuid_fkey" FOREIGN KEY ("trip_uuid") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_alerts" ADD CONSTRAINT "trip_alerts_group_uuid_fkey" FOREIGN KEY ("group_uuid") REFERENCES "travel_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_alerts" ADD CONSTRAINT "trip_alerts_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_cards" ADD CONSTRAINT "emergency_cards_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_places" ADD CONSTRAINT "partner_places_org_uuid_fkey" FOREIGN KEY ("org_uuid") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_places" ADD CONSTRAINT "partner_places_trip_uuid_fkey" FOREIGN KEY ("trip_uuid") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_requests" ADD CONSTRAINT "partner_requests_partner_uuid_fkey" FOREIGN KEY ("partner_uuid") REFERENCES "partner_places"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_requests" ADD CONSTRAINT "partner_requests_trip_uuid_fkey" FOREIGN KEY ("trip_uuid") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_requests" ADD CONSTRAINT "partner_requests_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_questions" ADD CONSTRAINT "trip_questions_trip_uuid_fkey" FOREIGN KEY ("trip_uuid") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_questions" ADD CONSTRAINT "trip_questions_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill the CRM: travellers already in agency trip groups, then pending email/phone invites.
INSERT INTO "agency_customers" ("id", "org_uuid", "user_uuid", "name", "email", "phone", "created_at", "updated_at")
SELECT gen_random_uuid(), t."org_uuid", u."id", u."display_name", lower(u."email"), u."phone", min(gm."joined_at"), now()
FROM "group_members" gm
JOIN "travel_groups" g ON g."id" = gm."group_uuid"
JOIN "trips" t ON t."id" = g."trip_uuid"
JOIN "users" u ON u."id" = gm."user_uuid"
WHERE gm."role" <> 'GUIDE'
GROUP BY t."org_uuid", u."id", u."display_name", u."email", u."phone"
ON CONFLICT DO NOTHING;

INSERT INTO "agency_customers" ("id", "org_uuid", "name", "email", "phone", "created_at", "updated_at")
SELECT DISTINCT ON (t."org_uuid", coalesce(lower(i."email"), i."phone")) gen_random_uuid(), t."org_uuid", i."name", lower(i."email"), i."phone", i."created_at", now()
FROM "group_invites" i
JOIN "travel_groups" g ON g."id" = i."group_uuid"
JOIN "trips" t ON t."id" = g."trip_uuid"
WHERE i."status" = 'PENDING' AND (i."email" IS NOT NULL OR i."phone" IS NOT NULL)
ORDER BY t."org_uuid", coalesce(lower(i."email"), i."phone"), i."created_at"
ON CONFLICT DO NOTHING;
