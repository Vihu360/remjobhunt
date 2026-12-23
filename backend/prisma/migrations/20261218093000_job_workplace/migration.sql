-- CreateEnum
CREATE TYPE "Workplace" AS ENUM ('remote', 'hybrid');

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "workplace" "Workplace" NOT NULL DEFAULT 'remote';

