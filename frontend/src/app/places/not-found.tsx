import Link from "next/link";
import { Mascot } from "@/components/mascot";
import info from "@/components/info-page.module.css";

export default function PlaceNotFound() {
  return (
    <div>
      <Mascot mood="search" />
      <h1>No jobs there right now</h1>
      <p className={info.note}>We don’t have enough open jobs in this place for a page. Look for a bigger city nearby, or its country.</p>
      <nav className={info.links} aria-label="More"><Link href="/places">All places</Link><Link href="/jobs">All open jobs</Link></nav>
    </div>
  );
}
