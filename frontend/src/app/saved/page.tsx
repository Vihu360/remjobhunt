import { SavedJobs } from "@/components/saved-jobs";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { SITE_NAME } from "@/lib/site";
import saved from "@/components/saved-jobs.module.css";
import styles from "../page.module.css";

export const metadata = { title: `Saved jobs · ${SITE_NAME}` };

export default function SavedPage() {
  return (
    <>
      <SiteHeader />
      <main className={styles.jobBoard}>
        <h1 className={styles.boardTitle}>Saved jobs</h1>
        <div className={saved.page}><SavedJobs /></div>
      </main>
      <SiteFooter />
    </>
  );
}
