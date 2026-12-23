-- AlterEnum
ALTER TYPE "BoardOrigin" ADD VALUE 'website';

-- AlterTable
ALTER TABLE "discovery_listings" ADD COLUMN     "website" TEXT;

-- CreateTable
CREATE TABLE "website_searches" (
    "company_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "website" TEXT,
    "outcome" TEXT NOT NULL,
    "ats" "Ats",
    "token" TEXT,
    "careers_url" TEXT,
    "other_system" TEXT,
    "job_postings" INTEGER NOT NULL DEFAULT 0,
    "checked_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "website_searches_pkey" PRIMARY KEY ("company_key")
);

-- CreateIndex
CREATE INDEX "website_searches_outcome_idx" ON "website_searches"("outcome");

