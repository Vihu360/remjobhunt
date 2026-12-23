"use client";

import { ArrowRight, ImagePlus } from "lucide-react";
import { useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { adImage, smallImage, type Ad } from "@/lib/ads";
import { request, usePremium } from "./premium";
import styles from "./ad-slots.module.css";

/** What a brand fills in: a new ad, or with `ad`, changes to that one. `send` gets what to post, and throws a sentence to show. */
export function AdForm({ ad, action, busyAction, disabled, note, send }: {
  ad?: Ad; action: string; busyAction: string; disabled?: boolean; note?: ReactNode; send: (body: Record<string, string>) => Promise<void>;
}) {
  /** A newly picked image, as a data: address. */
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const shown = image || (ad && adImage(ad));

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    smallImage(file).then(setImage, () => { setImage(""); setError("We couldn’t read that image. Try a PNG, JPG or WebP."); });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!shown) return setError("Add your logo or a photo of your brand.");
    const body: Record<string, string> = image ? { image } : {};
    for (const name of ["name", "description", "link", ...(ad ? [] : ["email"])]) body[name] = String(form.get(name) ?? "");
    setBusy(true);
    setError("");
    try {
      await send(body);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That didn’t go through. Try again in a moment.");
    }
    setBusy(false);
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.upload}>
        <span className={styles.preview}>
          {/* eslint-disable-next-line @next/next/no-img-element -- already small, or a preview made in the browser */}
          {shown ? <img src={shown} alt="Your image" /> : <ImagePlus size={24} aria-hidden />}
        </span>
        <span><b>{shown ? "Change the image" : "Add your logo or photo"}</b><small>PNG, JPG or WebP. Square works best.</small></span>
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} />
      </label>
      <label>Brand name<input name="name" required minLength={2} maxLength={40} autoComplete="organization" placeholder="Acme" defaultValue={ad?.name} /></label>
      <label><span>Website (redirect) <small className={styles.optional}>Optional</small></span><input name="link" maxLength={300} inputMode="url" autoCapitalize="none" placeholder="yourbrand.com" defaultValue={ad?.link ?? ""} /></label>
      <label className={styles.full}>Description<input name="description" required minLength={2} maxLength={60} placeholder="What you do, in up to 60 characters" defaultValue={ad?.description} /></label>
      {!ad && <label className={styles.full}>Email, for receipts<input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="name@example.com" /></label>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className={`button ${styles.pay}`} disabled={busy || disabled}>{busy ? busyAction : action} {!ad && <ArrowRight size={18} aria-hidden />}</button>
      {note}
    </form>
  );
}

/** For an ad's owner: changes show on the site as soon as they're saved. */
export function EditAd({ ad, onSaved }: { ad: Ad; onSaved: () => void }) {
  const { reload } = usePremium();
  return (
    <AdForm ad={ad} action="Save changes" busyAction="Saving" send={async (body) => {
      await request(`/api/ads/${ad.id}/edit`, body);
      await reload();
      onSaved();
    }} />
  );
}
