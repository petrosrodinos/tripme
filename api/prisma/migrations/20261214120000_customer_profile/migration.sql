-- Agency CRM: the profile an agency keeps on a customer (emergency contact, allergies, diet, health notes).
ALTER TABLE "agency_customers" ADD COLUMN "date_of_birth" DATE;
ALTER TABLE "agency_customers" ADD COLUMN "nationality" TEXT;
ALTER TABLE "agency_customers" ADD COLUMN "preferred_language" TEXT;
ALTER TABLE "agency_customers" ADD COLUMN "emergency_contact_name" TEXT;
ALTER TABLE "agency_customers" ADD COLUMN "emergency_contact_relation" TEXT;
ALTER TABLE "agency_customers" ADD COLUMN "emergency_contact_phone" TEXT;
ALTER TABLE "agency_customers" ADD COLUMN "allergies" TEXT;
ALTER TABLE "agency_customers" ADD COLUMN "dietary" TEXT;
ALTER TABLE "agency_customers" ADD COLUMN "medical_notes" TEXT;
