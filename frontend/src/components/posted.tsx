"use client";

import { ago } from "@/lib/jobs";
import { useNow } from "@/lib/time";

/** "3 hours ago", once the browser knows the time: the page itself is kept and shared, so it can't say. */
export function Posted({ at }: { at: string }) {
  const now = useNow();
  return <time dateTime={at}>{now ? ago(at, now) : " "}</time>;
}
