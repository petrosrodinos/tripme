-- Team member profile: what the agency keeps on each guide or owner.
ALTER TABLE "organization_members" ADD COLUMN "job_title" TEXT;
ALTER TABLE "organization_members" ADD COLUMN "languages" TEXT;
ALTER TABLE "organization_members" ADD COLUMN "notes" TEXT;
