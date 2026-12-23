-- CreateEnum
CREATE TYPE "Ats" AS ENUM ('greenhouse', 'ashby', 'lever');

-- CreateEnum
CREATE TYPE "BoardOrigin" AS ENUM ('curated', 'wellfound');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('engineering', 'data', 'design', 'product', 'marketing', 'sales', 'support', 'operations', 'other');

-- CreateEnum
CREATE TYPE "PayPeriod" AS ENUM ('year', 'month', 'hour');

-- CreateEnum
CREATE TYPE "SubscriberKind" AS ENUM ('candidate', 'employer');

-- CreateTable
CREATE TABLE "regions" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "regions_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "countries" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "regions" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "countries_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "companies" (
    "id" BIGSERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "careers_url" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boards" (
    "id" BIGSERIAL NOT NULL,
    "company_id" BIGINT NOT NULL,
    "ats" "Ats" NOT NULL,
    "token" TEXT NOT NULL,
    "origin" "BoardOrigin" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "last_checked_at" TIMESTAMPTZ,
    "last_ok" BOOLEAN,
    "last_error" TEXT,
    "last_job_count" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "boards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" BIGSERIAL NOT NULL,
    "public_id" TEXT NOT NULL,
    "board_id" BIGINT NOT NULL,
    "external_id" TEXT NOT NULL,
    "company_id" BIGINT NOT NULL,
    "company_name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "employment_type" TEXT,
    "apply_url" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "location_text" TEXT NOT NULL,
    "anywhere" BOOLEAN NOT NULL DEFAULT false,
    "countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "regions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "salary_min" DECIMAL(14,2),
    "salary_max" DECIMAL(14,2),
    "salary_currency" CHAR(3),
    "salary_period" "PayPeriod",
    "salary_usd_year_min" INTEGER,
    "salary_usd_year_max" INTEGER,
    "pay_sort" INTEGER NOT NULL DEFAULT -1,
    "team_zone" TEXT,
    "core_start" DECIMAL(4,2),
    "core_end" DECIMAL(4,2),
    "posted_at" TIMESTAMPTZ NOT NULL,
    "first_seen_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ,
    -- Written by hand: Prisma can't declare a generated column. Weights: A title and company,
    -- B location, D the start of the description.
    "search" tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('english'::regconfig, "title"), 'A') ||
        setweight(to_tsvector('simple'::regconfig, "company_name"), 'A') ||
        setweight(to_tsvector('simple'::regconfig, "location_text"), 'B') ||
        setweight(to_tsvector('english'::regconfig, left("description", 4000)), 'D')
    ) STORED,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wellfound_listings" (
    "id" TEXT NOT NULL,
    "company_key" TEXT NOT NULL,
    "company_name" TEXT NOT NULL,
    "company_slug" TEXT,
    "ats_hint" TEXT,
    "title" TEXT NOT NULL,
    "location_text" TEXT NOT NULL,
    "employment_type" TEXT,
    "salary" JSONB,
    "posted_at" TIMESTAMPTZ NOT NULL,
    "seen_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wellfound_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wellfound_companies" (
    "company_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "board_id" BIGINT,
    "careers_url" TEXT,
    "matched" INTEGER NOT NULL DEFAULT 0,
    "hinted" BOOLEAN NOT NULL DEFAULT false,
    "checked_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "wellfound_companies_pkey" PRIMARY KEY ("company_key")
);

-- CreateTable
CREATE TABLE "subscribers" (
    "id" BIGSERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "kind" "SubscriberKind" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscribers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_runs" (
    "id" BIGSERIAL NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ,
    "boards_ok" INTEGER,
    "boards_failed" INTEGER,
    "jobs_open" INTEGER,
    "error" TEXT,

    CONSTRAINT "import_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "companies_slug_key" ON "companies"("slug");

-- CreateIndex
CREATE INDEX "boards_company_id_idx" ON "boards"("company_id");

-- CreateIndex
CREATE UNIQUE INDEX "boards_ats_token_key" ON "boards"("ats", "token");

-- CreateIndex
CREATE UNIQUE INDEX "jobs_public_id_key" ON "jobs"("public_id");

-- CreateIndex
CREATE INDEX "jobs_open_newest" ON "jobs"("posted_at" DESC, "id" DESC) WHERE (closed_at IS NULL);

-- CreateIndex
CREATE INDEX "jobs_open_category" ON "jobs"("category", "posted_at" DESC, "id" DESC) WHERE (closed_at IS NULL);

-- CreateIndex
CREATE INDEX "jobs_open_company" ON "jobs"("company_id", "posted_at" DESC) WHERE (closed_at IS NULL);

-- CreateIndex
CREATE INDEX "jobs_open_pay" ON "jobs"("pay_sort" DESC, "id" DESC) WHERE (closed_at IS NULL);

-- CreateIndex
CREATE INDEX "jobs_open_anywhere" ON "jobs"("posted_at" DESC, "id" DESC) WHERE (closed_at IS NULL AND anywhere);

-- CreateIndex
CREATE INDEX "jobs_countries" ON "jobs" USING GIN ("countries" array_ops) WHERE (closed_at IS NULL);

-- CreateIndex
CREATE INDEX "jobs_regions" ON "jobs" USING GIN ("regions" array_ops) WHERE (closed_at IS NULL);

-- CreateIndex
CREATE INDEX "jobs_search" ON "jobs" USING GIN ("search") WHERE (closed_at IS NULL);

-- CreateIndex
CREATE INDEX "jobs_board" ON "jobs"("board_id");

-- CreateIndex
CREATE UNIQUE INDEX "jobs_board_id_external_id_key" ON "jobs"("board_id", "external_id");

-- CreateIndex
CREATE INDEX "wellfound_listings_company_key_idx" ON "wellfound_listings"("company_key");

-- CreateIndex
CREATE INDEX "wellfound_companies_board_id_idx" ON "wellfound_companies"("board_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscribers_email_kind_key" ON "subscribers"("email", "kind");

-- AddForeignKey
ALTER TABLE "boards" ADD CONSTRAINT "boards_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wellfound_companies" ADD CONSTRAINT "wellfound_companies_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Written by hand: rules Prisma can't declare.
ALTER TABLE "countries" ADD CONSTRAINT "countries_code_iso" CHECK ("code" ~ '^[A-Z]{2}$');
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_apply_url_https" CHECK ("apply_url" LIKE 'https://%');
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_countries_iso" CHECK (array_to_string("countries", ',') ~ '^([A-Z]{2}(,[A-Z]{2})*)?$');
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_salary_range" CHECK ("salary_min" IS NULL OR "salary_max" IS NULL OR "salary_min" <= "salary_max");
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_salary_complete" CHECK (("salary_min" IS NULL) = ("salary_currency" IS NULL) AND ("salary_min" IS NULL) = ("salary_period" IS NULL));
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_pay_sort" CHECK ("pay_sort" = coalesce("salary_usd_year_max", -1));
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_core_hours" CHECK (("core_start" IS NULL) = ("core_end" IS NULL) AND ("core_start" IS NULL OR ("core_start" >= 0 AND "core_start" < 24 AND "core_end" > 0 AND "core_end" <= 24)));
ALTER TABLE "subscribers" ADD CONSTRAINT "subscribers_email_lowercase" CHECK ("email" = lower("email"));
