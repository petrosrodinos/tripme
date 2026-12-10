-- AlterTable
ALTER TABLE "places" ADD COLUMN     "city" TEXT,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "country_code" VARCHAR(2),
ADD COLUMN     "locality_checked_at" TIMESTAMP(3);
