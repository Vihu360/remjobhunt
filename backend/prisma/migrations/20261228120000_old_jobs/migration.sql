-- Jobs their boards still list that are too old for the site: kept out of jobs, but remembered.
CREATE TABLE "old_jobs" (
    "board_id" BIGINT NOT NULL,
    "external_id" TEXT NOT NULL,
    "posted_at" TIMESTAMPTZ NOT NULL,
    "location_text" TEXT NOT NULL,
    "employment_type" TEXT,

    CONSTRAINT "old_jobs_pkey" PRIMARY KEY ("board_id", "external_id")
);

ALTER TABLE "old_jobs" ADD CONSTRAINT "old_jobs_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
