-- Cities job locations name, each in its country, and which jobs are in them. Filled in by every import.
CREATE TABLE "cities" (
    "id" SERIAL NOT NULL,
    "country_code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "job_cities" (
    "job_id" BIGINT NOT NULL,
    "city_id" INTEGER NOT NULL,

    CONSTRAINT "job_cities_pkey" PRIMARY KEY ("job_id", "city_id")
);

CREATE UNIQUE INDEX "cities_country_code_slug_key" ON "cities"("country_code", "slug");

CREATE INDEX "job_cities_city" ON "job_cities"("city_id");

ALTER TABLE "cities" ADD CONSTRAINT "cities_country_code_fkey" FOREIGN KEY ("country_code") REFERENCES "countries"("code") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "job_cities" ADD CONSTRAINT "job_cities_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "job_cities" ADD CONSTRAINT "job_cities_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
