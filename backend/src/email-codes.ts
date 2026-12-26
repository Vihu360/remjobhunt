import { createHash, randomBytes, randomInt } from "node:crypto";
import { AccountError } from "./accounts.ts";
import { prisma } from "./db.ts";
import type { Account } from "./generated/prisma/client.ts";
import { mail } from "./email.ts";

/**
 * The 6-digit codes that show an email address belongs to whoever is signing up. An account is made, or a
 * sign-in finished, once the code comes back together with its ticket: a secret only the browser that asked
 * holds. So a code emailed because of one person's sign-up can't finish another's, with another password.
 */

const MINUTE = 60_000;
const CODE_LIVES = 10 * MINUTE;
/** How long a sign-up can go on asking for new codes. */
const TICKET_LIVES = 60 * MINUTE;
const RESEND_AFTER = MINUTE;
const MAX_TRIES = 5;
/** Emails an hour: to one address, for one visitor, and in all. MSG91 charges for each. */
const PER_HOUR = { email: 5, visitor: 20, all: 200 };

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const ago = (ms: number) => new Date(Date.now() - ms);

/** Emails a code. `passwordHash` is for a new account; without it, the code finishes a sign-in. Returns the ticket. */
export async function sendCode({ email, passwordHash, visitor, ticket = randomBytes(32).toString("hex") }: {
  email: string; passwordHash: string | null; visitor: string; ticket?: string;
}) {
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const { id } = await prisma.$transaction(async (tx) => {
    // One at a time, so requests sent at once can't slip past the limits.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('email_codes'))`;
    await tx.emailCode.deleteMany({ where: { createdAt: { lt: ago(24 * 60 * MINUTE) } } });
    const since = { createdAt: { gt: ago(60 * MINUTE) } };
    const [toEmail, forVisitor, all] = [
      await tx.emailCode.count({ where: { ...since, email } }),
      await tx.emailCode.count({ where: { ...since, visitor: hash(visitor) } }),
      await tx.emailCode.count({ where: since }),
    ];
    if (all >= PER_HOUR.all) console.error(`Email codes: the limit of ${PER_HOUR.all} an hour is reached.`);
    if (toEmail >= PER_HOUR.email || forVisitor >= PER_HOUR.visitor || all >= PER_HOUR.all) {
      throw new AccountError(429, "Too many codes asked for. Try again in an hour.");
    }
    return tx.emailCode.create({ data: { ticketHash: hash(ticket), email, passwordHash, visitor: hash(visitor), codeHash: hash(`${ticket}:${code}`) } });
  });
  try {
    await mail.sendCode(email, code);
  } catch (error) {
    // Nothing was sent, so it doesn't count.
    await prisma.emailCode.deleteMany({ where: { id } });
    throw error;
  }
  return ticket;
}

/** The last code sent for a ticket: earlier ones stop working. */
const latest = (ticket: string) => prisma.emailCode.findFirst({ where: { ticketHash: hash(ticket) }, orderBy: { id: "desc" } });

export async function resendCode(ticket: string, visitor: string) {
  const last = await latest(ticket);
  if (!last || last.usedAt || last.createdAt < ago(TICKET_LIVES)) throw new AccountError(400, "This took too long. Start again.");
  if (last.createdAt > ago(RESEND_AFTER)) throw new AccountError(429, "Wait a minute before asking for another code.");
  await sendCode({ email: last.email, passwordHash: last.passwordHash, visitor, ticket });
}

/** Checks a code, then makes the account or marks its email address as confirmed. */
export async function useCode(ticket: string, code: string): Promise<Account> {
  const last = await latest(ticket);
  if (!last || last.usedAt || last.createdAt < ago(CODE_LIVES)) throw new AccountError(400, "That code has expired. Ask for a new one.");
  // Counted before the check, so many guesses sent at once can't slip past the limit.
  const counted = await prisma.emailCode.updateMany({ where: { id: last.id, tries: { lt: MAX_TRIES } }, data: { tries: { increment: 1 } } });
  if (!counted.count) throw new AccountError(429, "Too many wrong codes. Ask for a new one.");
  if (hash(`${ticket}:${code}`) !== last.codeHash) throw new AccountError(400, "That code isn’t right. Check the email and try again.");

  const { email, passwordHash } = last;
  return prisma.$transaction(async (tx) => {
    const used = await tx.emailCode.updateMany({ where: { id: last.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!used.count) throw new AccountError(400, "That code has expired. Ask for a new one.");
    if (!passwordHash) return tx.account.update({ where: { email }, data: { emailVerifiedAt: new Date() } });
    const created = await tx.account.createMany({ data: { email, passwordHash, emailVerifiedAt: new Date() }, skipDuplicates: true });
    if (!created.count) {
      // Made with this address, but never confirmed: it goes to whoever can read the address's email.
      const taken = await tx.account.updateMany({ where: { email, emailVerifiedAt: null }, data: { passwordHash, emailVerifiedAt: new Date() } });
      if (!taken.count) throw new AccountError(409, "There’s already an account with this email. Sign in instead.");
      await tx.accountSession.deleteMany({ where: { account: { email } } });
    }
    return tx.account.findUniqueOrThrow({ where: { email } });
  });
}
