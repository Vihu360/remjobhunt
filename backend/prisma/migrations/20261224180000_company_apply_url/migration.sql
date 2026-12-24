-- A job's page on its company's own website, found there by the job's id. Shown before apply_url, which stays as the fallback.
ALTER TABLE "jobs" ADD COLUMN "company_apply_url" TEXT;

-- When a company's website was last searched for its jobs' pages.
ALTER TABLE "companies" ADD COLUMN "job_links_checked_at" TIMESTAMPTZ;
