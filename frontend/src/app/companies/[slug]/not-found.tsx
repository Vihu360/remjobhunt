import Link from "next/link";
import { Mascot } from "@/components/mascot";
import styles from "./page.module.css";

export default function CompanyNotFound() {
  return (
    <div className={styles.gone}>
      <Mascot mood="sleep" />
      <h1>We don’t know this company</h1>
      <p>It may have changed its name, or it hasn’t posted a job we could read. These companies are hiring now.</p>
      <Link className="button" href="/companies">See all companies</Link>
    </div>
  );
}
