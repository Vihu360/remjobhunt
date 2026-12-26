import Link from "next/link";
import { Mascot } from "@/components/mascot";
import { SITE_NAME } from "@/lib/site";
import styles from "./page.module.css";

export const metadata = { title: `Job not found · ${SITE_NAME}`, robots: { index: false } };

export default function JobNotFound() {
  return (
    <div className={styles.gone}>
      <Mascot mood="sleep" />
      <h1>This job is no longer listed</h1>
      <p>The company has filled it or taken it down. There are plenty more.</p>
      <Link className="button" href="/jobs">See open jobs</Link>
    </div>
  );
}
