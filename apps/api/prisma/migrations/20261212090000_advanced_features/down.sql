-- Manual rollback for 20261212090000_advanced_features. Prisma does not run this file.
-- Run it with psql, then delete the migration's row from "_prisma_migrations".
-- Reports that use a reason or status added by this migration are mapped back first.

DROP TABLE IF EXISTS "ContentReport", "RoommateMessage", "RoommateRequest", "RoommateProfile",
  "ReviewEvent", "PropertyReview", "ApplicationEvent", "HousingApplication", "ViewingEvent",
  "ViewingAppointment", "ViewingSlot", "ReportAttachment", "ReportEvent", "VerificationEvent",
  "VerificationDocument", "LandlordVerification", "NotificationPreference" CASCADE;

DROP TYPE IF EXISTS "ContentReportStatus", "ContentReportReason", "RoommateRequestStatus",
  "RoommateProfileStatus", "Smoking", "GuestHabit", "NoiseLevel", "Tidiness", "SleepHabit",
  "RoomSharing", "PropertyReviewStatus", "ReviewBasis", "ApplicationStatus", "Party",
  "ViewingStatus", "DocumentKind", "PropertyRole", "IdDocumentType";

ALTER TABLE "LandlordProfile" DROP COLUMN "verificationStatus";
DROP TYPE "VerificationStatus";
ALTER TABLE "Property" DROP COLUMN "furnished", DROP COLUMN "hiddenAt", DROP COLUMN "hiddenReason";
ALTER TABLE "SearchHistory" DROP COLUMN "alert";
DROP INDEX IF EXISTS "Notification_userId_dedupeKey_key";
ALTER TABLE "Notification" DROP COLUMN "category", DROP COLUMN "dedupeKey";
DROP INDEX IF EXISTS "Report_status_createdAt_idx";
DROP INDEX IF EXISTS "Report_reporterId_createdAt_idx";

ALTER TABLE "Report" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Report" ALTER COLUMN "status" TYPE TEXT;
UPDATE "Report" SET "status" = CASE WHEN "status" IN ('RESOLVED', 'DISMISSED') THEN 'RESOLVED' ELSE 'OPEN' END;
DROP TYPE "ReportStatus";
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'RESOLVED');
ALTER TABLE "Report" ALTER COLUMN "status" TYPE "ReportStatus" USING ("status"::"ReportStatus");
ALTER TABLE "Report" ALTER COLUMN "status" SET DEFAULT 'OPEN';

ALTER TABLE "Report" ALTER COLUMN "reason" TYPE TEXT;
UPDATE "Report" SET "reason" = CASE "reason"
  WHEN 'INCORRECT_INFORMATION' THEN 'WRONG_INFORMATION'
  WHEN 'INCORRECT_PRICE' THEN 'WRONG_INFORMATION'
  WHEN 'DUPLICATE_LISTING' THEN 'WRONG_INFORMATION'
  WHEN 'OTHER' THEN 'WRONG_INFORMATION'
  WHEN 'MISLEADING_IMAGES' THEN 'PHOTOS_DONT_MATCH'
  WHEN 'ALREADY_OCCUPIED' THEN 'NO_LONGER_AVAILABLE'
  ELSE 'SUSPICIOUS'
END;
DROP TYPE "ReportReason";
CREATE TYPE "ReportReason" AS ENUM ('WRONG_INFORMATION', 'PHOTOS_DONT_MATCH', 'NO_LONGER_AVAILABLE', 'SUSPICIOUS');
ALTER TABLE "Report" ALTER COLUMN "reason" TYPE "ReportReason" USING ("reason"::"ReportReason");
