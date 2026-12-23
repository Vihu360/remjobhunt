-- Small indexes of the words in a job's title and company, and in those and its location. A search uses them
-- in place of the weights in jobs.search, which Postgres can only check by reading each job's whole vector.
-- NAMED_SQL and PLACED_SQL in src/jobs.ts must stay the same as these expressions. Prisma's schema can't say them.
CREATE INDEX "jobs_search_named" ON "jobs" USING GIN ((to_tsvector('english'::regconfig, title) || to_tsvector('simple'::regconfig, company_name))) WHERE (closed_at IS NULL);

CREATE INDEX "jobs_search_placed" ON "jobs" USING GIN ((to_tsvector('english'::regconfig, title) || to_tsvector('simple'::regconfig, company_name) || to_tsvector('simple'::regconfig, location_text))) WHERE (closed_at IS NULL);

ANALYZE "jobs";
