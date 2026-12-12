-- CreateEnum
CREATE TYPE "OrgRole" AS ENUM ('OWNER', 'GUIDE');

-- CreateEnum
CREATE TYPE "ArrivalSource" AS ENUM ('AUTO', 'MANUAL');

-- AlterEnum
ALTER TYPE "GroupRole" ADD VALUE 'GUIDE';

-- AlterTable
ALTER TABLE "travel_groups" ADD COLUMN     "join_token" TEXT,
ADD COLUMN     "trip_uuid" TEXT;

-- AlterTable
ALTER TABLE "group_meeting_points" ADD COLUMN     "meet_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "group_invites" ADD COLUMN     "email" TEXT,
ADD COLUMN     "name" TEXT,
ALTER COLUMN "phone" DROP NOT NULL;

-- CreateTable
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_members" (
    "id" TEXT NOT NULL,
    "org_uuid" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "role" "OrgRole" NOT NULL DEFAULT 'GUIDE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" TEXT NOT NULL,
    "org_uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group_arrivals" (
    "group_uuid" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "source" "ArrivalSource" NOT NULL,
    "marked_by_uuid" TEXT,
    "arrived_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_arrivals_pkey" PRIMARY KEY ("group_uuid","user_uuid")
);

-- CreateIndex
CREATE INDEX "organization_members_user_uuid_idx" ON "organization_members"("user_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "organization_members_org_uuid_user_uuid_key" ON "organization_members"("org_uuid", "user_uuid");

-- CreateIndex
CREATE INDEX "trips_org_uuid_starts_on_idx" ON "trips"("org_uuid", "starts_on");

-- CreateIndex
CREATE UNIQUE INDEX "travel_groups_join_token_key" ON "travel_groups"("join_token");

-- CreateIndex
CREATE INDEX "travel_groups_trip_uuid_idx" ON "travel_groups"("trip_uuid");

-- CreateIndex
CREATE INDEX "group_invites_email_status_idx" ON "group_invites"("email", "status");

-- AddForeignKey
ALTER TABLE "travel_groups" ADD CONSTRAINT "travel_groups_trip_uuid_fkey" FOREIGN KEY ("trip_uuid") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_org_uuid_fkey" FOREIGN KEY ("org_uuid") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_org_uuid_fkey" FOREIGN KEY ("org_uuid") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_arrivals" ADD CONSTRAINT "group_arrivals_group_uuid_fkey" FOREIGN KEY ("group_uuid") REFERENCES "travel_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_arrivals" ADD CONSTRAINT "group_arrivals_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

