"use client";

import { LoaderCircle, Lock, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adImage, domain, type Ad, type AdSpace } from "@/lib/ads";
import { AdForm, EditAd } from "./ad-form";
import { request, usePremium } from "./premium";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { track } from "@/lib/analytics";
import { tracked } from "@/lib/tracking";
import styles from "./ad-slots.module.css";

type View = "form" | "edit" | "confirming" | "live" | "slow";
const TITLES: Record<View, string> = {
  form: "Advertise your brand here", edit: "Edit your ad", confirming: "Confirming your payment", live: "Your ad is live", slow: "Your payment is still settling",
};

/** `onEdit` is for its owner: clicking it edits it instead of opening the website. */
function AdCard({ ad, onEdit }: { ad: Ad; onEdit?: () => void }) {
  const content = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- already small, and served by the API */}
      <img src={adImage(ad)} alt="" width={40} height={40} />
      <span className={styles.text}>
        <span className={styles.head}><strong>{ad.name}</strong><span className={styles.tag}>{onEdit ? <><Pencil size={11} aria-hidden /> Edit</> : "Ad"}</span></span>
        <span className={styles.about}>{ad.description}</span>
      </span>
    </>
  );
  if (onEdit) return <button type="button" className={styles.ad} aria-haspopup="dialog" onClick={onEdit}>{content}</button>;
  if (!ad.link) return <div className={styles.ad} title={ad.description}>{content}</div>;
  return (
    <a className={styles.ad} href={ad.link} target="_blank" rel="sponsored nofollow noopener noreferrer" title={`${ad.description} (${domain(ad.link)})`}
      {...tracked("ad_clicked", { ad_id: String(ad.id), ad_name: ad.name })}>
      {content}
    </a>
  );
}

/** Brand ads under the job search. Slots nobody has taken show a placeholder that opens the form to take one. */
export function AdSlots({ space }: { space: AdSpace }) {
  const router = useRouter();
  const { me, loaded } = usePremium();
  const { price } = space;
  const [view, setView] = useState<View | null>(null);
  /** When the advertiser's own ad ends, on coming back from paying. */
  const [until, setUntil] = useState("");
  const [editing, setEditing] = useState<Ad | null>(null);

  // Back from paying: ask until Dodo says it's settled, for about 20 seconds.
  useEffect(() => {
    const mine = new URLSearchParams(location.search).get("ad");
    if (!mine) return;
    let stopped = false;
    void (async () => {
      for (let i = 0; i < 8 && !stopped; i++) {
        const ad = await request<{ live: boolean; until: string | null }>(`/api/ads/${encodeURIComponent(mine)}/refresh`, {}).catch(() => null);
        if (stopped) return;
        if (ad?.live && ad.until) {
          setUntil(new Date(ad.until).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" }));
          track("ad_purchased", { price });
          setView("live");
          router.refresh();
          return;
        }
        setView("confirming");
        await new Promise((resolve) => setTimeout(resolve, 2500));
      }
      if (!stopped) setView("slow");
    })();
    return () => { stopped = true; };
  }, [router, price]);

  async function buy(body: Record<string, string>) {
    const { url } = await request<{ url: string }>("/api/ads", body);
    track("ad_checkout_started", { price });
    location.assign(url);
    // Stay busy while the browser leaves for the checkout page.
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }

  const mine = new Set(me?.account?.ads.map((ad) => ad.id));
  const empty = Math.max(0, space.slots - space.ads.length);
  return (
    <section className={styles.space} aria-label="Ads">
      <ul className={styles.slots}>
        {space.ads.map((ad) => <li key={ad.id}><AdCard ad={ad} onEdit={mine.has(ad.id) ? () => { setEditing(ad); setView("edit"); } : undefined} /></li>)}
        {Array.from({ length: empty }, (_, i) => (
          <li key={i}>
            <button type="button" className={`${styles.ad} ${styles.open}`} aria-haspopup="dialog" onClick={() => setView("form")} {...tracked("ad_form_opened", { price: space.price })}>
              <span className={styles.plus}><Plus size={20} aria-hidden /></span>
              <span className={styles.text}>
                <span className={styles.head}><strong>Your brand here</strong></span>
                <span className={styles.about}>Get noticed here for ${space.price}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={view !== null} onOpenChange={(open) => { if (!open) setView(null); }}>
        <DialogContent className={styles.modal}>
          <DialogTitle className={styles.title}>{view && TITLES[view]}</DialogTitle>
          {view === "form" && (
            <>
              <DialogDescription className={styles.intro}>
                Your ad shows on the jobs page and every job’s page for <strong>{space.days} days</strong>, and goes live as soon as you’ve paid. <strong>${space.price}, paid once.</strong>
              </DialogDescription>
              <AdForm action={`Pay $${space.price} and go live`} busyAction="Opening checkout" disabled={!space.ready} send={buy} note={
                <p className={styles.note}>
                  {loaded && !me?.account && <>Sign in first if you want to edit this ad later.<br /></>}
                  {space.ready
                    ? <><Lock size={14} aria-hidden /> Secure checkout by Dodo Payments. One payment, plus tax where it applies. Nothing renews.</>
                    : "Payments aren’t open yet, so ads can’t go live today. Check back soon."}
                </p>
              } />
            </>
          )}
          {view === "edit" && editing && (
            <>
              <DialogDescription className={styles.intro}>
                Changes show as soon as you save.{editing.link && <> Your ad opens <a href={editing.link} target="_blank" rel="noopener noreferrer">{domain(editing.link)}</a>.</>}
              </DialogDescription>
              <EditAd ad={editing} onSaved={() => setView(null)} />
            </>
          )}
          {view === "confirming" && <DialogDescription className={`${styles.intro} ${styles.waiting}`}><LoaderCircle size={20} aria-hidden /> This takes a few seconds.</DialogDescription>}
          {view === "slow" && <DialogDescription className={styles.intro}>It can take a few minutes. Your ad goes live by itself once the payment settles. If you didn’t finish paying, nothing was charged.</DialogDescription>}
          {view === "live" && <DialogDescription className={styles.intro}>It’s showing on the jobs page and every job’s page until <strong>{until}</strong>, then comes down by itself. You won’t be charged again.</DialogDescription>}
        </DialogContent>
      </Dialog>
    </section>
  );
}
