"use client";

import { Bookmark } from "lucide-react";
import Link from "next/link";
import { useSavedJobs } from "./premium";

export function SaveButton({ id, className, linkClass }: { id: string; className?: string; linkClass?: string }) {
  const saved = useSavedJobs();
  const on = saved.isSaved(id);
  return (
    <>
      <button type="button" className={className} aria-pressed={on} onClick={() => saved.toggle(id)}>
        <Bookmark size={19} fill={on ? "currentColor" : "none"} aria-hidden /> {on ? "Saved" : "Save job"}
      </button>
      {on && <Link href="/saved" className={linkClass}>See your saved jobs</Link>}
    </>
  );
}
