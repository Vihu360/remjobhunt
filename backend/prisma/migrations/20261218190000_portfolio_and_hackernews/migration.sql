-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BoardOrigin" ADD VALUE 'portfolio';
ALTER TYPE "BoardOrigin" ADD VALUE 'hackernews';

-- AlterTable
ALTER TABLE "found_boards" ADD COLUMN     "found_via" "BoardOrigin" NOT NULL DEFAULT 'commoncrawl';

-- CreateTable
CREATE TABLE "portfolio_companies" (
    "site" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT,
    "website" TEXT,
    "apply_url" TEXT,
    "ats" "Ats",
    "token" TEXT,
    "checked_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "portfolio_companies_pkey" PRIMARY KEY ("site","slug")
);

