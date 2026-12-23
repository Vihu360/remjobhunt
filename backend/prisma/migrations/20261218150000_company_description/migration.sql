-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "description" TEXT,
ADD COLUMN     "description_checked_at" TIMESTAMPTZ,
ADD COLUMN     "website_url" TEXT;
