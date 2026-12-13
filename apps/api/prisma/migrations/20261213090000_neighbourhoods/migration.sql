-- Administrators choose which official sectors are UR-CST neighbourhoods.
CREATE TABLE "Neighbourhood" (
    "sectorCode" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Neighbourhood_pkey" PRIMARY KEY ("sectorCode")
);

ALTER TABLE "Neighbourhood" ADD CONSTRAINT "Neighbourhood_sectorCode_fkey" FOREIGN KEY ("sectorCode") REFERENCES "Area"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Start with the pilot area: sectors within 5 km of campus, plus any sector that already has a listing.
INSERT INTO "Neighbourhood" ("sectorCode")
SELECT "code" FROM "Area"
WHERE "level" = 'SECTOR'
  AND ("distanceKm" <= 5.0 OR "code" IN (SELECT DISTINCT "sectorCode" FROM "Property" WHERE "sectorCode" IS NOT NULL));
