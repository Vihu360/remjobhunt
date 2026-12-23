-- We Work Remotely joins Wellfound as a site we read only to find hiring companies.
-- The two Wellfound tables become shared ones: renamed by hand, so their rows are kept.

CREATE TYPE "DiscoverySource" AS ENUM ('wellfound', 'weworkremotely');
ALTER TYPE "BoardOrigin" ADD VALUE 'weworkremotely';

-- wellfound_listings → discovery_listings, with the site each row came from.
ALTER TABLE "wellfound_listings" RENAME TO "discovery_listings";
ALTER TABLE "discovery_listings" RENAME CONSTRAINT "wellfound_listings_pkey" TO "discovery_listings_pkey";
ALTER INDEX "wellfound_listings_company_key_idx" RENAME TO "discovery_listings_company_key_idx";
ALTER TABLE "discovery_listings" ADD COLUMN "source" "DiscoverySource" NOT NULL DEFAULT 'wellfound';
ALTER TABLE "discovery_listings" ALTER COLUMN "source" DROP DEFAULT;
CREATE INDEX "discovery_listings_source_idx" ON "discovery_listings"("source");

-- wellfound_companies → board_searches, one row a company whichever site listed it.
ALTER TABLE "wellfound_companies" RENAME TO "board_searches";
ALTER TABLE "board_searches" RENAME CONSTRAINT "wellfound_companies_pkey" TO "board_searches_pkey";
ALTER TABLE "board_searches" RENAME CONSTRAINT "wellfound_companies_board_id_fkey" TO "board_searches_board_id_fkey";
ALTER INDEX "wellfound_companies_board_id_idx" RENAME TO "board_searches_board_id_idx";
ALTER TABLE "board_searches" ADD COLUMN "source" "DiscoverySource" NOT NULL DEFAULT 'wellfound';

-- Jobs a job seeker couldn't tell apart from another open job: lists show one of them.
ALTER TABLE "jobs" ADD COLUMN "duplicate_of" BIGINT;
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_duplicate_of_fkey" FOREIGN KEY ("duplicate_of") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
