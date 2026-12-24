import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.ts";
import { COUNTRIES, REGIONS, regionsOf } from "./geo.ts";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set. Copy backend/.env.example to backend/.env, then start the database with `docker compose up -d db`.");
}

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 10 }),
  // Imports, discovery and the site share the connections. Prisma's own limits (2 seconds to get one, 5 to finish) fail work that only had to wait.
  transactionOptions: { maxWait: 30_000, timeout: 30_000 },
});

/**
 * Fills the countries and regions tables from geo.ts. Safe to run on every start.
 * The tables themselves come from `npm run db:migrate` (prisma migrate deploy).
 */
export async function seedPlaces() {
  const regions = Object.entries(REGIONS).map(([code, name]) => ({ code, name }));
  const countries = COUNTRIES.map((c) => ({ code: c.code, name: c.name, regions: regionsOf(c.code) }));
  await prisma.$transaction([
    prisma.$executeRaw`
      INSERT INTO regions (code, name)
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(regions)}::jsonb) AS r(code text, name text)
      ON CONFLICT (code) DO UPDATE SET name = excluded.name`,
    prisma.$executeRaw`
      INSERT INTO countries (code, name, regions)
      SELECT c.code, c.name, array(SELECT jsonb_array_elements_text(c.regions))
      FROM jsonb_to_recordset(${JSON.stringify(countries)}::jsonb) AS c(code text, name text, regions jsonb)
      ON CONFLICT (code) DO UPDATE SET name = excluded.name, regions = excluded.regions`,
    // Codes dropped from geo.ts.
    prisma.country.deleteMany({ where: { code: { notIn: countries.map((c) => c.code) } } }),
  ]);
}
