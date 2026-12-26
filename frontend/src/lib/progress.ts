/** The bar at the top of the page (components/progress.tsx) listens here. */
const listeners = new Set<(loading: boolean) => void>();

export function onProgress(listener: (loading: boolean) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Shows the bar until the page at `href` does. Going back to the page already open takes it away; other sites don't count. */
export function startProgress(href: string) {
  const to = new URL(href, location.href);
  if (to.origin !== location.origin) return;
  const loading = to.pathname !== location.pathname || to.search !== location.search;
  for (const listener of listeners) listener(loading);
}
