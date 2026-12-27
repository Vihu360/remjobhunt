"use client";

import { ArrowRight, Bookmark, Check, ExternalLink, FileText, Globe, LoaderCircle, Lock, Megaphone, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { adImage, type MyAd } from "@/lib/ads";
import { track } from "@/lib/analytics";
import { EditAd } from "./ad-form";
import { request, type Confirm, type Me } from "./premium";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import styles from "./premium.module.css";

/** "main" is the plans. Someone who has premium sees their account instead. The last four follow a checkout. */
export type View = "main" | "account" | "sign-up" | "sign-in" | "code" | "confirming" | "done" | "slow" | "failed";

const TITLES: Record<View, string> = {
  main: "Get premium", account: "Your account", "sign-up": "Create your account", "sign-in": "Sign in", code: "Check your email",
  confirming: "Confirming your payment", done: "You have premium", slow: "Your payment is still settling", failed: "The payment didn’t go through",
};

/** What premium opens, listed beside the plans. */
const FEATURES = [
  { icon: FileText, name: "Full job descriptions", about: "Read everything the company wrote, not just the opening." },
  { icon: ExternalLink, name: "The apply link on every job", about: "Go straight to the application on the employer’s own site." },
  { icon: Globe, name: "Every company", about: "Search them all, see each one’s open roles, and open its website and careers page." },
  { icon: UsersRound, name: "Founder details", about: "See who founded the company, with their LinkedIn and X, where we’ve found them." },
  { icon: Bookmark, name: "Saved jobs", about: "Bookmark any job and come back to it on every device you use." },
];

const date = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });

const adStatus = ({ state, until }: MyAd) =>
  state === "live" ? `Live until ${date.format(new Date(until!))}` : state === "ended" ? `Ended ${date.format(new Date(until!))}` : state === "refunded" ? "Refunded" : "Taken down";

