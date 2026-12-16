-- Removes what students said about their studies and homes. Nothing else is touched.
DROP TABLE "StudentHome";
ALTER TABLE "User" DROP COLUMN "school", DROP COLUMN "programme";
DROP TYPE "LivingArrangement";
DROP TYPE "StudyYear";
DROP TYPE "School";
