import { AccountError } from "./accounts.ts";
import { prisma } from "./db.ts";
import type { Account } from "./generated/prisma/client.ts";

/** Bookmarked jobs, kept on the account. */

const MAX_SAVED = 500;

/** The public ids of the account's saved jobs, the first saved first. */
export async function savedJobIds(accountId: bigint) {
  const rows = await prisma.savedJob.findMany({ where: { accountId }, orderBy: [{ savedAt: "asc" }, { jobId: "asc" }], select: { job: { select: { publicId: true } } } });
  return rows.map((row) => row.job.publicId);
}

/** Saves jobs, in the order given. Ones already saved, or that we don't know, change nothing. */
export async function saveJobs(account: Account, publicIds: string[]) {
  const jobs = await prisma.job.findMany({ where: { publicId: { in: publicIds } }, select: { id: true, publicId: true } });
  const count = await prisma.savedJob.count({ where: { accountId: account.id, jobId: { notIn: jobs.map((j) => j.id) } } });
  if (count + jobs.length > MAX_SAVED) throw new AccountError(409, `You can save up to ${MAX_SAVED} jobs. Remove some first.`);
  const now = Date.now();
  await prisma.savedJob.createMany({
    data: jobs.map((j) => ({ accountId: account.id, jobId: j.id, savedAt: new Date(now + publicIds.indexOf(j.publicId)) })),
    skipDuplicates: true,
  });
}

export async function unsaveJob(account: Account, publicId: string) {
  await prisma.savedJob.deleteMany({ where: { accountId: account.id, job: { publicId } } });
}
