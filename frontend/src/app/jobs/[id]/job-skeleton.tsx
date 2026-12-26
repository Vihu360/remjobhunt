"use client";

// Rendered on the server too: a client component only so that a page's data names it instead of listing every shape.
import { Bone } from "@/components/skeleton";
import skeleton from "@/components/skeleton.module.css";
import styles from "./page.module.css";

/** The job page's own layout, with placeholder shapes where the job's details will go. */
export function JobSkeleton() {
  return (
    <div role="status">
      <span className="visually-hidden">Loading the job</span>
      <div className={`${styles.layout} ${skeleton.root}`} aria-hidden="true">
        <section className={styles.summary}>
          <div className={styles.company}>
            <Bone width={56} style={{ flex: "none", height: 56, borderRadius: 16 }} />
            <div style={{ display: "grid", gap: 10 }}>
              <Bone width={160} style={{ height: 16 }} />
              <Bone width={120} />
            </div>
          </div>
          <div style={{ display: "grid", gap: 14, padding: "26px clamp(24px, 3vw, 40px) 0" }}>
            <Bone width="78%" style={{ height: 40, borderRadius: 9 }} />
            <Bone width="46%" style={{ height: 40, borderRadius: 9 }} />
          </div>
          <div style={{ padding: "18px clamp(24px, 3vw, 40px) 0" }}><Bone width={200} style={{ height: 20 }} /></div>
          <div className={styles.chips}>
            {[170, 210, 120, 140].map((w) => <span key={w} className={skeleton.chip} style={{ width: w }} />)}
          </div>
        </section>

        <aside className={styles.aside}>
          <section className={styles.apply}>
            <Bone className={skeleton.onDark} width="70%" style={{ height: 26 }} />
            <div style={{ display: "grid", gap: 9, margin: "16px 0 24px" }}>
              <Bone className={skeleton.onDark} width="100%" />
              <Bone className={skeleton.onDark} width="80%" />
            </div>
            <Bone className={skeleton.onDark} width="100%" style={{ height: 56, borderRadius: 7 }} />
            <Bone className={skeleton.onDark} width="100%" style={{ height: 48, borderRadius: 7, marginTop: 18 }} />
          </section>
          <section className={styles.card}>
            <Bone width={130} style={{ height: 20 }} />
            <div style={{ display: "grid", gap: 20, marginTop: 20 }}>
              {[60, 45, 70, 50, 55].map((w, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "130px 1fr", gap: 12 }}>
                  <Bone width="75%" /><Bone width={`${w}%`} />
                </div>
              ))}
            </div>
          </section>
        </aside>

        <div className={styles.ads}><Bone width="100%" style={{ height: 66, borderRadius: 9 }} /></div>

        <section className={styles.about}>
          <Bone width={240} style={{ height: 32, borderRadius: 8, marginBottom: 26 }} />
          {[[100, 96, 98, 60], [100, 92, 97, 88, 40], [94, 100, 72]].map((lines, i) => (
            <div key={i} className={skeleton.paragraph}>
              {lines.map((w, j) => <Bone key={j} width={`${w}%`} />)}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
