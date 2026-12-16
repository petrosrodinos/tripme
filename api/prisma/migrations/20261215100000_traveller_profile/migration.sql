-- One record per person for emergency and health details.
-- Before: a traveller's emergency card (emergency_cards, keyed by account) and, separately, copies of the same
-- kinds of fields on each agency customer. After: emergency_cards is the single record; a customer points at it.

-- 1. emergency_cards gets its own id (a profile can exist before its person has an account) and the extra fields.
ALTER TABLE "emergency_cards" DROP CONSTRAINT "emergency_cards_pkey";
ALTER TABLE "emergency_cards" ADD COLUMN "id" TEXT;
UPDATE "emergency_cards" SET "id" = gen_random_uuid()::text;
ALTER TABLE "emergency_cards" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "emergency_cards" ADD CONSTRAINT "emergency_cards_pkey" PRIMARY KEY ("id");
ALTER TABLE "emergency_cards" ALTER COLUMN "user_uuid" DROP NOT NULL;
CREATE UNIQUE INDEX "emergency_cards_user_uuid_key" ON "emergency_cards"("user_uuid");
ALTER TABLE "emergency_cards" ADD COLUMN "date_of_birth" DATE;
ALTER TABLE "emergency_cards" ADD COLUMN "nationality" TEXT;
ALTER TABLE "emergency_cards" ADD COLUMN "preferred_language" TEXT;
ALTER TABLE "emergency_cards" ADD COLUMN "dietary" TEXT;
ALTER TABLE "emergency_cards" ADD COLUMN "emergency_contact_relation" TEXT;

-- 2. Customers point at their profile.
ALTER TABLE "agency_customers" ADD COLUMN "profile_uuid" TEXT;

-- 3. Customers with an account: their details go into the account's card. Where both have a value the card
--    (the traveller's own) wins; the most recently edited customer record fills the gaps.
CREATE TEMP TABLE "_customer_profile_src" AS
SELECT DISTINCT ON ("user_uuid")
    "user_uuid", "date_of_birth", "nationality", "preferred_language",
    "emergency_contact_name", "emergency_contact_relation", "emergency_contact_phone",
    "allergies", "dietary", "medical_notes"
FROM "agency_customers"
WHERE "user_uuid" IS NOT NULL
  AND ("date_of_birth" IS NOT NULL OR "nationality" IS NOT NULL OR "preferred_language" IS NOT NULL
       OR "emergency_contact_name" IS NOT NULL OR "emergency_contact_relation" IS NOT NULL OR "emergency_contact_phone" IS NOT NULL
       OR "allergies" IS NOT NULL OR "dietary" IS NOT NULL OR "medical_notes" IS NOT NULL)
ORDER BY "user_uuid", "updated_at" DESC;

UPDATE "emergency_cards" e SET
    "date_of_birth" = COALESCE(e."date_of_birth", s."date_of_birth"),
    "nationality" = COALESCE(e."nationality", s."nationality"),
    "preferred_language" = COALESCE(e."preferred_language", s."preferred_language"),
    "dietary" = COALESCE(e."dietary", s."dietary"),
    "emergency_contact_name" = COALESCE(e."emergency_contact_name", s."emergency_contact_name"),
    "emergency_contact_relation" = COALESCE(e."emergency_contact_relation", s."emergency_contact_relation"),
    "emergency_contact_phone" = COALESCE(e."emergency_contact_phone", s."emergency_contact_phone"),
    "allergies" = COALESCE(e."allergies", s."allergies"),
    "medical_notes" = COALESCE(e."medical_notes", s."medical_notes")
FROM "_customer_profile_src" s
WHERE e."user_uuid" = s."user_uuid";

INSERT INTO "emergency_cards" ("id", "user_uuid", "date_of_birth", "nationality", "preferred_language", "dietary",
    "emergency_contact_name", "emergency_contact_relation", "emergency_contact_phone", "allergies", "medical_notes", "updated_at")
SELECT gen_random_uuid()::text, s."user_uuid", s."date_of_birth", s."nationality", s."preferred_language", s."dietary",
    s."emergency_contact_name", s."emergency_contact_relation", s."emergency_contact_phone", s."allergies", s."medical_notes", CURRENT_TIMESTAMP
FROM "_customer_profile_src" s
WHERE NOT EXISTS (SELECT 1 FROM "emergency_cards" e WHERE e."user_uuid" = s."user_uuid");

UPDATE "agency_customers" c SET "profile_uuid" = e."id"
FROM "emergency_cards" e
WHERE c."user_uuid" IS NOT NULL AND e."user_uuid" = c."user_uuid";

DROP TABLE "_customer_profile_src";

-- 4. Customers without an account: each gets a profile of its own (adopted by the account if they sign up).
CREATE TEMP TABLE "_customer_profile_orphans" AS
SELECT "id" AS "customer_id", gen_random_uuid()::text AS "profile_id",
    "date_of_birth", "nationality", "preferred_language", "dietary",
    "emergency_contact_name", "emergency_contact_relation", "emergency_contact_phone", "allergies", "medical_notes"
FROM "agency_customers"
WHERE "user_uuid" IS NULL
  AND ("date_of_birth" IS NOT NULL OR "nationality" IS NOT NULL OR "preferred_language" IS NOT NULL
       OR "emergency_contact_name" IS NOT NULL OR "emergency_contact_relation" IS NOT NULL OR "emergency_contact_phone" IS NOT NULL
       OR "allergies" IS NOT NULL OR "dietary" IS NOT NULL OR "medical_notes" IS NOT NULL);

INSERT INTO "emergency_cards" ("id", "date_of_birth", "nationality", "preferred_language", "dietary",
    "emergency_contact_name", "emergency_contact_relation", "emergency_contact_phone", "allergies", "medical_notes", "updated_at")
SELECT "profile_id", "date_of_birth", "nationality", "preferred_language", "dietary",
    "emergency_contact_name", "emergency_contact_relation", "emergency_contact_phone", "allergies", "medical_notes", CURRENT_TIMESTAMP
FROM "_customer_profile_orphans";

UPDATE "agency_customers" c SET "profile_uuid" = o."profile_id"
FROM "_customer_profile_orphans" o
WHERE c."id" = o."customer_id";

DROP TABLE "_customer_profile_orphans";

-- 5. The duplicate columns go.
ALTER TABLE "agency_customers" DROP COLUMN "date_of_birth";
ALTER TABLE "agency_customers" DROP COLUMN "nationality";
ALTER TABLE "agency_customers" DROP COLUMN "preferred_language";
ALTER TABLE "agency_customers" DROP COLUMN "emergency_contact_name";
ALTER TABLE "agency_customers" DROP COLUMN "emergency_contact_relation";
ALTER TABLE "agency_customers" DROP COLUMN "emergency_contact_phone";
ALTER TABLE "agency_customers" DROP COLUMN "allergies";
ALTER TABLE "agency_customers" DROP COLUMN "dietary";
ALTER TABLE "agency_customers" DROP COLUMN "medical_notes";

CREATE INDEX "agency_customers_profile_uuid_idx" ON "agency_customers"("profile_uuid");
ALTER TABLE "agency_customers" ADD CONSTRAINT "agency_customers_profile_uuid_fkey" FOREIGN KEY ("profile_uuid") REFERENCES "emergency_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;
