import { useId } from "react";
import { cn } from "@/lib/utils";
import styles from "./mascot.module.css";

/** wave: hello. search: looking for jobs through binoculars. sleep: off the clock. cheer: something went well. */
export type Mood = "wave" | "search" | "sleep" | "cheer";

const BODY = "M40 176Q26 176 29 162L60 64Q68 44 82 58L95 73Q102 81 107 71L122 40Q133 20 143 41L173 162Q176 176 162 176Z";
const CONFETTI = [[28, 40, "#ff6c47"], [60, 18, "#eeb41c"], [98, 30, "#85ae79"], [168, 20, "#ff6c47"], [184, 58, "#eeb41c"], [14, 84, "#85ae79"]] as const;

/**
 * Remi, the site's mascot: the two peaks of the logo, with a face and a scarf. Decorative, so it's hidden from
 * screen readers; the words beside it say what's going on. It holds still for people who ask for less motion.
 */
export function Mascot({ mood = "wave", className }: { mood?: Mood; className?: string }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 200 200" className={cn(styles.mascot, className)} data-mood={mood} aria-hidden="true">
      <defs><clipPath id={clip}><path d={BODY} /></clipPath></defs>
      <ellipse className={styles.shadow} cx="101" cy="187" rx="66" ry="6" fill="#0c1f19" opacity=".2" />
      {mood === "cheer" && CONFETTI.map(([x, y, fill], i) => (
        <rect key={i} className={styles.confetti} style={{ animationDelay: `${i * -0.37}s` }} x={x} y={y} width="7" height="10" rx="2" fill={fill} />
      ))}
      <g className={styles.whole}>
        <g fill="#355c42"><rect x="66" y="168" width="26" height="18" rx="9" /><rect x="110" y="168" width="26" height="18" rx="9" /></g>
        <g className={styles.body}>
          {/* Arms that hang or wave are behind the body; the ones holding binoculars are in front, below. */}
          {mood !== "search" && (
            <g stroke="#6c9a62" strokeWidth="15" strokeLinecap="round" fill="none">
              <path className={styles.leftArm} d={mood === "cheer" ? "M44 136Q24 122 18 100" : "M42 138Q26 146 26 160"} />
              <path className={styles.rightArm} d={mood === "sleep" ? "M162 138Q178 146 178 160" : "M160 136Q182 124 186 100"} />
            </g>
          )}
          <path d={BODY} fill="#85ae79" />
          <g clipPath={`url(#${clip})`}>
            <path d="M133 20 180 180H128Q152 110 133 20Z" fill="#6c9a62" opacity=".55" />
            <path d="M40 30H100L91 82 82 73 73 87 63 76 48 90Z" fill="#fff" />
            <path d="M102 10H168L160 84 149 72 139 88 127 75 113 86 106 60Z" fill="#fff" />
            <path d="M20 141Q100 162 182 141V157Q100 178 20 157Z" fill="#ff6c47" />
          </g>
          <path className={styles.scarfTail} d="M134 152 150 150 157 178 149 175 143 181Z" fill="#e2512d" />
          <rect x="131" y="146" width="22" height="17" rx="7" fill="#ff835f" />
          <g className={styles.face}>
            <g fill="#ff6c47" opacity=".5"><ellipse cx="68" cy="127" rx="8" ry="5" /><ellipse cx="136" cy="127" rx="8" ry="5" /></g>
            {mood === "sleep" ? (
              <g stroke="#182e23" strokeWidth="4" strokeLinecap="round" fill="none">
                <path d="M75 115q8 7 16 0" /><path d="M113 115q8 7 16 0" /><path d="M98 130q4 3 8 0" />
              </g>
            ) : (
              <>
                <g className={styles.eyes}>
                  <circle cx="83" cy="113" r="8" fill="#182e23" /><circle cx="121" cy="113" r="8" fill="#182e23" />
                  <circle cx="86" cy="110" r="2.8" fill="#fff" /><circle cx="124" cy="110" r="2.8" fill="#fff" />
                </g>
                {mood === "cheer" && <path d="M91 124h22q-1 14-11 14t-11-14Z" fill="#182e23" />}
                {mood === "wave" && <path d="M94 126q8 8 16 0" stroke="#182e23" strokeWidth="4" strokeLinecap="round" fill="none" />}
              </>
            )}
            {mood === "search" && (
              <>
                <rect x="92" y="100" width="20" height="16" rx="3" fill="#30503c" /><rect x="97" y="94" width="10" height="9" rx="3" fill="#ff6c47" />
                <path d="M66 94h26l4 18H58Z M112 94h26l8 18h-38Z" fill="#30503c" />
                {[78, 126].map((x) => (
                  <g key={x}>
                    <circle cx={x} cy="113" r="21" fill="#182e23" />
                    <circle cx={x} cy="113" r="14.5" fill="#d2eca9" />
                    <path className={styles.glint} d={`M${x - 8} 115 ${x + 1} 104`} stroke="#fff" strokeWidth="4" strokeLinecap="round" />
                  </g>
                ))}
                <g stroke="#5b8853" strokeWidth="14" strokeLinecap="round" fill="none"><path d="M38 142Q38 130 54 122" /><path d="M166 142Q166 130 150 122" /></g>
              </>
            )}
          </g>
        </g>
      </g>
      {mood === "sleep" && (
        <g fill="none" stroke="#85ae79" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <path className={styles.z} d="M160 34h13l-13 15h13" /><path className={styles.z} style={{ animationDelay: "-1.5s" }} d="M178 12h10l-10 12h10" />
        </g>
      )}
    </svg>
  );
}
