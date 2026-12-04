-- AlterTable
ALTER TABLE "Act" ADD COLUMN     "endDate" DATE,
ADD COLUMN     "numberLocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "startDate" DATE;
