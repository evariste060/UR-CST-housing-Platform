-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'INFO_REQUIRED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "IdDocumentType" AS ENUM ('NATIONAL_ID', 'PASSPORT', 'REFUGEE_ID');

-- CreateEnum
CREATE TYPE "PropertyRole" AS ENUM ('OWNER', 'MANAGER', 'AGENT');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('IDENTITY', 'OWNERSHIP', 'AUTHORIZATION', 'OTHER');

-- CreateEnum
CREATE TYPE "ViewingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'RESCHEDULE_REQUESTED', 'CANCELLED', 'COMPLETED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "Party" AS ENUM ('STUDENT', 'LANDLORD');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'MOVED_IN');

-- CreateEnum
CREATE TYPE "ReviewBasis" AS ENUM ('TENANT', 'VISITOR');

-- CreateEnum
CREATE TYPE "PropertyReviewStatus" AS ENUM ('PUBLISHED', 'HIDDEN', 'REMOVED', 'DELETED');

-- CreateEnum
CREATE TYPE "RoomSharing" AS ENUM ('SHARE_ROOM', 'OWN_ROOM', 'EITHER');

-- CreateEnum
CREATE TYPE "SleepHabit" AS ENUM ('EARLY', 'LATE', 'FLEXIBLE');

-- CreateEnum
CREATE TYPE "Tidiness" AS ENUM ('VERY_TIDY', 'TIDY', 'RELAXED');

-- CreateEnum
CREATE TYPE "NoiseLevel" AS ENUM ('QUIET', 'MODERATE', 'LIVELY');

-- CreateEnum
CREATE TYPE "GuestHabit" AS ENUM ('RARELY', 'SOMETIMES', 'OFTEN');

-- CreateEnum
CREATE TYPE "Smoking" AS ENUM ('NON_SMOKER', 'OUTSIDE_ONLY', 'SMOKER');

-- CreateEnum
CREATE TYPE "RoommateProfileStatus" AS ENUM ('ACTIVE', 'PAUSED');

-- CreateEnum
CREATE TYPE "RoommateRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'ENDED');

-- CreateEnum
CREATE TYPE "ContentReportReason" AS ENUM ('INAPPROPRIATE', 'FAKE', 'HARASSMENT', 'SPAM', 'PRIVATE_INFORMATION', 'OTHER');

-- CreateEnum
CREATE TYPE "ContentReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- AlterEnum: existing reports keep their meaning under the new names.
ALTER TYPE "ReportReason" RENAME VALUE 'WRONG_INFORMATION' TO 'INCORRECT_INFORMATION';
ALTER TYPE "ReportReason" RENAME VALUE 'PHOTOS_DONT_MATCH' TO 'MISLEADING_IMAGES';
ALTER TYPE "ReportReason" RENAME VALUE 'NO_LONGER_AVAILABLE' TO 'ALREADY_OCCUPIED';
ALTER TYPE "ReportReason" RENAME VALUE 'SUSPICIOUS' TO 'FAKE_PROPERTY';
ALTER TYPE "ReportReason" ADD VALUE 'INCORRECT_PRICE';
ALTER TYPE "ReportReason" ADD VALUE 'SUSPICIOUS_LANDLORD';
ALTER TYPE "ReportReason" ADD VALUE 'DUPLICATE_LISTING';
ALTER TYPE "ReportReason" ADD VALUE 'OTHER';

-- AlterEnum: an open report becomes a submitted one.
ALTER TYPE "ReportStatus" RENAME VALUE 'OPEN' TO 'SUBMITTED';
ALTER TYPE "ReportStatus" ADD VALUE 'UNDER_INVESTIGATION' BEFORE 'RESOLVED';
ALTER TYPE "ReportStatus" ADD VALUE 'INFO_REQUIRED' BEFORE 'RESOLVED';
ALTER TYPE "ReportStatus" ADD VALUE 'DISMISSED';

