import { useSyncExternalStore } from "react";

// Small choices kept in the browser and shared by every component that reads them.
const listeners = new Set<() => void>();
const memory = new Map<string, string>();

function read(key: string) {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string) {
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is blocked: the choice still lasts until the page closes.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener("storage", notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

function isZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export const setZone = (zone: string) => write("zone", zone);

export function browserZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** The viewer's chosen time zone, or their device's. Null on the server. */
export function useZone() {
  return useSyncExternalStore(
    subscribe,
    () => {
      const saved = read("zone");
      return saved && isZone(saved) ? saved : browserZone();
    },
    () => null,
  );
}

// Saved jobs. Saving one is premium and goes on the account. Ones saved in this browser, from before that,
// still show, and move to the account once it has premium.
const SAVED = "saved-jobs";
let account: { email: string; premium: boolean; ids: string[] } | null = null;
const inBrowser = () => (read(SAVED) ?? "").split(",").filter(Boolean);
const savedIds = () => [...new Set([...inBrowser(), ...(account?.ids ?? [])])];

function setAccount(next: typeof account) {
  account = next;
  listeners.forEach((notify) => notify());
}

/** Jobs sent to the API at once. */
export const JOBS_AT_ONCE = 50;

async function send(path: string, method: "POST" | "DELETE", body?: unknown) {
  const response = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
}

/** Shows the saved jobs of whoever is signed in now (null for nobody), and with premium moves this browser's to their account. */
export async function syncSavedJobs(email: string | null, premium: boolean, ids: string[]) {
  if (!email) return setAccount(null);
  if (account?.email === email && account.premium === premium) return;
  const local = premium ? inBrowser() : [];
  setAccount({ email, premium, ids: [...new Set([...local, ...ids])] });
  if (!local.length) return;
  try {
    for (let i = 0; i < local.length; i += JOBS_AT_ONCE) await send("/api/saved-jobs", "POST", { ids: local.slice(i, i + JOBS_AT_ONCE) });
    write(SAVED, "");
  } catch {
    // They stay in the browser too, and move on the next visit.
  }
}

/** Changes the account's list at once, and puts it back if the change doesn't reach the account. */
async function changeAccount(change: (ids: string[]) => string[], work: () => Promise<void>) {
  if (!account) return;
  const before = account;
  setAccount({ ...before, ids: change(before.ids) });
  try {
    await work();
  } catch {
    if (account?.email === before.email) setAccount({ ...account, ids: before.ids });
  }
}

/** Saves a job to the account. Needs premium: see useSavedJobs in premium.tsx. */
export const saveJob = (id: string) =>
  changeAccount((ids) => [...ids, id], () => send("/api/saved-jobs", "POST", { ids: [id] }));

/** Takes a job off the list, wherever it was saved. Needs no premium. */
export async function unsaveJob(id: string) {
  const local = inBrowser();
  if (local.includes(id)) write(SAVED, local.filter((x) => x !== id).join(","));
  if (account?.ids.includes(id)) await changeAccount((ids) => ids.filter((x) => x !== id), () => send(`/api/saved-jobs/${encodeURIComponent(id)}`, "DELETE"));
}

/** Ids of the saved jobs, the first saved first. */
export function useSavedIds() {
  const raw = useSyncExternalStore(subscribe, () => savedIds().join(","), () => "");
  return raw ? raw.split(",") : [];
}

// Whether whoever uses this browser had premium last time, so their page can say it's on its way instead of offering
// it to them for a moment. It opens nothing: the API decides that.
const HAD_PREMIUM = "had-premium";
export const rememberPremium = (premium: boolean) => { if ((read(HAD_PREMIUM) === "1") !== premium) write(HAD_PREMIUM, premium ? "1" : ""); };
export const useHadPremium = () => useSyncExternalStore(subscribe, () => read(HAD_PREMIUM) === "1", () => false);
