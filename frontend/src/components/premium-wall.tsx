"use client";

import { LoaderCircle, Lock } from "lucide-react";
import Link from "next/link";
import { PremiumButton } from "./premium";
import styles from "./premium-wall.module.css";

/** In place of something premium: what it is and how to open it, or that it's on its way for someone who has it. */
export function PremiumWall({ title, text, source, waiting, failed, retry }: {
  title: string; text: string; /** Which wall it was, for analytics. */ source: string; waiting: boolean; failed: boolean; retry: () => void;
}) {
  if (waiting) return <p className={styles.waiting} role="status"><LoaderCircle size={18} aria-hidden /> Opening your premium…</p>;
  if (failed) {
    return (
      <div className={styles.wall}>
        <p>This didn’t load. If you’ve opened a lot of pages, wait a while first.</p>
        <button type="button" className="button" onClick={retry}>Try again</button>
      </div>
    );
  }
  return (
    <div className={styles.wall}>
      <h3>{title}</h3>
      <p>{text}</p>
      <p className={styles.actions}>
        <PremiumButton className="button" source={source}><Lock size={18} aria-hidden /> Get premium</PremiumButton>
        <Link href="/jobs">Browse jobs for free</Link>
      </p>
    </div>
  );
}
