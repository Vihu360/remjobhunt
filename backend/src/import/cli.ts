import { prisma } from "../db.ts";
import { importJobs } from "./run.ts";

const started = Date.now();
console.log("Importing remote jobs from company job boards, Wellfound, We Work Remotely and Y Combinator…");
try {
  // --wellfound reads Wellfound now even if it was read within WELLFOUND_EVERY_HOURS.
  const result = await importJobs(console.log, {
    forceWellfound: process.argv.includes("--wellfound"),
    // Every YC company's page now, not only this hour's: for the first read.
    allYCombinator: process.argv.includes("--ycombinator-all"),
  });
  console.log(
    `${result.jobsOpen} open jobs. Read ${result.boardsOk} boards${result.boardsFailed ? `, ${result.boardsFailed} failed` : ""}; ` +
    `${result.changed} jobs new or changed, ${result.closed} closed as no longer listed, ${result.duplicates} hidden as duplicates, in ${Math.round((Date.now() - started) / 1000)}s.`,
  );
} finally {
  await prisma.$disconnect();
}
