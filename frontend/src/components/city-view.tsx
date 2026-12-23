import { useId, type ReactNode } from "react";

export type CityId = "mexico-city" | "lisbon" | "nairobi" | "bengaluru" | "tokyo";

interface Light {
  sky: [string, string];
  tint: string;
  amount: number;
  lit: boolean;
}

const NIGHT: Light = { sky: ["#131a45", "#39468c"], tint: "#161d4a", amount: 0.54, lit: true };
const DAWN: Light = { sky: ["#8fb9ea", "#ffd0a6"], tint: "#ff9f7d", amount: 0.22, lit: false };
const DAY: Light = { sky: ["#54b4ec", "#cdeefb"], tint: "#ffffff", amount: 0, lit: false };
const DUSK: Light = { sky: ["#5a62b8", "#ff9d78"], tint: "#7a3f86", amount: 0.34, lit: true };

function lightAt(hour: number): Light {
  if (hour < 5 || hour >= 20) return NIGHT;
  if (hour < 7.5) return DAWN;
  return hour < 17 ? DAY : DUSK;
}

function mix(from: string, to: string, amount: number) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(channel(from, i) * (1 - amount) + channel(to, i) * amount)).join(" ")})`;
}

/** `c` shifts a daytime colour to the current light; `lamp` is the colour of a lit window. */
type Scene = (c: (hex: string) => string, lamp: string) => ReactNode;

function panes(points: [number, number][], fill: string, w = 7, h = 9) {
  return points.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="1" fill={fill} />);
}

const SCENES: Record<CityId, Scene> = {
  "mexico-city": (c, lamp) => (
    <>
      <path d="M36 190 124 102q11-9 24 0l90 92z" fill={c("#8296b8")} />
      <path d="M148 102l90 92h-74l-26-96q5 0 10 4z" fill={c("#6c80a6")} />
      <path d="M102 124l22-22q11-9 24 0l22 23-12-4-9 11-12-11-11 12-9-10z" fill={c("#ffffff")} />
      <path d="M-5 172q50-34 105-8t110-8v60H-5z" fill={c("#5f9f7a")} />
      <path d="M62 172a19 19 0 0 1 38 0z" fill={c("#f2a93b")} />
      <rect x="78" y="143" width="6" height="12" fill={c("#f7e6c4")} />
      <rect x="58" y="172" width="46" height="60" fill={c("#f7e6c4")} />
      <path d="M72 232v-28a9 9 0 0 1 18 0v28z" fill={c("#8a4a3a")} />
      <rect x="-4" y="184" width="62" height="70" fill={c("#ee5d8a")} />
      <rect x="-4" y="184" width="62" height="6" fill={c("#c93f6d")} />
      <rect x="104" y="192" width="52" height="60" fill={c("#22a5a0")} />
      <rect x="104" y="192" width="52" height="6" fill={c("#178480")} />
      <rect x="156" y="178" width="50" height="80" fill={c("#f58a3c")} />
      <rect x="156" y="178" width="50" height="6" fill={c("#d26c22")} />
      {panes([[10, 202], [32, 202], [114, 208], [136, 208], [166, 196], [184, 196], [166, 220], [184, 220]], lamp, 9, 12)}
    </>
  ),
  lisbon: (c, lamp) => (
    <>
      <path d="M-5 138q45-16 90-6t120-10v30H-5z" fill={c("#7fae9b")} />
      <rect y="146" width="200" height="60" fill={c("#3f97c6")} />
      <path d="M0 158h60M90 166h70M30 174h50M140 154h60" stroke={c("#8fcbe6")} strokeWidth="2" />
      <g stroke={c("#d8402f")} fill="none">
        <path d="M-10 141h220" strokeWidth="5" />
        <path d="M44 88v74M54 88v74M144 88v74M154 88v74" strokeWidth="4" />
        <path d="M44 106h10M44 124h10M144 106h10M144 124h10" strokeWidth="3" />
        <path d="M-12 112Q20 132 49 90 99 180 149 90q28 44 62 24" strokeWidth="2.5" />
        <path d="M68 118v22M84 132v8M114 132v8M130 118v22M30 114v26M168 112v28" strokeWidth="1.5" />
      </g>
      <path d="M-6 196l34-18 34 18v60H-6z" fill={c("#fbf3e4")} />
      <path d="M-12 198l40-22 40 22-4 6-36-19-36 19z" fill={c("#e2683c")} />
      <path d="M132 190l38-20 38 20v60h-76z" fill={c("#f9d9c8")} />
      <path d="M126 192l44-24 44 24-4 6-40-21-40 21z" fill={c("#c9502a")} />
      <rect x="60" y="212" width="74" height="40" fill={c("#b8c4cc")} />
      <rect x="68" y="196" width="58" height="36" rx="6" fill={c("#ffc629")} />
      <rect x="68" y="217" width="58" height="5" fill={c("#fff4d6")} />
      <rect x="84" y="190" width="26" height="7" rx="2" fill={c("#e0a512")} />
      <circle cx="82" cy="233" r="5" fill={c("#2a3350")} />
      <circle cx="112" cy="233" r="5" fill={c("#2a3350")} />
      {panes([[74, 202], [91, 202], [108, 202]], lamp, 12, 11)}
      {panes([[12, 206], [34, 206], [146, 202], [166, 202], [186, 202], [146, 222], [166, 222]], lamp, 9, 12)}
    </>
  ),
  nairobi: (c, lamp) => (
    <>
      <path d="M-5 164q40-24 80-10t70-8 60 8v40H-5z" fill={c("#9ab6b0")} />
      <rect x="98" y="104" width="21" height="66" fill={c("#b98f6f")} />
      <path d="M92 104h33l-4-8H96z" fill={c("#9c7456")} />
      <path d="M108 96V82" stroke={c("#9c7456")} strokeWidth="2" />
      <rect x="126" y="122" width="17" height="48" fill={c("#7f9fb8")} />
      <rect x="78" y="130" width="17" height="40" fill={c("#8fb0c4")} />
      <path d="M149 170v-42l14-8v50z" fill={c("#a5bccb")} />
      <path d="M-5 168q60-12 110-4t100-4v60H-5z" fill={c("#d9b452")} />
      <path d="M-5 190q50-14 100-4t110-6v76H-5z" fill={c("#c2952f")} />
      <path d="M44 214q4-30-2-54M42 168q-10-14-20-22M42 164q10-14 22-20" stroke={c("#5b3b29")} strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M-8 148q4-16 28-18 14-12 38-4 26-2 34 16 4 8-10 8-46-6-84 2-8 2-6-4z" fill={c("#4f8a3f")} />
      <path d="M-8 148q4-16 28-18 14-12 38-4-34 2-50 26-18 2-16-4z" fill={c("#6aa851")} />
      <g fill={c("#e08a35")} stroke={c("#e08a35")} strokeLinecap="round" strokeLinejoin="round">
        <path d="M146 198q-1-12 10-14l10-1 10-35 8 2-6 42q0 8-8 9h-18q-6 0-6-3z" strokeWidth="1" />
        <path d="M150 198v26M157 200v24M168 200v24M174 196v28" strokeWidth="4" />
        <path d="M177 149q2-6 8-5l11 5q2 4-3 5l-10-1z" strokeWidth="1" />
        <path d="M182 145l-1-6M186 145l1-6" strokeWidth="2" />
      </g>
      <path d="M155 188l4 2-1 5-5-1zM165 189l5 1-1 6-4-1zM175 172l4 1-1 5-4-1zM178 160l3 1-1 4-3-1zM170 178l3 1-1 4-3-1z" fill={c("#95501d")} />
      <path d="M-4 250q4-22 10-30 0 16 6 30M20 250q2-16 12-26-2 14 4 26M108 250q2-18 10-26 0 12 6 26M180 250q4-14 12-22-2 12 6 22" fill={c("#8c6a1d")} />
      {panes([[102, 112], [111, 112], [102, 126], [111, 126], [102, 140], [130, 130], [130, 144], [82, 138], [154, 136]], lamp, 5, 6)}
    </>
  ),
  bengaluru: (c, lamp) => (
    <>
      <path d="M-5 170q50-30 100-14t110-10v60H-5z" fill={c("#79b58a")} />
      <path d="M22 206V118q0-8 8-8h26q8 0 8 8v88z" fill={c("#6fa9cf")} />
      <path d="M44 110h12q8 0 8 8v88H44z" fill={c("#5590b9")} />
      <path d="M104 212l7-28h62l7 28z" fill={c("#e7a86a")} />
      <path d="M111 184l5-24h52l5 24z" fill={c("#f0bd84")} />
      <path d="M117 160l5-21h40l5 21z" fill={c("#e7a86a")} />
      <path d="M123 139l5-18h28l5 18z" fill={c("#f0bd84")} />
      <path d="M126 121q16-18 32 0z" fill={c("#d9793d")} />
      <path d="M142 110v-9M133 114v-7M151 114v-7" stroke={c("#f2c230")} strokeWidth="3" strokeLinecap="round" />
      <path d="M104 212h76M111 184h62M117 160h50M123 139h38" stroke={c("#b9672f")} strokeWidth="3" />
      <path d="M134 212v-16a8 8 0 0 1 16 0v16z" fill={c("#7b3f26")} />
      <path d="M-5 208q100-14 210 0v50H-5z" fill={c("#3f8f58")} />
      <path d="M78 232q8-50-2-92" stroke={c("#7a5638")} strokeWidth="7" fill="none" strokeLinecap="round" />
      <g fill={c("#2f7d46")}>
        <path d="M76 142q-24-24-50-4 26-4 50 4zM76 142q-30-6-42 22 18-16 42-22zM76 142q24-26 48-6-24-4-48 6zM76 142q28-4 38 24-16-18-38-24z" />
        <path d="M76 142q-10-28-34-28 22 8 34 28zM76 142q8-30 32-30-20 10-32 30z" fill={c("#4aa35f")} />
      </g>
      <circle cx="72" cy="147" r="5" fill={c("#8a5a2b")} />
      <circle cx="81" cy="148" r="5" fill={c("#a87038")} />
      <path d="M150 256q-6-30 18-34 8-16 28-8 16-4 16 14v30z" fill={c("#d9432f")} />
      <path d="M150 256q-6-30 18-34 8-16 28-8-26 8-28 42z" fill={c("#f06848")} />
      {panes([[29, 122], [29, 138], [29, 154], [29, 170], [48, 122], [48, 138], [48, 154], [48, 170]], lamp, 9, 8)}
      {panes([[128, 168], [139, 168], [150, 168], [133, 147], [145, 147]], lamp, 5, 8)}
    </>
  ),
  tokyo: (c, lamp) => (
    <>
      <path d="M-20 186 58 108q10-8 22 0l86 78z" fill={c("#7d8fc0")} />
      <path d="M80 108l86 78H96L70 103q5 0 10 5z" fill={c("#6879ad")} />
      <path d="M36 130l22-22q10-8 22 0l24 22-11-3-9 10-12-9-11 11-11-11z" fill={c("#ffffff")} />
      <path d="M-5 180q60-16 110-6t100-4v40H-5z" fill={c("#8fb59a")} />
      <g fill={c("#f0472e")}>
        <path d="M146 76h4l3 40h-10z" />
        <path d="M141 122h14l5 34h-24z" />
        <path d="M135 162h26l14 56h-11q-4-26-16-26t-16 26h-11z" />
      </g>
      <path d="M139 114h18v9h-18zM132 154h32v9h-32z" fill={c("#ffffff")} />
      <path d="M140 130l16 14M156 130l-16 14M134 172l28 14M162 172l-28 14" stroke={c("#ffffff")} strokeWidth="1.5" />
      <rect x="-4" y="178" width="34" height="76" fill={c("#d8dfe8")} />
      <rect x="30" y="194" width="30" height="60" fill={c("#9fb2c8")} />
      <rect x="60" y="184" width="36" height="70" fill={c("#eef1f5")} />
      <rect x="96" y="206" width="34" height="50" fill={c("#b7c6d8")} />
      <rect x="130" y="216" width="36" height="40" fill={c("#e3e8ef")} />
      <rect x="166" y="196" width="40" height="60" fill={c("#93a8c2")} />
      {panes([[4, 186], [16, 186], [4, 202], [16, 202], [36, 202], [48, 202], [66, 192], [80, 192], [66, 208], [80, 208], [103, 214], [116, 214], [136, 224], [150, 224], [173, 204], [187, 204], [173, 220]], lamp, 7, 8)}
      <path d="M206 34q-34 4-58 26M182 42q-8-10-20-12M166 50q0 12-8 20" stroke={c("#5d3d35")} strokeWidth="4" fill="none" strokeLinecap="round" />
      <g fill={c("#ffb3c7")}>
        {[[148, 60, 8], [160, 30, 8], [170, 46, 7], [158, 70, 7], [184, 36, 9], [194, 48, 8], [176, 28, 6]].map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}
      </g>
      <g fill={c("#ffd9e3")}>
        {[[145, 57, 4], [157, 27, 4], [167, 43, 3], [181, 32, 5], [191, 45, 4]].map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}
      </g>
    </>
  ),
};

const STARS = [[30, 60], [52, 34], [78, 66], [96, 22], [116, 48], [140, 24], [64, 92], [20, 98], [126, 78], [176, 96]];

/** A city seen through an arched window, drawn in the light of the given hour. */
export function CityView({ city, hour }: { city: CityId; hour: number }) {
  const id = useId();
  const light = lightAt(hour);
  const c = (hex: string) => mix(hex, light.tint, light.amount);
  const lamp = light.lit ? "#ffd772" : c("#4f6b8a");

  // The sun crosses left to right from 05:00 to 20:00, the moon overnight.
  const night = light === NIGHT;
  const progress = night ? ((hour + 4) % 24) / 9 : (hour - 5) / 15;
  const x = 24 + progress * 152;
  const y = 128 - Math.sin(progress * Math.PI) * 82;

  return (
    <svg viewBox="0 0 200 250" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}s`} x2="0" y2="1">
          <stop stopColor={light.sky[0]} />
          <stop offset=".72" stopColor={light.sky[1]} />
        </linearGradient>
        <clipPath id={`${id}a`}><path d="M0 250V100a100 100 0 0 1 200 0v150z" /></clipPath>
        <mask id={`${id}m`}>
          <circle cx={x} cy={y} r="13" fill="#fff" />
          <circle cx={x + 7} cy={y - 4} r="12" fill="#000" />
        </mask>
      </defs>
      <g clipPath={`url(#${id}a)`}>
        <rect width="200" height="250" fill={`url(#${id}s)`} />
        {night ? (
          <>
            {STARS.map(([sx, sy]) => <circle key={`${sx}-${sy}`} cx={sx} cy={sy} r="1.4" fill="#fff" />)}
            <circle cx={x} cy={y} r="13" fill="#fff3cf" mask={`url(#${id}m)`} />
          </>
        ) : (
          <>
            <circle cx={x} cy={y} r="22" fill="#fff" opacity=".25" />
            <circle cx={x} cy={y} r="14" fill={light === DAY ? "#ffdc4a" : "#ffe9b0"} />
            <path d="M28 92a9 9 0 0 1 15-6 12 12 0 0 1 22 2 8 8 0 0 1 3 15H32a7 7 0 0 1-4-11z" fill="#fff" opacity={light === DAY ? 0.9 : 0.45} />
          </>
        )}
        {SCENES[city](c, lamp)}
        <path d="M0 250V100a100 100 0 0 1 200 0h-8a92 92 0 0 0-184 0v150z" fill="#1a2140" opacity=".16" />
        <path d="M100 0v100M0 100h200" stroke="#fff" strokeWidth="5" />
      </g>
    </svg>
  );
}

