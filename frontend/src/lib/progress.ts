import { useEffect, useRef, useState } from "react";

/** Longer than any page takes: what still shows as loading by then belongs to a page that never came. */
export const GIVE_UP_MS = 30_000;

/** The bar at the top of the page (components/progress.tsx) and the lists listen here. */
const listeners = new Set<(loading: boolean, to: URL) => void>();

export function onProgress(listener: (loading: boolean, to: URL) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Shows the bar until the page at `href` does. Going back to the page already open takes it away; other sites don't count. */
export function startProgress(href: string) {
  const to = new URL(href, location.href);
  if (to.origin !== location.origin) return;
  const loading = to.pathname !== location.pathname || to.search !== location.search;
  for (const listener of listeners) listener(loading, to);
}

/**
 * Whether the list on this page is about to be replaced: another page of it, a filter or a search was picked.
 * `address` is what the list shows now. For another page, `ref`'s element is scrolled to, where the new list starts.
 */
export function useListLoading<T extends HTMLElement>(address: string) {
  const ref = useRef<T>(null);
  // The address it started from: once that changes, the new list is showing.
  const [from, setFrom] = useState<string | null>(null);
  // Forgotten then, or coming back to that address later would look like loading.
  if (from !== null && from !== address) setFrom(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onProgress((loading, to) => {
      clearTimeout(timer);
      if (to.pathname !== location.pathname) return;
      const turned = (to.searchParams.get("page") ?? "1") !== (new URLSearchParams(location.search).get("page") ?? "1");
      // After the click is dealt with: the link clicked may be in the list that goes.
      timer = setTimeout(() => {
        setFrom(loading ? address : null);
        if (loading && turned) ref.current?.scrollIntoView({ behavior: "instant", block: "start" });
      });
    });
    return () => { stop(); clearTimeout(timer); };
  }, [address]);

  useEffect(() => {
    if (from === null) return;
    const timer = setTimeout(() => setFrom(null), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [from]);

  return [ref, from === address] as const;
}
