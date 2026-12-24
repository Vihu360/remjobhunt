import { prisma } from "../db.ts";
import { discoverAtsList } from "./ats-list.ts";
import { DISCOVERABLE, discoverBoards } from "./commoncrawl.ts";
import type { Ats } from "./companies.ts";
import { discoverHackerNews } from "./hackernews.ts";
import { discoverHimalayas } from "./himalayas.ts";
import { discoverPortfolio } from "./portfolio.ts";
import { discoverRemjobs } from "./remjobs.ts";
import { searchWebsites } from "./website-boards.ts";
import { discoverWorkingNomads } from "./workingnomads.ts";

// Finds boards and checks them:
//   `npm run discover -- --ats=bamboohr --crawls=6`   boards in Common Crawl on one hiring system
//   `npm run discover -- --source=portfolio`          startups on investors' portfolio job boards
//   `npm run discover -- --source=hackernews`         companies in Hacker News "Who is hiring?" threads
//   `npm run discover -- --source=remjobs`            companies listed on remjobs.works
//   `npm run discover -- --source=himalayas`          companies hiring on Himalayas (needs HIMALAYAS_API_KEY; about two hours; --force rereads a fresh one)
//   `npm run discover -- --source=workingnomads`      boards in Working Nomads jobs' apply links
//   `npm run discover -- --source=atslist`            boards on the open ats-job-boards list (hours the first time; safe to stop and run again)
//   `npm run discover -- --source=websites`           boards on the websites of companies with none found yet
// Boards with jobs are then read by every import. Checked boards are checked again after a week.
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const started = Date.now();
const seconds = () => Math.round((Date.now() - started) / 1000);
try {
  const source = arg("source");
  if (source === "websites") {
    const result = await searchWebsites(console.log);
    console.log(`Website search: ${JSON.stringify(result)}, in ${seconds()}s. Run \`npm run import\` to put them on the site.`);
  } else if (source === "himalayas") {
    const { companies, found } = await discoverHimalayas(console.log, { force: process.argv.includes("--force") });
    console.log(`Himalayas: ${companies} companies, ${found} with their own board found, in ${seconds()}s. Run \`npm run import\` to put them on the site.`);
  } else if (source === "workingnomads") {
    const { boards, checked, withJobs } = await discoverWorkingNomads(console.log);
    const total = await prisma.foundBoard.count({ where: { foundVia: "workingnomads", wanted: { gt: 0 } } });
    console.log(`Working Nomads: ${boards} boards, checked ${checked} in ${seconds()}s, ${withJobs} have jobs (${total} found this way in all). Run \`npm run import\` to put them on the site.`);
  } else if (source === "atslist") {
    const { boards, checked, withJobs } = await discoverAtsList(console.log, { budgetMs: Infinity });
    console.log(`Board list: ${boards} boards, checked ${checked} in ${seconds()}s, kept ${withJobs}. Run \`npm run import\` to put them on the site.`);
  } else if (source === "remjobs") {
    const { companies, found } = await discoverRemjobs(console.log);
    console.log(`remjobs: ${companies} companies, ${found} with their own board found, in ${seconds()}s. Run \`npm run import\` to put them on the site.`);
  } else if (source === "portfolio" || source === "hackernews") {
    const { boards, checked, withJobs } = source === "portfolio" ? await discoverPortfolio(console.log) : await discoverHackerNews(console.log);
    const total = await prisma.foundBoard.count({ where: { foundVia: source, wanted: { gt: 0 } } });
    console.log(`${source}: ${boards} boards, checked ${checked} in ${seconds()}s, ${withJobs} have jobs (${total} found this way in all). Run \`npm run import\` to put them on the site.`);
  } else {
    const ats = (arg("ats") ?? "bamboohr") as Ats;
    if (!DISCOVERABLE.includes(ats)) throw new Error(`Discovery works for ${DISCOVERABLE.join(", ")}, not ${ats}`);
    const { checked, withJobs } = await discoverBoards(ats, { crawls: Number(arg("crawls") ?? 6) }, console.log);
    const total = await prisma.foundBoard.count({ where: { ats, wanted: { gt: 0 } } });
    console.log(`Checked ${checked} ${ats} boards in ${seconds()}s: ${withJobs} have jobs (${total} in all). Run \`npm run import\` to put them on the site.`);
  }
} finally {
  await prisma.$disconnect();
}
