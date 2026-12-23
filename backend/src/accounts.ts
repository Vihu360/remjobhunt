import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { prisma } from "./db.ts";
import { Prisma, type Account } from "./generated/prisma/client.ts";

/** Sign-up, sign-in and the cookie that keeps someone signed in. */

const COOKIE = "remotejobs_session";
const SESSION_DAYS = 90;

/** The site's address, as people's browsers open it. Dodo sends them back here after paying. */
export const SITE_URL = new URL(process.env.SITE_URL || "http://localhost:3000").origin;

// Passwords. scrypt with 32 MB of memory and three passes, as OWASP advises.
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((resolve, reject) => {
  scrypt(password.normalize("NFKC"), salt, 32, COST, (error, key) => (error ? reject(error) : resolve(key)));
});

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

/** Without a saved hash it does the same work, so the time taken doesn't tell whether an account exists. */
async function passwordMatches(password: string, saved: string | undefined) {
  const [salt, key] = (saved ?? `${"0".repeat(32)}:${"0".repeat(64)}`).split(":").map((part) => Buffer.from(part, "hex"));
  return timingSafeEqual(await derive(password, salt), key) && saved !== undefined;
}

// Wrong passwords per email, kept in memory: ten in 15 minutes, then a wait.
const WINDOW = 15 * 60_000;
const MAX_WRONG = 10;
const wrong = new Map<string, { count: number; since: number }>();
function tooManyWrong(email: string) {
  for (const [key, entry] of wrong) if (Date.now() - entry.since > WINDOW) wrong.delete(key);
  return (wrong.get(email)?.count ?? 0) >= MAX_WRONG;
}
function countWrong(email: string) {
  const entry = wrong.get(email) ?? { count: 0, since: Date.now() };
  wrong.set(email, { ...entry, count: entry.count + 1 });
}

/** Something the person can put right, with the sentence to show them. */
export class AccountError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function signUp(email: string, password: string) {
  const passwordHash = await hashPassword(password);
  try {
    return await prisma.account.create({ data: { email, passwordHash } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AccountError(409, "There’s already an account with this email. Sign in instead.");
    }
    throw error;
  }
}

export async function signIn(email: string, password: string) {
  if (tooManyWrong(email)) throw new AccountError(429, "Too many wrong passwords. Try again in 15 minutes.");
  // Counted before the check, so many guesses sent at once can't slip past the limit.
  countWrong(email);
  const account = await prisma.account.findUnique({ where: { email } });
  if (!(await passwordMatches(password, account?.passwordHash))) throw new AccountError(401, "That email and password don’t match.");
  wrong.delete(email);
  return account!;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function sessionToken(req: Request) {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === COOKIE && /^[0-9a-f]{64}$/.test(value ?? "")) return value;
  }
  return null;
}

/** httpOnly: scripts on the page can't read it. Lax: other sites can't send requests with it. */
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: SITE_URL.startsWith("https:"), path: "/" } as const;

export async function startSession(res: Response, account: Account) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await prisma.accountSession.deleteMany({ where: { accountId: account.id, expiresAt: { lt: new Date() } } });
  await prisma.accountSession.create({ data: { tokenHash: hashToken(token), accountId: account.id, expiresAt } });
  res.cookie(COOKIE, token, { ...cookieOptions, expires: expiresAt });
}

export async function endSession(req: Request, res: Response) {
  const token = sessionToken(req);
  if (token) await prisma.accountSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  res.clearCookie(COOKIE, cookieOptions);
}

/** Who sent the request, or null when nobody's signed in. */
export function signedIn(req: Request): Promise<Account | null> {
  let account = asked.get(req);
  if (!account) asked.set(req, account = findSignedIn(req));
  return account;
}
/** The premium check and the route both ask about the same request: look it up once. */
const asked = new WeakMap<Request, Promise<Account | null>>();

async function findSignedIn(req: Request): Promise<Account | null> {
  const token = sessionToken(req);
  if (!token) return null;
  const session = await prisma.accountSession.findUnique({ where: { tokenHash: hashToken(token) }, include: { account: true } });
  return session && session.expiresAt > new Date() ? session.account : null;
}
