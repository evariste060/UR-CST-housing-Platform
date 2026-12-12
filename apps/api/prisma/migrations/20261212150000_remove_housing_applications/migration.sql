-- Housing applications are removed: students contact the landlord directly instead.
-- Their notifications pointed at pages that no longer exist, so they go too.
DELETE FROM "Notification" WHERE "type" LIKE 'APPLICATION_%' OR "category" = 'APPLICATIONS';
DELETE FROM "NotificationPreference" WHERE "category" = 'APPLICATIONS';

-- DropForeignKey
ALTER TABLE "ApplicationEvent" DROP CONSTRAINT "ApplicationEvent_actorId_fkey";
ALTER TABLE "ApplicationEvent" DROP CONSTRAINT "ApplicationEvent_applicationId_fkey";
ALTER TABLE "HousingApplication" DROP CONSTRAINT "HousingApplication_propertyId_fkey";
ALTER TABLE "HousingApplication" DROP CONSTRAINT "HousingApplication_studentId_fkey";

-- DropTable
DROP TABLE "ApplicationEvent";
DROP TABLE "HousingApplication";

-- DropEnum
DROP TYPE "ApplicationStatus";
