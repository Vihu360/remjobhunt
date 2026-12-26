import { AccountError } from "./accounts.ts";
import { prisma } from "./db.ts";
import type { Account } from "./generated/prisma/client.ts";
import { findJobs, jobAddress } from "./job-address.ts";

/** Bookmarked jobs, kept on the account. */

const MAX_SAVED = 500;

/** The public ids of the account's saved jobs, the first saved first. */
export async function savedJobIds(accountId: bigint) {
  const rows = await prisma.savedJob.findMany({
    where: { accountId }, orderBy: [{ savedAt: "asc" }, { jobId: "asc" }], select: { job: { select: { id: true, title: true, companyName: true } } },
  });
  return rows.map((row) => jobAddress(row.job));
}

/** Saves jobs, in the order given. Ones already saved, or that we don't know, change nothing. */
export async function saveJobs(account: Account, publicIds: string[]) {
  const ids = [...new Set([...(await findJobs(publicIds)).values()].map((job) => job.id))];
  const count = await prisma.savedJob.count({ where: { accountId: account.id, jobId: { notIn: ids } } });
  if (count + ids.length > MAX_SAVED) throw new AccountError(409, `You can save up to ${MAX_SAVED} jobs. Remove some first.`);
  const now = Date.now();
  await prisma.savedJob.createMany({
    data: ids.map((jobId, i) => ({ accountId: account.id, jobId, savedAt: new Date(now + i) })),
    skipDuplicates: true,
  });
}

export async function unsaveJob(account: Account, publicId: string) {
  const job = (await findJobs([publicId])).get(publicId);
  if (job) await prisma.savedJob.deleteMany({ where: { accountId: account.id, jobId: job.id } });
}