-- AlterTable
ALTER TABLE "LandlordProfile" ADD COLUMN     "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED';

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "furnished" BOOLEAN,
ADD COLUMN     "hiddenAt" TIMESTAMP(3),
ADD COLUMN     "hiddenReason" TEXT;

-- AlterTable
ALTER TABLE "SearchHistory" ADD COLUMN     "alert" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'GENERAL',
ADD COLUMN     "dedupeKey" TEXT;

-- CreateTable
CREATE TABLE "NotificationPreference" (
    "userId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "inApp" BOOLEAN NOT NULL DEFAULT true,
    "email" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("userId","category")
);

-- CreateTable
CREATE TABLE "LandlordVerification" (
    "id" TEXT NOT NULL,
    "landlordId" TEXT NOT NULL,
    "status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "legalName" TEXT NOT NULL,
    "idType" "IdDocumentType" NOT NULL,
    "idNumber" TEXT NOT NULL,
    "propertyRole" "PropertyRole" NOT NULL,
    "notes" TEXT,
    "adminNote" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LandlordVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationDocument" (
    "id" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "fileName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationEvent" (
    "id" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "actorId" TEXT,
    "status" "VerificationStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportEvent" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "actorId" TEXT,
    "status" "ReportStatus",
    "note" TEXT,
    "internal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportAttachment" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ViewingSlot" (
    "id" TEXT NOT NULL,
    "landlordId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ViewingSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ViewingAppointment" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "landlordId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "proposedStartsAt" TIMESTAMP(3),
    "proposedBy" "Party",
    "status" "ViewingStatus" NOT NULL DEFAULT 'PENDING',
    "message" TEXT,
    "landlordNote" TEXT,
    "activeKey" TEXT,
    "confirmedKey" TEXT,
    "reminderSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ViewingAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ViewingEvent" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "actorId" TEXT,
    "status" "ViewingStatus" NOT NULL,
    "note" TEXT,
    "startsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ViewingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HousingApplication" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "message" TEXT NOT NULL,
    "moveInDate" DATE,
    "stayMonths" INTEGER,
    "sharePhone" BOOLEAN NOT NULL DEFAULT false,
    "shareEmail" BOOLEAN NOT NULL DEFAULT false,
    "landlordNote" TEXT,
    "studentConfirmedAt" TIMESTAMP(3),
    "landlordConfirmedAt" TIMESTAMP(3),
    "activeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HousingApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationEvent" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "actorId" TEXT,
    "status" "ApplicationStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyReview" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "condition" INTEGER,
    "cleanliness" INTEGER,
    "communication" INTEGER,
    "accuracy" INTEGER,
    "water" INTEGER,
    "electricity" INTEGER,
    "living" INTEGER,
    "body" TEXT NOT NULL,
    "basis" "ReviewBasis" NOT NULL,
    "status" "PropertyReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
    "moderationNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "editedAt" TIMESTAMP(3),

    CONSTRAINT "PropertyReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewEvent" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoommateProfile" (
    "userId" TEXT NOT NULL,
    "intro" TEXT NOT NULL,
    "budgetMin" INTEGER NOT NULL,
    "budgetMax" INTEGER NOT NULL,
    "areaCode" TEXT,
    "roomType" "RoomType",
    "moveInDate" DATE NOT NULL,
    "sharing" "RoomSharing" NOT NULL,
    "sleep" "SleepHabit" NOT NULL,
    "tidiness" "Tidiness" NOT NULL,
    "noise" "NoiseLevel" NOT NULL,
    "guests" "GuestHabit" NOT NULL,
    "smoking" "Smoking" NOT NULL,
    "photoUrl" TEXT,
    "status" "RoommateProfileStatus" NOT NULL DEFAULT 'ACTIVE',
    "hiddenAt" TIMESTAMP(3),
    "hiddenReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoommateProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "RoommateRequest" (
    "id" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "message" TEXT,
    "status" "RoommateRequestStatus" NOT NULL DEFAULT 'PENDING',
    "pairKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "RoommateRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoommateMessage" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoommateMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentReport" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "roommateProfileId" TEXT,
    "reviewId" TEXT,
    "reason" "ContentReportReason" NOT NULL,
    "details" TEXT,
    "status" "ContentReportStatus" NOT NULL DEFAULT 'OPEN',
    "adminNote" TEXT,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LandlordVerification_status_submittedAt_idx" ON "LandlordVerification"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "LandlordVerification_landlordId_createdAt_idx" ON "LandlordVerification"("landlordId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationDocument_storageKey_key" ON "VerificationDocument"("storageKey");

-- CreateIndex
CREATE INDEX "VerificationEvent_verificationId_createdAt_idx" ON "VerificationEvent"("verificationId", "createdAt");

-- CreateIndex
CREATE INDEX "ReportEvent_reportId_createdAt_idx" ON "ReportEvent"("reportId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReportAttachment_storageKey_key" ON "ReportAttachment"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "ViewingSlot_landlordId_startsAt_key" ON "ViewingSlot"("landlordId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "ViewingAppointment_activeKey_key" ON "ViewingAppointment"("activeKey");

-- CreateIndex
CREATE UNIQUE INDEX "ViewingAppointment_confirmedKey_key" ON "ViewingAppointment"("confirmedKey");

-- CreateIndex
CREATE INDEX "ViewingAppointment_landlordId_startsAt_idx" ON "ViewingAppointment"("landlordId", "startsAt");

-- CreateIndex
CREATE INDEX "ViewingAppointment_studentId_startsAt_idx" ON "ViewingAppointment"("studentId", "startsAt");

-- CreateIndex
CREATE INDEX "ViewingAppointment_status_startsAt_idx" ON "ViewingAppointment"("status", "startsAt");

-- CreateIndex
CREATE INDEX "ViewingEvent_appointmentId_createdAt_idx" ON "ViewingEvent"("appointmentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "HousingApplication_activeKey_key" ON "HousingApplication"("activeKey");

-- CreateIndex
CREATE INDEX "HousingApplication_studentId_updatedAt_idx" ON "HousingApplication"("studentId", "updatedAt");

-- CreateIndex
CREATE INDEX "HousingApplication_propertyId_status_idx" ON "HousingApplication"("propertyId", "status");

-- CreateIndex
CREATE INDEX "ApplicationEvent_applicationId_createdAt_idx" ON "ApplicationEvent"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "PropertyReview_propertyId_status_idx" ON "PropertyReview"("propertyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyReview_propertyId_studentId_key" ON "PropertyReview"("propertyId", "studentId");

-- CreateIndex
CREATE INDEX "ReviewEvent_reviewId_createdAt_idx" ON "ReviewEvent"("reviewId", "createdAt");

-- CreateIndex
CREATE INDEX "RoommateProfile_status_hiddenAt_idx" ON "RoommateProfile"("status", "hiddenAt");

-- CreateIndex
CREATE UNIQUE INDEX "RoommateRequest_pairKey_key" ON "RoommateRequest"("pairKey");

-- CreateIndex
CREATE INDEX "RoommateRequest_toId_status_idx" ON "RoommateRequest"("toId", "status");

-- CreateIndex
CREATE INDEX "RoommateRequest_fromId_status_idx" ON "RoommateRequest"("fromId", "status");

-- CreateIndex
CREATE INDEX "RoommateMessage_requestId_createdAt_idx" ON "RoommateMessage"("requestId", "createdAt");

-- CreateIndex
CREATE INDEX "ContentReport_status_createdAt_idx" ON "ContentReport"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ContentReport_reporterId_roommateProfileId_key" ON "ContentReport"("reporterId", "roommateProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "ContentReport_reporterId_reviewId_key" ON "ContentReport"("reporterId", "reviewId");

-- CreateIndex
CREATE INDEX "Report_status_createdAt_idx" ON "Report"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Report_reporterId_createdAt_idx" ON "Report"("reporterId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_userId_dedupeKey_key" ON "Notification"("userId", "dedupeKey");

-- AddForeignKey
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandlordVerification" ADD CONSTRAINT "LandlordVerification_landlordId_fkey" FOREIGN KEY ("landlordId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandlordVerification" ADD CONSTRAINT "LandlordVerification_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationDocument" ADD CONSTRAINT "VerificationDocument_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "LandlordVerification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationEvent" ADD CONSTRAINT "VerificationEvent_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "LandlordVerification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationEvent" ADD CONSTRAINT "VerificationEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportEvent" ADD CONSTRAINT "ReportEvent_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportEvent" ADD CONSTRAINT "ReportEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportAttachment" ADD CONSTRAINT "ReportAttachment_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ViewingSlot" ADD CONSTRAINT "ViewingSlot_landlordId_fkey" FOREIGN KEY ("landlordId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ViewingAppointment" ADD CONSTRAINT "ViewingAppointment_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ViewingAppointment" ADD CONSTRAINT "ViewingAppointment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ViewingAppointment" ADD CONSTRAINT "ViewingAppointment_landlordId_fkey" FOREIGN KEY ("landlordId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ViewingEvent" ADD CONSTRAINT "ViewingEvent_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "ViewingAppointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ViewingEvent" ADD CONSTRAINT "ViewingEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HousingApplication" ADD CONSTRAINT "HousingApplication_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HousingApplication" ADD CONSTRAINT "HousingApplication_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationEvent" ADD CONSTRAINT "ApplicationEvent_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "HousingApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationEvent" ADD CONSTRAINT "ApplicationEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyReview" ADD CONSTRAINT "PropertyReview_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyReview" ADD CONSTRAINT "PropertyReview_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewEvent" ADD CONSTRAINT "ReviewEvent_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "PropertyReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewEvent" ADD CONSTRAINT "ReviewEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoommateProfile" ADD CONSTRAINT "RoommateProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoommateProfile" ADD CONSTRAINT "RoommateProfile_areaCode_fkey" FOREIGN KEY ("areaCode") REFERENCES "Area"("code") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoommateRequest" ADD CONSTRAINT "RoommateRequest_fromId_fkey" FOREIGN KEY ("fromId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoommateRequest" ADD CONSTRAINT "RoommateRequest_toId_fkey" FOREIGN KEY ("toId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoommateMessage" ADD CONSTRAINT "RoommateMessage_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "RoommateRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoommateMessage" ADD CONSTRAINT "RoommateMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentReport" ADD CONSTRAINT "ContentReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentReport" ADD CONSTRAINT "ContentReport_roommateProfileId_fkey" FOREIGN KEY ("roommateProfileId") REFERENCES "RoommateProfile"("userId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentReport" ADD CONSTRAINT "ContentReport_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "PropertyReview"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentReport" ADD CONSTRAINT "ContentReport_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Notifications from before categories existed are grouped by their type.
UPDATE "Notification" SET "category" = CASE
  WHEN "type" IN ('INQUIRY_RECEIVED', 'INQUIRY_REPLIED') THEN 'MESSAGES'
  WHEN "type" IN ('LISTING_SUBMITTED', 'LISTING_TO_REVIEW', 'LISTING_APPROVED', 'LISTING_CHANGES_REQUESTED', 'LISTING_REJECTED', 'LISTING_REMOVED') THEN 'LISTINGS'
  WHEN "type" IN ('AVAILABILITY_CHANGED', 'NEW_LISTING') THEN 'SAVED'
  WHEN "type" = 'REPORT_RECEIVED' THEN 'REPORTS'
  WHEN "type" IN ('SUPPORT_RECEIVED', 'SUPPORT_REPLIED') THEN 'SUPPORT'
  ELSE 'GENERAL'
END;

-- Every report so far gets its first history entry.
INSERT INTO "ReportEvent" ("id", "reportId", "actorId", "status", "note", "internal", "createdAt")
SELECT 'rev-' || "id", "id", "reporterId", 'SUBMITTED', NULL, false, "createdAt" FROM "Report";
