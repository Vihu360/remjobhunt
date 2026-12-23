-- CreateEnum
CREATE TYPE "FounderSource" AS ENUM ('ycombinator', 'wikidata');

-- CreateEnum
CREATE TYPE "ContactKind" AS ENUM ('email', 'phone');

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "founders_checked_at" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "founders" (
    "id" BIGSERIAL NOT NULL,
    "company_id" BIGINT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT,
    "linkedin_url" TEXT,
    "twitter_url" TEXT,
    "source" "FounderSource" NOT NULL,
    "source_url" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "founders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hiring_contacts" (
    "id" BIGSERIAL NOT NULL,
    "company_id" BIGINT NOT NULL,
    "kind" "ContactKind" NOT NULL,
    "value" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "job_id" BIGINT NOT NULL,

    CONSTRAINT "hiring_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "founders_company_id_name_key" ON "founders"("company_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "hiring_contacts_company_id_value_key" ON "hiring_contacts"("company_id", "value");

-- AddForeignKey
ALTER TABLE "founders" ADD CONSTRAINT "founders_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hiring_contacts" ADD CONSTRAINT "hiring_contacts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
