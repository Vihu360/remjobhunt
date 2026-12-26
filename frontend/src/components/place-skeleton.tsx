"use client";

// Rendered on the server too: a client component only so that a page's data names it instead of listing every shape.
import info from "./info-page.module.css";
import places from "./places.module.css";
import { Bone } from "./skeleton";
import styles from "./skeleton.module.css";

/** Lines of text; the last is shorter. */
const Lines = ({ count = 3 }: { count?: number }) => (
  <div className={styles.lines} style={{ gap: 14 }}>
    {Array.from({ length: count }, (_, i) => <Bone key={i} width={i === count - 1 ? "55%" : `${[100, 94, 97][i % 3]}%`} />)}
  </div>
);

const Lead = () => <div className={styles.lead}><Lines /></div>;

/** The box to find a place, then a list of them. */
function Finder({ groups }: { groups: number }) {
  return (
    <>
      <Bone width="100%" style={{ maxWidth: 520, height: 52, borderRadius: 12, marginTop: 28 }} />
      {Array.from({ length: groups }, (_, g) => (
        <section key={g}>
          <Bone width={220} style={{ height: 30, borderRadius: 8 }} />
          <ul className={places.links}>
            {Array.from({ length: 12 }, (_, i) => (
              <li key={i} className={styles.placeRow}><Bone width={`${[42, 58, 36, 50][i % 4]}%`} /><Bone width={44} /></li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/** Jobs by place: what the list covers, then countries and cities. */
export function PlacesSkeleton() {
  return (
    <div role="status">
      <span className="visually-hidden">Loading the places</span>
      <div className={styles.root} aria-hidden="true">
        <div style={{ maxWidth: "70ch", marginTop: 22 }}><Lines /></div>
        <Finder groups={2} />
      </div>
    </div>
  );
}

/** One continent, country or city, with its name still to come. */
export function PlaceSkeleton() {
  return (
    <div role="status">
      <span className="visually-hidden">Loading the jobs there</span>
      <div className={styles.root} aria-hidden="true">
        <Bone width={230} style={{ marginBottom: 22 }} />
        <Bone width="min(100%, 420px)" style={{ height: 50, borderRadius: 10 }} />
        <Lead />
        <Bone width={230} style={{ height: 50, borderRadius: 30, marginTop: 24 }} />
        <Finder groups={1} />
      </div>
    </div>
  );
}

/** Remote salaries and the remote work report: a summary, then a table. */
export function ReportSkeleton() {
  return (
    <div role="status">
      <span className="visually-hidden">Loading the numbers</span>
      <div className={styles.root} aria-hidden="true">
        <Lead />
        <section>
          <Bone width="min(100%, 380px)" style={{ height: 30, borderRadius: 8 }} />
          <div className={info.scroll}>
            {Array.from({ length: 10 }, (_, i) => (
              <div key={i} className={styles.placeRow}><Bone width={`${[24, 32, 20, 28][i % 4]}%`} /><Bone width="12%" /><Bone width="18%" /><Bone width="10%" /></div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
