-- Deleting a job looks for its duplicates: without this, by reading the whole table for each one.
CREATE INDEX "jobs_duplicate_of" ON "jobs"("duplicate_of") WHERE (duplicate_of IS NOT NULL);
