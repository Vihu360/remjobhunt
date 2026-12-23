-- AlterEnum
ALTER TYPE "Ats" ADD VALUE 'ycombinator';

-- AlterTable
ALTER TABLE "discovery_listings" ADD COLUMN     "apply_url" TEXT,
ADD COLUMN     "description" TEXT NOT NULL DEFAULT '';

