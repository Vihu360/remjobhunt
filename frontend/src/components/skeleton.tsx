"use client";

// Rendered on the server too: a client component only so that a page's data names it instead of listing every shape.
import type { CSSProperties } from "react";
import { SlidersHorizontal } from "lucide-react";
import board from "./job-board.module.css";
import companies from "./companies.module.css";
import styles from "./skeleton.module.css";

/** Types of work the placeholder cards cycle through, so their logo squares carry the site's colours. */
const TINTS = ["engineering", "design", "product", "data", "marketing", "support"];

export function Bone({ width, className = "", style }: { width?: string | number; className?: string; style?: CSSProperties }) {
  return <span className={`${styles.bone} ${className}`} style={{ width, ...style }} />;
}

/** Screen readers hear one short message; the shapes themselves are hidden from them. */
function Status({ label }: { label: string }) {
  return <span className="visually-hidden">{label}</span>;
}

/** The same widths for every visitor and on every render, but different from card to card. */
const titleWidths = ["86%", "72%", "92%", "64%", "80%", "70%"];
const companyWidths = [96, 120, 84, 110, 76, 130];

function CardSkeleton({ index }: { index: number }) {
  return (
    <li className={`${board.card} ${styles.card} ${styles.root}`} data-category={TINTS[index % TINTS.length]} style={{ animationDelay: `${0.15 + index * 0.05}s` }}>
      <div className={board.cardTop}>
        <div className={styles.row}>
          <span className={styles.mark} />
          <Bone width={companyWidths[index % companyWidths.length]} />
        </div>
        <Bone className={styles.pill} width={64} />
      </div>
      <div className={styles.lines}>
        <Bone className={styles.title} width={titleWidths[index % titleWidths.length]} />
        <Bone className={styles.title} width="45%" />
      </div>
      <Bone width={120} />
      <div className={board.cardFoot}>
        <Bone width={110} />
        <span className={styles.spacer} />
        <Bone width={52} />
        <Bone className={styles.pill} width={70} style={{ height: 32 }} />
      </div>
    </li>
  );
}

export function JobCardsSkeleton({ count = 6, preview = false }: { count?: number; preview?: boolean }) {
  return (
    <div role="status">
      <Status label="Loading jobs" />
      <ul className={board.grid} data-preview={preview} aria-hidden="true">
        {Array.from({ length: count }, (_, i) => <CardSkeleton key={i} index={i} />)}
      </ul>
    </div>
  );
}

/** The full board: source line, filters on the left, search and sort above the cards. */
export function JobBoardSkeleton() {
  return (
    <div role="status">
      <Status label="Loading jobs" />
      <div aria-hidden="true" className={styles.root}>
        <div className={board.source} style={{ display: "flex" }}>
          <Bone className={styles.pill} width={150} style={{ height: 31 }} />
          <Bone className={styles.pill} width={190} style={{ height: 31 }} />
          <Bone className={styles.pill} width={130} style={{ height: 31 }} />
        </div>
        <div className={board.board}>
          <div className={board.sidebar}>
            <div className={board.filterBar}>
              <p className={board.filterHeader}><SlidersHorizontal size={18} /> Filters</p>
              <p className={styles.mobileBar}><SlidersHorizontal size={18} /> Filters</p>
            </div>
            <div className={styles.filterRows}>
              {[70, 55, 80, 60, 75, 50, 65, 58].map((w, i) => (
                <div key={i} className={styles.row}><Bone width={16} style={{ height: 16, borderRadius: 4 }} /><Bone width={`${w}%`} /></div>
              ))}
            </div>
          </div>
          <div>
            <div className={styles.controls}>
              <Bone className={styles.search} />
              <Bone className={styles.sort} />
            </div>
            <ul className={board.grid}>
              {Array.from({ length: 8 }, (_, i) => <CardSkeleton key={i} index={i} />)}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function CompanyCards({ count }: { count: number }) {
  return (
    <>
      <Bone width={160} style={{ margin: "18px 0 20px" }} />
      <ul className={companies.grid}>
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className={`${companies.card} ${styles.card}`} data-category={TINTS[i % TINTS.length]}>
            <div className={companies.cardHead}>
              <span className={styles.mark} style={{ width: 52, height: 52, borderRadius: 13 }} />
              <div className={styles.lines} style={{ flex: 1 }}>
                <Bone className={styles.title} width={`${[60, 45, 70][i % 3]}%`} />
                <Bone width={90} />
              </div>
            </div>
            <div className={styles.lines}>
              <Bone width="100%" /><Bone width="92%" /><Bone width={`${[55, 70, 40][i % 3]}%`} />
            </div>
            <div className={styles.row}><Bone className={styles.pill} width={90} /><Bone className={styles.pill} width={70} /></div>
            <div className={companies.cardFoot}><Bone width={110} /><span className={styles.spacer} /><Bone width={18} /></div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Another page of the company directory. */
export function CompanyCardsSkeleton({ count }: { count: number }) {
  return (
    <div role="status">
      <Status label="Loading companies" />
      <div aria-hidden="true" className={styles.root}><CompanyCards count={count} /></div>
    </div>
  );
}

/** The company directory: search and sort, a row of chips, then company cards. */
export function CompanyDirectorySkeleton() {
  return (
    <div role="status">
      <Status label="Loading companies" />
      <div aria-hidden="true" className={styles.root}>
        <div className={companies.controls}>
          <Bone className={styles.search} style={{ flex: "1 1 320px", height: 52, borderRadius: 12 }} />
          <Bone className={styles.sort} style={{ height: 52, borderRadius: 12, width: 240 }} />
        </div>
        <div className={companies.chips}>
          {[130, 170, 120, 150, 110, 160, 140].map((w, i) => <Bone key={i} className={styles.pill} width={w} style={{ height: 38 }} />)}
        </div>
        <CompanyCards count={9} />
      </div>
    </div>
  );
}