const SILL: Record<CityId, ReactNode> = {
  // A cactus in a clay pot
  "mexico-city": (
    <>
      <path d="M40 72V28a11 11 0 0 1 22 0v44z" fill="#3c9a5f" />
      <path d="M51 17a11 11 0 0 1 11 11v44H51z" fill="#2c7d4a" />
      <path d="M42 52h-9q-7 0-7-7v-7M60 46h8q7 0 7-7v-6" stroke="#3c9a5f" strokeWidth="9" fill="none" strokeLinecap="round" />
      <circle cx="51" cy="15" r="5" fill="#f4512c" />
      <path d="M32 72h38l-5 28H37z" fill="#d9683a" /><path d="M54 72h16l-5 28H54z" fill="#b9502a" />
      <rect x="29" y="68" width="44" height="9" rx="2" fill="#e98050" />
    </>
  ),
  // A cat looking out, tail over the sill
  lisbon: (
    <>
      <path d="M66 94q26 4 24 18-2 8-12 6" stroke="#1a2140" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M26 100q-4-34 14-50h20q18 16 14 50z" fill="#1a2140" />
      <path d="M31 44q-2-12-1-26l12 8h16l12-8q1 14-1 26-4 14-19 14T31 44z" fill="#1a2140" />
      <path d="M60 50q18 16 14 50h-8q2-30-10-48z" fill="#35406f" />
    </>
  ),
  // A mug on two books
  nairobi: (
    <>
      <rect x="14" y="88" width="72" height="12" rx="2" fill="#2b6cb0" /><rect x="20" y="91" width="66" height="6" fill="#fff" />
      <rect x="20" y="76" width="62" height="12" rx="2" fill="#f4512c" /><rect x="20" y="79" width="56" height="6" fill="#fff" />
      <path d="M62 50h8a9 9 0 0 1 0 18h-8" stroke="#dfe5ee" strokeWidth="5" fill="none" />
      <path d="M32 44h32v24q0 8-8 8H40q-8 0-8-8z" fill="#fff" /><path d="M54 44h10v24q0 8-8 8h-6q4-2 4-8z" fill="#dfe5ee" />
      <path d="M42 36q-5-6 0-12t0-11M54 36q-5-6 0-12" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".8" />
    </>
  ),
  // An open laptop, seen from behind
  bengaluru: (
    <>
      <path d="M12 46q0-6 6-6h64q6 0 6 6v48H12z" fill="#d5dbe6" /><path d="M60 40h22q6 0 6 6v48H44z" fill="#bfc8d8" />
      <circle cx="50" cy="67" r="6" fill="#fff" />
      <path d="M4 94h92v2q0 4-5 4H9q-5 0-5-4z" fill="#98a4ba" />
    </>
  ),
  // A leafy plant in a white pot
  tokyo: (
    <>
      <path d="M50 74q0-28-4-46M50 74q-4-20-22-28M50 74q4-22 24-30" stroke="#2c7d4a" strokeWidth="3" fill="none" />
      <path d="M46 34q-16-12-8-30 16 8 8 30zM30 50q-20 2-26-16 20-2 26 16zM72 48q2-20 24-20-2 20-24 20z" fill="#3c9a5f" />
      <path d="M48 56q-16 4-22-10 16-4 22 10zM54 58q0-18 18-24 4 18-18 24zM50 40q2-18 18-20-2 18-18 20z" fill="#2c7d4a" />
      <path d="M30 72h40l-4 28H34z" fill="#fff" /><path d="M54 72h16l-4 28H54z" fill="#dfe5ee" />
    </>
  ),
};

export function SillObject({ city, className }: { city: CityId; className?: string }) {
  return <svg viewBox="0 0 100 122" className={className} aria-hidden="true">{SILL[city]}</svg>;
}
