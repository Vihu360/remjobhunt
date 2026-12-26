"use client";

// Rendered on the server too: a client component only so that a page's data names it instead of listing every shape.
import { Bone } from "@/components/skeleton";
import skeleton from "@/components/skeleton.module.css";
import styles from "./page.module.css";

/** The company page's layout, with placeholder shapes where its details and roles will go. */
export function CompanySkeleton() {
  return (
    <div role="status">
      <span className="visually-hidden">Loading the company</span>
      <div className={`${styles.layout} ${skeleton.root}`} aria-hidden="true">
        <section className={styles.summary} data-category="other">
          <div className={styles.identity}>
            <Bone width={76} style={{ flex: "none", height: 76, borderRadius: 20 }} />
            <div style={{ display: "grid", gap: 12, flex: 1 }}>
              <Bone width="45%" style={{ height: 40, borderRadius: 9 }} />
              <Bone width={130} />
            </div>
          </div>
          <div style={{ display: "grid", gap: 11, marginTop: 28 }}>
            {[100, 96, 98, 72].map((w, i) => <Bone key={i} width={`${w}%`} />)}
          </div>
          <div className={styles.chips}>
            {[140, 120, 160].map((w) => <span key={w} className={skeleton.chip} style={{ width: w }} />)}
          </div>
        </section>
        <aside className={styles.aside}>
          <section className={styles.hiring}>
            <Bone className={skeleton.onDark} width={90} style={{ height: 64, borderRadius: 10 }} />
            <Bone className={skeleton.onDark} width="60%" style={{ height: 18 }} />
            <Bone className={skeleton.onDark} width="100%" style={{ height: 54, borderRadius: 7, marginTop: 8 }} />
            <Bone className={skeleton.onDark} width="100%" style={{ height: 48, borderRadius: 7 }} />
          </section>
          <section className={styles.card}>
            <Bone width={130} style={{ height: 20 }} />
            <div style={{ display: "grid", gap: 16, marginTop: 18 }}>
              {[100, 70, 52, 34].map((w, i) => (
                <div key={i} style={{ display: "grid", gap: 7 }}><Bone width="55%" /><Bone width={`${w}%`} style={{ height: 8 }} /></div>
              ))}
            </div>
          </section>
        </aside>
        <section className={styles.roles}>
          <Bone width={300} style={{ height: 36, borderRadius: 8, margin: "16px 0 22px" }} />
          <ul style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i} style={{ display: "grid", gap: 10, padding: "16px", border: "1px solid var(--line)", borderRadius: 9, background: "#fff" }}>
                <Bone width="80%" className={skeleton.title} /><Bone width="45%" /><Bone width="35%" />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
