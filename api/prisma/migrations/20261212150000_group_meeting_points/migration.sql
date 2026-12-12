-- CreateTable
CREATE TABLE "group_meeting_points" (
    "group_uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "address" TEXT,
    "place_id" TEXT,
    "google_place_id" TEXT,
    "set_by_uuid" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "group_meeting_points_pkey" PRIMARY KEY ("group_uuid")
);

-- AddForeignKey
ALTER TABLE "group_meeting_points" ADD CONSTRAINT "group_meeting_points_group_uuid_fkey" FOREIGN KEY ("group_uuid") REFERENCES "travel_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_meeting_points" ADD CONSTRAINT "group_meeting_points_set_by_uuid_fkey" FOREIGN KEY ("set_by_uuid") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
