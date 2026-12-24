"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import styles from "./places.module.css";

export interface PlaceLink {
  href: string;
  name: string;
  /** Beside the name: a city's country. */
  detail?: string;
  count: number;
}
export interface PlaceGroup {
  id: string;
  title: string;
  /** What the numbers count. */
  note: string;
  links: PlaceLink[];
}

/** Links shown in a group before "Show all". */
const FIRST = 24;
const plain = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Lists of places with a box that narrows them all. Every link is in the page from the start, for search engines too. */
export function PlaceFinder({ groups, placeholder }: { groups: PlaceGroup[]; placeholder: string }) {
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<string[]>([]);
  const words = plain(find.trim());
  const shown = groups.map((group) => {
    const matches = group.links.map((link) => !words || plain(`${link.name} ${link.detail ?? ""}`).split(/[\s,-]+/).some((_, i, all) => all.slice(i).join(" ").startsWith(words)));
    return { ...group, matches, found: matches.filter(Boolean).length };
  });
  const none = words && shown.every((g) => g.found === 0);
  return (
    <>
      <div className={styles.find}>
        <Search size={19} aria-hidden />
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoComplete="off" />
      </div>
      {none && <p role="status" className={styles.none}>No place by that name has open jobs right now.</p>}
      {shown.map((group) => {
        const all = Boolean(words) || open.includes(group.id);
        return (
          <section key={group.id} id={group.id} className={styles.group} hidden={Boolean(words) && group.found === 0} aria-labelledby={`${group.id}-title`}>
            <h2 id={`${group.id}-title`}>{group.title} <span>{group.found.toLocaleString("en")}</span></h2>
            <p>{group.note}</p>
            <ul className={styles.links}>
              {group.links.map((link, i) => (
                <li key={link.href} hidden={!group.matches[i] || (!all && i >= FIRST)}>
                  <Link href={link.href} prefetch={false}>
                    <span>{link.name}{link.detail && <small>{link.detail}</small>}</span>
                    <b>{link.count.toLocaleString("en")}</b>
                  </Link>
                </li>
              ))}
            </ul>
            {!words && group.links.length > FIRST && (
              <button type="button" className={styles.more} aria-expanded={all}
                onClick={() => setOpen(all ? open.filter((id) => id !== group.id) : [...open, group.id])}>
                {all ? "Show fewer" : `Show all ${group.links.length.toLocaleString("en")}`}
              </button>
            )}
          </section>
        );
      })}
    </>
  );
}
