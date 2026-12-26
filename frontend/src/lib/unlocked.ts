"use client";

import { useCallback, useEffect, useState } from "react";
import { usePremium } from "@/components/premium";
import { useHadPremium } from "./stored";

/**
 * What premium adds to a page, asked for by the browser of someone who has it, with their own session. The API
 * decides what they get (backend/src/premium.ts); the page itself is the same for everyone. Nobody else asks:
 * `locked` is whether the page has anything held back.
 */
export function useUnlocked<T>(path: string, locked: boolean) {
  const { me, loaded } = usePremium();
  const hadPremium = useHadPremium();
  const premium = Boolean(me?.premium);
  const [answer, setAnswer] = useState<{ path: string; data: T | null } | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!premium || !locked) return;
    const controller = new AbortController();
    fetch(path, { cache: "no-store", signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error(`${path} answered ${response.status}`); return response.json(); })
      .then((data: T) => setAnswer({ path, data }))
      .catch(() => { if (!controller.signal.aborted) setAnswer({ path, data: null }); });
    return () => controller.abort();
  }, [path, premium, locked, tries]);

  const retry = useCallback(() => { setAnswer(null); setTries((n) => n + 1); }, []);
  // Forgotten once they sign out or move to another page.
  const mine = premium && locked && answer?.path === path ? answer : null;
  return {
    data: mine?.data ?? null,
    /** On its way: also in the moment before we know who this is, for someone who had premium last time. */
    waiting: locked && (premium ? !mine : !loaded && hadPremium),
    failed: mine !== null && mine.data === null,
    retry,
  };
}
