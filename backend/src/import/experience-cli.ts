import { prisma } from "../db.ts";
import { experienceYears, isInternship } from "./experience.ts";

// Reads `internship` and `experience_years` again for every open job, after a change to the rules.
// Imports do the same for the jobs they read. Only rows that change are written, so it's safe to stop and run again.
// `--dry` counts the changes without writing them.
const dry = process.argv.includes("--dry");
const BATCH = 5000;
let after = 0n;
let read = 0;
let changed = 0;

try {
  for (;;) {
    const jobs = await prisma.job.findMany({
      where: { id: { gt: after }, closedAt: null },
      orderBy: { id: "asc" },
      take: BATCH,
      select: { id: true, title: true, employmentType: true, description: true, internship: true, experienceYears: true },
    });
    if (!jobs.length) break;
    after = jobs.at(-1)!.id;
    read += jobs.length;
    const updates = jobs.flatMap((job) => {
      const internship = isInternship(job.title, job.employmentType);
      const years = experienceYears(job.title, job.description);
      return internship === job.internship && years === job.experienceYears ? [] : [{ id: Number(job.id), internship, years }];
    });
    changed += updates.length;
    if (updates.length && !dry) {
      await prisma.$executeRaw`
        UPDATE jobs SET internship = r.internship, experience_years = r.years
        FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS r(id bigint, internship boolean, years smallint)
        WHERE jobs.id = r.id`;
    }
    if (read % 50_000 < BATCH) console.log(`${read} jobs read, ${changed} ${dry ? "would change" : "changed"}`);
  }
  console.log(`Done: ${read} jobs read, ${changed} ${dry ? "would change" : "changed"}`);
} finally {
  await prisma.$disconnect();
}
