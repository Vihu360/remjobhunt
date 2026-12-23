-- AlterEnum
ALTER TYPE "BoardOrigin" ADD VALUE 'commoncrawl';

-- CreateTable
CREATE TABLE "found_boards" (
    "ats" "Ats" NOT NULL,
    "token" TEXT NOT NULL,
    "company_name" TEXT,
    "jobs" INTEGER NOT NULL DEFAULT 0,
    "wanted" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "checked_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "found_boards_pkey" PRIMARY KEY ("ats","token")
);

-- CreateIndex
CREATE INDEX "found_boards_wanted_idx" ON "found_boards"("wanted");

