import { prisma } from "./db.ts";
import { Ats } from "./generated/prisma/client.ts";

/**
 * What a job is called in public: "ai-script-editor-foxelli-group-12345", its title, its company and its row's
 * number. The number alone finds it. The id it's saved under (public_id, "ashby-foxelligroup-…") says which hiring
 * system it was read from, so it's never sent out, but it was the job's address before: it still finds the job.
 */

const words = (text: string, max: number) =>
  text.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    // Cut between words, unless the first is longer than that.
    .replace(new RegExp(`^(.{1,${max}})(?:-.*|$)`), "$1").slice(0, max).replace(/^-+|-+$/g, "");

export const jobAddress = (job: { id: bigint; title: string; companyName: string }) =>
  [words(job.title, 80), words(job.companyName, 40), String(job.id)].filter(Boolean).join("-");

const OLD_ID = new RegExp(`^(?:${Object.values(Ats).join("|")})-`);
const numberIn = (id: string) => id.match(/(?:^|-)(\d{1,18})$/)?.[1];

/** The jobs some public ids stand for, new or old, by the id as it was given. Ones we don't have are left out. */
export async function findJobs(ids: string[]) {
  const numbers = ids.flatMap((id) => numberIn(id) ?? []).map(BigInt);
  const rows = await prisma.job.findMany({
    where: { OR: [{ publicId: { in: ids } }, { id: { in: numbers } }] },
    select: { id: true, publicId: true, title: true, companyName: true },
  });
  const byOldId = new Map(rows.map((row) => [row.publicId, row]));
  const byNumber = new Map(rows.map((row) => [String(row.id), row]));
  const found = new Map<string, { id: bigint; address: string }>();
  for (const id of ids) {
    const number = numberIn(id);
    const row = byOldId.get(id) ?? (number ? byNumber.get(String(BigInt(number))) : undefined);
    if (!row) continue;
    const address = jobAddress(row);
    // Old ids can end in a number too, the hiring system's own: "greenhouse-gitlab-8325037" isn't our job 8325037.
    if (row.publicId !== id && OLD_ID.test(id) && id !== address) continue;
    found.set(id, { id: row.id, address });
  }
  return found;
}
