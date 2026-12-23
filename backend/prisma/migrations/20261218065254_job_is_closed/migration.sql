-- AlterTable
ALTER TABLE "boards" ADD COLUMN     "last_ok_at" TIMESTAMPTZ;

-- Boards that read fine last time count as fine as of then.
UPDATE "boards" SET "last_ok_at" = "last_checked_at" WHERE "last_ok";

-- Written by hand: Prisma can't declare a generated column. It follows closed_at, so the two can't disagree.
ALTER TABLE "jobs" ADD COLUMN "is_closed" BOOLEAN NOT NULL GENERATED ALWAYS AS ("closed_at" IS NOT NULL) STORED;
