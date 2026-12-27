"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { MyAd } from "@/lib/ads";
import { identify, track } from "@/lib/analytics";
import { rememberPremium, saveJob, syncSavedJobs, unsaveJob, useSavedIds } from "@/lib/stored";
import { PremiumModal, type View } from "./premium-modal";

export interface Plan {
  id: string;
  label: string;
  /** US dollars. */
  price: number;
  /** "a month", "every 2 weeks" */
  renews: string;
  /** The one picked to begin with. */
  recommended: boolean;
}

/** Who's signed in and what's on sale, as GET /api/account answers. */
export interface Me {
  account: { email: string; subscription: { plan: string; renews: boolean; periodEndsAt: string } | null; ads: MyAd[] } | null;
  premium: boolean;
  /** Ids of the account's saved jobs, the first saved first. */
  savedJobs: string[];
  plans: Plan[];
  /** False until the Dodo Payments keys are set on the API. */
  paymentsReady: boolean;
}

/** The answer to a sign-up, or to a first sign-in: a code was emailed, and goes back with the ticket. */
export interface Confirm {
  confirm: { email: string; ticket: string };
}

/** Calls the API, throwing a sentence to show when it refuses. */
export async function request<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, body === undefined ? undefined : {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
  } catch {
    throw new Error("We couldn’t reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "That didn’t go through. Try again in a moment.");
  return data;
}

let asking: Promise<Me> | null = null;
/** Who's signed in. Asked again while the answer is on its way, it waits for that one (React starts everything twice in development). */
const askWho = () => (asking ??= request<Me>("/api/account").finally(() => { asking = null; }));

const Premium = createContext<{ me: Me | null; loaded: boolean; open: (view?: View, source?: string, plan?: string) => void; reload: () => Promise<void> } | null>(null);

export function usePremium() {
  const value = useContext(Premium);
  if (!value) throw new Error("usePremium needs PremiumProvider above it.");
  return value;
}

/** Bookmarks. Saved jobs show for everyone; saving another is premium, so without it the button opens the plans. */
export function useSavedJobs() {
  const { me, loaded, open } = usePremium();
  const ids = useSavedIds();
  return {
    ids,
    isSaved: (id: string) => ids.includes(id),
    toggle: (id: string) => {
      // For the moment it takes to learn who this is, there's nothing right to do.
      if (!loaded) return;
      if (ids.includes(id)) {
        track("job_unsaved", { job_id: id });
        void unsaveJob(id);
      } else if (!me?.premium) open("main", "save_job");
      else if (!me.account) open("sign-in", "save_job");
      else {
        track("job_saved", { job_id: id });
        void saveJob(id);
      }
    },
  };
}

/** What the checkout page adds to the address people come back to. */
const CHECKOUT_PARAMS = ["checkout", "subscription_id", "payment_id", "status", "email", "license_key"];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Keeps who's signed in for the whole site, and holds the one premium modal any button can open. */
export function PremiumProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  /** Whether we've asked who's signed in, even if there was no answer. */
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View | null>(null);
  /** Id of the plan picked, once one is. */
  const [picked, setPicked] = useState<string | null>(null);

  const accept = useCallback((next: Me) => {
    setMe(next);
    rememberPremium(next.premium);
    void identify(next.account && { email: next.account.email, premium: next.premium, plan: next.account.subscription?.plan ?? null });
    void syncSavedJobs(next.account?.email ?? null, next.premium, next.savedJobs);
  }, []);

  const load = useCallback(() => askWho().then(accept).catch(() => {}).finally(() => setLoaded(true)), [accept]);
  /** `source` says which button it was, to see what makes people want premium. `plan` is the one to have picked. */
  const open = useCallback((next: View = "main", source = "other", plan?: string) => {
    track("premium_modal_opened", { view: next, source, plan });
    if (plan) setPicked(plan);
    setView(next);
    void load();
  }, [load]);

  useEffect(() => {
    // No clean-up: this stays mounted for as long as the site is open.
    async function start() {
      const url = new URL(location.href);
      if (url.searchParams.get("checkout") !== "done") return load();
      const failed = url.searchParams.get("status") === "failed";
      for (const name of CHECKOUT_PARAMS) url.searchParams.delete(name);
      router.replace(url.pathname + url.search + url.hash, { scroll: false });
      await load();
      if (failed) {
        track("checkout_failed");
        return setView("failed");
      }
      setView("confirming");
      // Dodo can take a few seconds to settle a payment.
      for (let i = 0; i < 8; i++) {
        const now = await request<Me>("/api/account/refresh", {}).catch(() => null);
        if (now?.premium) {
          accept(now);
          track("premium_purchased", { plan: now.account?.subscription?.plan, price: now.plans.find((p) => p.id === now.account?.subscription?.plan)?.price });
          return setView("done");
        }
        await wait(2500);
      }
      setView("slow");
    }
    void start();
  }, [accept, load, router]);

  /** After a change made elsewhere on the page: asks again. */
  const reload = useCallback(async () => {
    accept(await request<Me>("/api/account"));
  }, [accept]);

  const value = useMemo(() => ({ me, loaded, open, reload }), [me, loaded, open, reload]);
  return (
    <Premium value={value}>
      {children}
      <PremiumModal view={view} setView={setView} picked={picked} setPicked={setPicked} me={me} onChange={accept} />
    </Premium>
  );
}

/** A button that opens the modal: at the plans, unless `view` says otherwise. */
export function PremiumButton({ className, view, source, children }: { className?: string; view?: View; source: string; children: ReactNode }) {
  const { open } = usePremium();
  return <button type="button" className={className} aria-haspopup="dialog" onClick={() => open(view, source)}>{children}</button>;
}

/** Opens the modal with this plan picked. Someone who has premium goes to their account instead, where the modal takes them anyway. */
export function PlanButton({ plan, className, children }: { plan: string; className?: string; children: ReactNode }) {
  const { me, open } = usePremium();
  return <button type="button" className={className} aria-haspopup="dialog" onClick={() => open("main", "pricing_page", plan)}>{me?.premium ? "See your plan" : children}</button>;
}
