-- Custom domain setup and verification (spec §12.9): ownership TXT + routing CNAME, polled until live.
ALTER TABLE "organizations" ADD COLUMN "custom_domain_status" TEXT NOT NULL DEFAULT 'none';
ALTER TABLE "organizations" ADD COLUMN "custom_domain_token" TEXT;
ALTER TABLE "organizations" ADD COLUMN "custom_domain_set_at" TIMESTAMP(3);
ALTER TABLE "organizations" ADD COLUMN "custom_domain_checked_at" TIMESTAMP(3);
ALTER TABLE "organizations" ADD COLUMN "custom_domain_verified_at" TIMESTAMP(3);
ALTER TABLE "organizations" ADD COLUMN "custom_domain_check" JSONB;

-- Domains entered before verification existed: they now need their DNS records checked like new ones.
UPDATE "organizations"
SET "custom_domain_status" = 'pending',
    "custom_domain_token" = substr(md5(random()::text || id), 1, 24),
    "custom_domain_set_at" = CURRENT_TIMESTAMP
WHERE "custom_domain" IS NOT NULL;