export function PremiumModal({ view, setView, picked, setPicked, me, onChange }: {
  view: View | null; setView: (view: View | null) => void; picked: string | null; setPicked: (plan: string) => void; me: Me | null; onChange: (me: Me) => void;
}) {
  /** Signing up on the way to paying for the plan picked, rather than just for an account. */
  const [buying, setBuying] = useState(false);
  /** The ad being edited, in place of the account. */
  const [editing, setEditing] = useState<MyAd | null>(null);
  /** The sign-up or sign-in waiting for the code we emailed. */
  const [waiting, setWaiting] = useState<(Confirm["confirm"] & { signingUp: boolean }) | null>(null);
  /** Another code was sent. */
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const plan = me?.plans.find((p) => p.id === picked) ?? me?.plans.find((p) => p.recommended) ?? me?.plans[0];
  const subscription = me?.account?.subscription;
  const show = (next: View | null, toPay = false) => { setError(""); setWaiting(null); setEditing(null); setBuying(toPay); setView(next); };
  // Signed out, there's no account to show.
  const at = view === "main" && me?.premium ? "account" : view === "account" && me && !me.account && !me.premium ? "sign-in" : view;

  /** Runs one request at a time, showing what went wrong if it fails. */
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That didn’t go through. Try again in a moment.");
    }
    setBusy(false);
  }

  async function pay() {
    const { url } = await request<{ url: string }>("/api/checkout", { plan: plan!.id, returnTo: location.pathname + location.search });
    track("checkout_started", { plan: plan!.id, price: plan!.price });
    location.assign(url);
    // Stay busy while the browser leaves for the checkout page.
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }

  function choose() {
    if (!me!.paymentsReady) return setError("Payments aren’t open yet. Check back soon.");
    if (!me!.account) return show("sign-up", true);
    void run(pay);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const signingUp = at === "sign-up";
    void run(async () => {
      const next = await request<Me | Confirm>(`/api/account/${signingUp ? "sign-up" : "sign-in"}`, { email: form.get("email"), password: form.get("password") });
      if (!("confirm" in next)) return enter(next, signingUp);
      track("email_code_sent", { buying });
      setResent(false);
      setWaiting({ ...next.confirm, signingUp });
      setView("code");
    });
  }

  async function enter(next: Me, signingUp: boolean) {
    onChange(next);
    track(signingUp ? "signed_up" : "signed_in", { buying });
    // A new account goes on to pay for the plan just picked. Someone signing in sees what they have first.
    setView(buying ? "main" : "account");
    if (signingUp && buying) await pay();
  }

  function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    void run(async () => {
      const { ticket, signingUp } = waiting!;
      const next = await request<Me>("/api/account/confirm", { ticket, code });
      setWaiting(null);
      await enter(next, signingUp);
    });
  }

  function resend() {
    setResent(false);
    void run(async () => {
      await request("/api/account/resend", { ticket: waiting!.ticket });
      setResent(true);
    });
  }

  const post = (path: string, body: unknown) => run(async () => onChange(await request<Me>(path, body)));
  const signOut = me?.account && (
    <p className={styles.switch}>
      Signed in as {me.account.email}. <button type="button" disabled={busy} onClick={() => { track("signed_out"); void post("/api/account/sign-out", {}); }}>Sign out</button>
    </p>
  );
  const title = at === "account" && editing ? "Edit your ad" : at ? TITLES[at] : "";
  // Picking a plan, and signing up or in on the way to paying for it.
  const selling = (at === "main" && !!me) || (buying && (at === "sign-up" || at === "sign-in" || at === "code"));

  return (
    <Dialog open={view !== null} onOpenChange={(open) => { if (!open) show(null); }}>
      <DialogContent className={`${styles.modal} ${selling ? styles.wide : ""}`}>
        {selling && (
          <section className={styles.features} aria-labelledby="features-title">
            <h3 id="features-title">What you get with premium</h3>
            <ul>
              {FEATURES.map(({ icon: Icon, name, about }) => (
                <li key={name}><Icon size={20} aria-hidden /><div><strong>{name}</strong><p>{about}</p></div></li>
              ))}
            </ul>
            <p className={styles.every}>Every plan includes all of this.</p>
          </section>
        )}
        <div className={styles.body}>
          <DialogTitle className={styles.title}>{title}</DialogTitle>

          {(at === "main" || at === "account") && !me && <DialogDescription className={styles.intro}>Loading…</DialogDescription>}

          {at === "main" && me && plan && (
            <>
              <DialogDescription className={styles.intro}>
                Pick how long you want it for.
              </DialogDescription>
              <fieldset className={styles.plans} disabled={busy}>
                <legend className="visually-hidden">How long</legend>
                {me.plans.map((p) => (
                  <label key={p.id} className={styles.plan}>
                    <input type="radio" name="plan" value={p.id} checked={p.id === plan.id} onChange={() => { track("plan_selected", { plan: p.id, price: p.price }); setPicked(p.id); }} />
                    <span className={styles.tick} aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
                    <span className={styles.length}>{p.label}</span>
                    {p.recommended && <span className={styles.recommended}>Recommended</span>}
                    <strong>${p.price}</strong>
                  </label>
                ))}
              </fieldset>
              <p className={styles.renews}>Renews at <strong>${plan.price} {plan.renews}</strong>, plus tax where it applies. Cancel anytime.</p>
              {error && <p className={styles.error} role="alert">{error}</p>}
              <button type="button" className={`button ${styles.primary}`} disabled={busy} onClick={choose}>
                {busy ? "Opening checkout" : me.account ? `Pay $${plan.price}` : `Sign up, then pay $${plan.price}`} <ArrowRight size={18} aria-hidden />
              </button>
              <p className={styles.secure}><Lock size={15} aria-hidden /> Secure checkout by Dodo Payments</p>
              {signOut || <p className={styles.switch}>Already have an account? <button type="button" onClick={() => show("sign-in", true)}>Sign in</button></p>}
            </>
          )}

          {at === "account" && editing && (
            <>
              <DialogDescription className={styles.intro}>{adStatus(editing)}. Changes show as soon as you save.</DialogDescription>
              <EditAd ad={editing} onSaved={() => setEditing(null)} />
              <p className={styles.switch}><button type="button" onClick={() => setEditing(null)}>Back to your account</button></p>
            </>
          )}

          {at === "account" && !editing && me && (
            <>
              <DialogDescription className={styles.intro}>
                {!me.premium ? "You’re on the free plan. Premium opens full descriptions, apply links, company pages, founder details and saved jobs."
                  : !subscription ? "Full descriptions, apply links, company pages, founder details and saved jobs are all open."
                  : subscription.renews ? `Your ${me.plans.find((p) => p.id === subscription.plan)?.label ?? ""} plan renews on ${date.format(new Date(subscription.periodEndsAt))}.`
                  : `Your plan won’t renew. You have premium until ${date.format(new Date(subscription.periodEndsAt))}.`}
              </DialogDescription>
              {error && <p className={styles.error} role="alert">{error}</p>}
              {me.account && (me.premium || me.savedJobs.length > 0) && <Link href="/saved" className={`button ${me.premium ? styles.primary : styles.secondary}`} onClick={() => show(null)}><Bookmark size={18} aria-hidden /> Your saved jobs</Link>}
              {subscription && (
                <button type="button" className={`button ${styles.secondary}`} disabled={busy} onClick={() => run(async () => {
                  const renew = !subscription.renews;
                  onChange(await request<Me>("/api/account/renewal", { renew }));
                  track("renewal_changed", { renews: renew, plan: subscription.plan });
                })}>
                  {subscription.renews ? "Cancel renewal" : "Turn renewal back on"}
                </button>
              )}
              {!me.premium && <button type="button" className={`button ${styles.primary}`} onClick={() => show("main")}>See the premium plans</button>}
              {me.account && me.account.ads.length > 0 && (
                <section className={styles.ads} aria-labelledby="my-ads">
                  <h3 id="my-ads">My ads</h3>
                  <ul>
                    {me.account.ads.map((ad) => (
                      <li key={ad.id}>
                        {/* Only a live ad's image is served. */}
                        {/* eslint-disable-next-line @next/next/no-img-element -- already small, and served by the API */}
                        {ad.state === "live" ? <img src={adImage(ad)} alt="" width={40} height={40} /> : <Megaphone size={20} aria-hidden />}
                        <div><strong>{ad.name}</strong><p>{ad.description}</p><p className={ad.state === "live" ? styles.live : undefined}>{adStatus(ad)}</p></div>
                        {ad.state === "live" && <button type="button" aria-label={`Edit ${ad.name}`} onClick={() => setEditing(ad)}>Edit</button>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {signOut}
            </>
          )}

          {(at === "sign-up" || at === "sign-in") && (
            <>
              <DialogDescription className={styles.intro}>
                {at === "sign-up" ? (buying ? "Your premium is kept on this account, so you can use it on any device." : "It’s free. You can add premium whenever you like.") : "Use the email and password you signed up with."}
              </DialogDescription>
              <form key={at} className={styles.form} onSubmit={submit} noValidate>
                <label htmlFor="account-email">Email address</label>
                <input id="account-email" name="email" type="email" autoComplete="email" maxLength={254} autoFocus aria-describedby={error ? "account-error" : undefined} />
                <label htmlFor="account-password">Password</label>
                <input id="account-password" name="password" type="password" maxLength={200} autoComplete={at === "sign-up" ? "new-password" : "current-password"}
                  aria-describedby={error ? "account-error" : at === "sign-up" ? "password-hint" : undefined} />
                {at === "sign-up" && !error && <p id="password-hint" className={styles.hint}>At least 8 characters.</p>}
                {error && <p id="account-error" className={styles.error} role="alert">{error}</p>}
                <button className={`button ${styles.primary}`} disabled={busy}>
                  {at === "sign-in" ? (busy ? "Signing in" : "Sign in") : busy ? "Creating your account" : !buying ? "Create account" : <>Continue to pay ${plan?.price} <ArrowRight size={18} aria-hidden /></>}
                </button>
              </form>
              <p className={styles.switch}>
                {at === "sign-up" ? "Already have an account? " : "New here? "}
                <button type="button" disabled={busy} onClick={() => show(at === "sign-up" ? "sign-in" : "sign-up", buying)}>{at === "sign-up" ? "Sign in" : "Create an account"}</button>
              </p>
            </>
          )}

          {at === "code" && waiting && (
            <>
              <DialogDescription className={styles.intro}>We sent a 6-digit code to <strong>{waiting.email}</strong>. It works for 10 minutes.</DialogDescription>
              <form className={styles.form} onSubmit={submitCode} noValidate>
                <label htmlFor="email-code">Code</label>
                <input id="email-code" name="code" className={styles.code} inputMode="numeric" autoComplete="one-time-code" maxLength={12} autoFocus
                  aria-invalid={!!error} aria-describedby={error ? "code-error" : "code-hint"} />
                {error ? <p id="code-error" className={styles.error} role="alert">{error}</p>
                  : <p id="code-hint" className={styles.hint} role="status">{resent ? "We sent a new code. The old one no longer works." : "Can’t find it? Look in your spam folder."}</p>}
                <button className={`button ${styles.primary}`} disabled={busy}>
                  {busy ? "One moment" : !waiting.signingUp || !buying ? "Confirm" : <>Confirm, then pay ${plan?.price} <ArrowRight size={18} aria-hidden /></>}
                </button>
              </form>
              <p className={styles.switch}>
                <button type="button" disabled={busy} onClick={resend}>Send a new code</button> or{" "}
                <button type="button" disabled={busy} onClick={() => show(waiting.signingUp ? "sign-up" : "sign-in", buying)}>use another email</button>
              </p>
            </>
          )}

          {view === "confirming" && (
            <DialogDescription className={`${styles.intro} ${styles.waiting}`} role="status">
              <LoaderCircle size={20} aria-hidden /> Checking with Dodo Payments. This takes a few seconds.
            </DialogDescription>
          )}
          {view === "done" && (
            <>
              <DialogDescription className={styles.intro}>Full descriptions, apply links, company pages and founder details are open on every job now, and you can save jobs.</DialogDescription>
              {/* Bought on the pricing page, there are no jobs behind this. */}
              {location.pathname === "/pricing" ? <Link href="/jobs" className={`button ${styles.primary}`} onClick={() => show(null)}>See the jobs</Link>
                : <button type="button" className={`button ${styles.primary}`} onClick={() => show(null)}>Back to the jobs</button>}
            </>
          )}
          {view === "slow" && (
            <DialogDescription className={styles.intro}>
              We haven’t had word of it yet. If you paid, premium opens by itself once it settles: reload the page in a few minutes. You don’t need to pay again.
            </DialogDescription>
          )}
          {view === "failed" && (
            <>
              <DialogDescription className={styles.intro}>You don’t have premium yet. Try again, or use another card.</DialogDescription>
              <button type="button" className={`button ${styles.primary}`} onClick={() => show("main")}>See the plans</button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
