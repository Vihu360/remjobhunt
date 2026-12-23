"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "last-jobs-list";

/** Remembers the job list the person was looking at (filters, search, sort and page), for this tab. */
export function rememberJobsList(href: string) {
  try {
    sessionStorage.setItem(KEY, href);
  } catch {
    // Storage is blocked: the back link goes to the full list instead.
  }
}

/** "Back to jobs", to the list as the person left it, or every job when they came from elsewhere. */
export function BackToJobs({ className }: { className?: string }) {
  const [href, setHref] = useState("/jobs");
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY);
      // Read after hydration, so the server and first render agree.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved?.startsWith("/jobs")) setHref(saved);
    } catch {
      // Keeps the full list.
    }
  }, []);
  return (
    <Link href={href} className={className}>
      <ArrowLeft size={18} aria-hidden /> {href === "/jobs" ? "All startup and remote jobs" : "Back to your search"}
    </Link>
  );
}
