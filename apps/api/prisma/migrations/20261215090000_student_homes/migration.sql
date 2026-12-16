-- Students can say what they study and where they live each academic year, for admin reports.
CREATE TYPE "School" AS ENUM ('ARCHITECTURE', 'ENGINEERING', 'ICT', 'SCIENCE', 'MINING');
CREATE TYPE "StudyYear" AS ENUM ('YEAR_1', 'YEAR_2', 'YEAR_3', 'YEAR_4', 'YEAR_5', 'POSTGRADUATE');
CREATE TYPE "LivingArrangement" AS ENUM ('RENTED_ALONE', 'RENTED_SHARED', 'PRIVATE_HOSTEL', 'UNIVERSITY_HOSTEL', 'FAMILY', 'OTHER');

ALTER TABLE "User" ADD COLUMN "school" "School",
ADD COLUMN "programme" TEXT;

CREATE TABLE "StudentHome" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL,
    "studyYear" "StudyYear" NOT NULL,
    "areaCode" TEXT NOT NULL,
    "arrangement" "LivingArrangement" NOT NULL,
    "rentRwf" INTEGER,
    "foundOnPlatform" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentHome_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StudentHome_userId_academicYear_key" ON "StudentHome"("userId", "academicYear");
CREATE INDEX "StudentHome_academicYear_studyYear_idx" ON "StudentHome"("academicYear", "studyYear");
CREATE INDEX "StudentHome_areaCode_idx" ON "StudentHome"("areaCode");

ALTER TABLE "StudentHome" ADD CONSTRAINT "StudentHome_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentHome" ADD CONSTRAINT "StudentHome_areaCode_fkey" FOREIGN KEY ("areaCode") REFERENCES "Area"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
