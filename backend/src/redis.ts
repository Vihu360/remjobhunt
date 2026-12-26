import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createClient } from "redis";

/**
 * Answers kept outside the program, so a new version starts with them. Only copies of what the database says: without
 * REDIS_URL, or while Redis can't be reached, everything works as before and is worked out from the database.
 */
export interface Stored<T> {
  at: number;
  value: T;
}

/** Longer than Redis ever takes when it's well: past this the database is asked instead. */
const PATIENCE_MS = 250;

const RETRY_MS = 5000;

const url = process.env.REDIS_URL;
const client = url
  ? createClient({ url, disableOfflineQueue: true, socket: { connectTimeout: 2000, reconnectStrategy: false } })
  : null;

if (client) {
  // One line when it's lost and one when it's back, not one a try.
  let lost = false;
  client.on("error", (error) => { if (!lost) console.error("Redis can't be reached, working without it:", error.message || error.code); lost = true; });
  client.on("ready", () => { console.log("Redis connected."); lost = false; });
  // A script or test that's done doesn't stay open for it. The client's own retries would keep it open, so these are ours.
  client.unref();
  const connect = () => { if (!client.isOpen) client.connect().catch(() => {}); };
  connect();
  setInterval(connect, RETRY_MS).unref();
}

/** The code that makes the answers: when it changes, those of the version before may have another shape and aren't read. */
function codeVersion() {
  const hash = createHash("sha256");
  const folder = new URL(".", import.meta.url);
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".ts")).sort()) hash.update(readFileSync(new URL(file, folder)));
  return hash.digest("hex").slice(0, 12);
}
let prefix = client ? `answers:${codeVersion()}` : "";

/** Leaves every answer behind, for tests. They go by themselves in time. */
export function forgetStored() {
  if (client) prefix = `answers:${randomUUID()}`;
}

async function soon<T>(work: Promise<T>): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(resolve, PATIENCE_MS, null); });
  try {
    return await Promise.race([work, late]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function readStored<T>(key: string): Promise<Stored<T> | null> {
  if (!client?.isReady) return null;
  const text = await soon(client.get(`${prefix}:${key}`));
  if (!text) return null;
  try {
    return JSON.parse(text) as Stored<T>;
  } catch {
    return null;
  }
}

/** Never waited for: an answer that couldn't be stored is only worked out again. */
export function store<T>(key: string, stored: Stored<T>, keepMs: number) {
  if (!client?.isReady || keepMs <= 0) return;
  client.set(`${prefix}:${key}`, JSON.stringify(stored), { expiration: { type: "PX", value: Math.ceil(keepMs) } }).catch(() => {});
}
