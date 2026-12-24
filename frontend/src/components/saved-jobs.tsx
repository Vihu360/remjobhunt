"use client";

import { Bookmark, Lock, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { NO_FILTERS, type JobResults, type ListedJob } from "@/lib/jobs";
import { JOBS_AT_ONCE } from "@/lib/stored";
import { JobList } from "./job-board";
import { PremiumButton, request, usePremium, useSavedJobs } from "./premium";
import { JobCardsSkeleton } from "./skeleton";
import { Mascot } from "./mascot";
import styles from "./saved-jobs.module.css";

type SavedJob = ListedJob & { open: boolean };

/** The saved jobs, last saved first. They show for everyone; without premium there's a way to get it, to save more. */
export function SavedJobs() {
  const { me, loaded } = usePremium();
  const saved = useSavedJobs();
  // Jobs looked up so far by id; null for an id the API doesn't know.
  const [jobs, setJobs] = useState<Record<string, SavedJob | null>>({});
  const [failed, setFailed] = useState(false);
  const missing = loaded ? saved.ids.filter((id) => !(id in jobs)).slice(0, JOBS_AT_ONCE).join(",") : "";

  // One batch at a time: each answer leaves fewer missing, until none are.
  useEffect(() => {
    if (!missing || failed) return;
    const ids = missing.split(",");
    let stale = false;
    request<{ jobs: SavedJob[] }>("/api/jobs/lookup", { ids }).then(({ jobs: found }) => {
      if (!stale) setJobs((known) => ({ ...known, ...Object.fromEntries(ids.map((id) => [id, found.find((job) => job.id === id) ?? null])) }));
    }, () => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [missing, failed]);

  if (loaded && !saved.ids.length && !(me?.premium && me.account)) {
    return (
      <div className={styles.empty}>
        <h2><Lock size={24} aria-hidden /> Saving jobs comes with premium</h2>
        <p>Bookmark any job and find it here, on every device you use.</p>
        {!me?.premium && <PremiumButton className="button" source="saved_page">See the premium plans</PremiumButton>}
        {!me?.account && <p className={styles.signIn}>Already have an account? <PremiumButton view="sign-in" source="saved_page">Sign in</PremiumButton></p>}
      </div>
    );
  }
  if (failed) {
    return (
      <div className={styles.empty}>
        <h2>Your saved jobs didn’t load</h2>
        <p>They’re still saved. Wait a moment, then try again.</p>
        <button type="button" className="button" onClick={() => setFailed(false)}>Try again</button>
      </div>
    );
  }
  if (!loaded || missing) return <JobCardsSkeleton count={6} preview />;

  const list = saved.ids.toReversed().map((id) => jobs[id]).filter((job) => job != null);
  if (!list.length) {
    return (
      <div className={styles.empty}>
        <Mascot className={styles.emptyMascot} />
        <h2>No saved jobs yet</h2>
        <p>Press <Bookmark size={17} aria-hidden /><span className="visually-hidden">the bookmark</span> on any job to keep it here.</p>
        <Link className="button" href="/jobs">Find jobs</Link>
      </div>
    );
  }
  const open = list.filter((job) => job.open);
  const gone = list.filter((job) => !job.open);
  const results: JobResults = { updatedAt: null, companies: 0, total: open.length, categories: [], matching: open.length, jobs: open, nextCursor: null };

  return (
    <>
      {!me?.premium && (
        <p className={styles.note}><Lock size={16} aria-hidden /> Saving more jobs comes with premium. <PremiumButton source="saved_page">See the plans</PremiumButton></p>
      )}
      {open.length > 0 && <JobList results={results} filters={NO_FILTERS} preview />}
      {gone.length > 0 && (
        <section className={styles.gone} aria-labelledby="gone-title">
          <h2 id="gone-title">No longer listed</h2>
          <ul>
            {gone.map((job) => (
              <li key={job.id}>
                <p><strong>{job.title}</strong> <span>{job.company}</span></p>
                <button type="button" aria-label={`Remove ${job.title} at ${job.company}`} onClick={() => saved.toggle(job.id)}><X size={18} aria-hidden /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
