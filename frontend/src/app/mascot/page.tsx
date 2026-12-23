import { Mascot, type Mood } from "@/components/mascot";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { SITE_NAME } from "@/lib/site";
import styles from "./page.module.css";

/** Every pose of the mascot, for reference. Not linked from the site or listed by search engines. */
export const metadata = { title: `Meet Remi · ${SITE_NAME}`, robots: { index: false } };

const POSES: { mood: Mood; name: string; use: string }[] = [
  { mood: "wave", name: "Hello", use: "Welcomes and first visits" },
  { mood: "search", name: "On the hunt", use: "Searching, and lists with no matches" },
  { mood: "sleep", name: "Logged off", use: "Closed jobs and missing pages" },
  { mood: "cheer", name: "You got it", use: "Good news and finished steps" },
];

export default function MascotPage() {
  return (
    <>
      <SiteHeader />
      <main className={styles.main}>
        <h1>Meet Remi</h1>
        <p>The two peaks from our logo, with a scarf and a pair of binoculars.</p>
        {(["light", "dark"] as const).map((tone) => (
          <ul key={tone} className={styles.poses} data-tone={tone}>
            {POSES.map(({ mood, name, use }) => <li key={mood}><Mascot mood={mood} /><h2>{name}</h2><p>{use}</p></li>)}
          </ul>
        ))}
      </main>
      <SiteFooter />
    </>
  );
}
