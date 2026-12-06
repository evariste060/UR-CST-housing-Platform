-- Listings now point at an official village and sector, with the house's own coordinates.
-- Existing listings lose their neighbourhood here, so run npm run db:reset afterwards in development.
-- The seed loads the Area rows from prisma/data/kigali-areas.json.

-- CreateEnum
CREATE TYPE "AreaLevel" AS ENUM ('PROVINCE', 'DISTRICT', 'SECTOR', 'CELL', 'VILLAGE');

-- DropForeignKey
ALTER TABLE "Property" DROP CONSTRAINT "Property_locationId_fkey";

-- AlterTable
ALTER TABLE "Property" DROP COLUMN "locationId",
DROP COLUMN "pinX",
DROP COLUMN "pinY",
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "sectorCode" TEXT,
ADD COLUMN     "villageCode" TEXT;

-- DropTable
DROP TABLE "Location";

-- CreateTable
CREATE TABLE "Area" (
    "code" TEXT NOT NULL,
    "level" "AreaLevel" NOT NULL,
    "name" TEXT NOT NULL,
    "parentCode" TEXT,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "west" DOUBLE PRECISION NOT NULL,
    "south" DOUBLE PRECISION NOT NULL,
    "east" DOUBLE PRECISION NOT NULL,
    "north" DOUBLE PRECISION NOT NULL,
    "outline" JSONB NOT NULL,
    "distanceKm" DECIMAL(4,1) NOT NULL,

    CONSTRAINT "Area_pkey" PRIMARY KEY ("code")
);

-- CreateIndex
CREATE INDEX "Area_parentCode_idx" ON "Area"("parentCode");

-- CreateIndex
CREATE INDEX "Property_sectorCode_idx" ON "Property"("sectorCode");

-- AddForeignKey
ALTER TABLE "Area" ADD CONSTRAINT "Area_parentCode_fkey" FOREIGN KEY ("parentCode") REFERENCES "Area"("code") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_villageCode_fkey" FOREIGN KEY ("villageCode") REFERENCES "Area"("code") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_sectorCode_fkey" FOREIGN KEY ("sectorCode") REFERENCES "Area"("code") ON DELETE SET NULL ON UPDATE CASCADE;

