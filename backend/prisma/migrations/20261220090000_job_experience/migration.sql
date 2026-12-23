-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "experience_years" SMALLINT,
ADD COLUMN     "internship" BOOLEAN NOT NULL DEFAULT false;
