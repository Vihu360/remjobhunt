"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GIVE_UP_MS, onProgress, startProgress } from "@/lib/progress";
import styles from "./progress.module.css";

/** The page a click leads to in this tab, or null when it opens elsewhere or isn't a page. */
function pageClicked(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
  if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  return link.href;
}

/** A thin bar across the top from the moment a link or search is used until its page starts to show. Needs a Suspense boundary. */
export function Progress() {
  const address = `${usePathname()}?${useSearchParams()}`;
  // The address it started from: once that changes, the new page is showing.
  const [from, setFrom] = useState<string | null>(null);
  // Forgotten then, or coming back to that address later would look like loading.
  if (from !== null && from !== address) setFrom(null);

  useEffect(() => onProgress((loading) => setFrom(loading ? address : null)), [address]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const href = pageClicked(event);
      if (href) startProgress(href);
    };
    // A form the browser sends itself, like the company search in the menu.
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement;
      if (event.defaultPrevented || form.method !== "get") return;
      const query = new URLSearchParams([...new FormData(form)].map(([name, value]) => [name, String(value)]));
      startProgress(`${form.action.split("?")[0]}?${query}`);
    };
    // Back to a page the browser kept, with the bar still on it.
    const stop = () => setFrom(null);
    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", stop);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", stop);
    };
  }, []);

  useEffect(() => {
    if (from === null) return;
    const timer = setTimeout(() => setFrom(null), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [from]);

  return from === address ? <div className={styles.bar} role="progressbar" aria-label="Loading the page" /> : null;
}
