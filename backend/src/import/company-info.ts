import { prisma } from "../db.ts";
import { lookUpDescription, websiteOf } from "./about.ts";
import type { Board } from "./companies.ts";
import { companyKey } from "./direct-boards.ts";
import { lookUpLogo } from "./logos.ts";

/**
 * A company's logo and description, looked up the first time its jobs are saved, so a new company
 * shows them from its first import. fillLogos and fillDescriptions still look again after a month,
 * and catch any company this missed.
 */
export async function lookUpNewCompany(companyId: bigint, board: Pick<Board, "ats" | "token">) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, name: true, careersUrl: true, websiteUrl: true, logoUrl: true, logoCheckedAt: true, descriptionCheckedAt: true },
  });
  if (!company) return;
  const needsLogo = !company.logoUrl && !company.logoCheckedAt;
  const needsDescription = !company.descriptionCheckedAt;
  if (!needsLogo && !needsDescription) return;
  // A website a listing site gave us, for companies whose board names none.
  let websiteUrl = company.websiteUrl;
  if (!websiteUrl && needsDescription) {
    const listing = await prisma.discoveryListing.findFirst({
      where: { companyKey: companyKey(company.name), website: { not: "" } },
      select: { website: true },
    });
    websiteUrl = websiteOf(listing?.website);
  }
  await Promise.all([
    needsLogo ? lookUpLogo(company.id, board) : null,
    needsDescription ? lookUpDescription({ ...company, websiteUrl }, board) : null,
  ]);
}
