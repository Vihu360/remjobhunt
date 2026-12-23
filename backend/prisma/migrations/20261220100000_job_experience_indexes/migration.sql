-- CreateIndex
CREATE INDEX "jobs_open_internship" ON "jobs"("posted_at" DESC, "id" DESC) WHERE (closed_at IS NULL AND internship);

-- CreateIndex
CREATE INDEX "jobs_open_experience" ON "jobs"("experience_years", "posted_at" DESC, "id" DESC) WHERE (closed_at IS NULL);
