import { prisma } from "../db.ts";
import { resolveCompanies } from "./direct-boards.ts";
import { loadListing } from "./run.ts";
import type { Ats } from "./companies.ts";

// Finds the job boards of companies listed on Wellfound and We Work Remotely. `--recheck` checks every company again;
// `--only=bamboohr` looks for the companies still without a board on that hiring system alone.
const started = Date.now();
try {
  const listing = await loadListing();
  if (!listing.length) {
    console.log("No listings saved yet. Run `npm run import` first.");
    process.exitCode = 1;
  } else {
    const resolutions = await resolveCompanies(listing, console.log, {
      recheck: process.argv.includes("--recheck"),
      only: process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",") as Ats[] | undefined,
    });
    const all = Object.values(resolutions);
    const found = all.filter((r) => r.board);
    const byAts = Object.entries(Object.groupBy(found, (r) => r.board!.ats)).map(([ats, list]) => `${ats} ${list!.length}`);
    console.log(`${found.length} of ${all.length} listed companies have their own board (${byAts.join(", ")}) in ${Math.round((Date.now() - started) / 1000)}s.`);
    console.log("Saved to the board_searches table. Run `npm run import` to put their jobs on the site.");
  }
} finally {
  await prisma.$disconnect();
}
