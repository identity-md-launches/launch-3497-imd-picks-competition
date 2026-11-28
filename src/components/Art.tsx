import { useId } from "react";
import type { Sport } from "../lib/config";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, vectorEffect: "non-scaling-stroke" as const };

/** Line drawings of each sport's playing surface. Decorative. */
export function FieldArt({ sport, className }: { sport: Sport; className?: string }) {
  const art: Record<Sport, JSX.Element> = {
    NBA: <><rect x="4" y="4" width="152" height="82" rx="2" {...S} /><line x1="80" y1="4" x2="80" y2="86" {...S} /><circle cx="80" cy="45" r="12" {...S} /><rect x="4" y="30" width="30" height="30" {...S} /><rect x="126" y="30" width="30" height="30" {...S} /><path d="M4 14a42 42 0 0 1 0 62M156 14a42 42 0 0 0 0 62" {...S} /></>,
    NHL: <><rect x="4" y="4" width="152" height="82" rx="26" {...S} /><line x1="80" y1="4" x2="80" y2="86" {...S} /><line x1="54" y1="4" x2="54" y2="86" {...S} /><line x1="106" y1="4" x2="106" y2="86" {...S} /><circle cx="80" cy="45" r="11" {...S} /><circle cx="30" cy="25" r="9" {...S} /><circle cx="30" cy="65" r="9" {...S} /><circle cx="130" cy="25" r="9" {...S} /><circle cx="130" cy="65" r="9" {...S} /></>,
    NFL: <><rect x="4" y="4" width="152" height="82" {...S} /><rect x="4" y="4" width="14" height="82" {...S} /><rect x="142" y="4" width="14" height="82" {...S} />{[32, 46, 60, 74, 88, 102, 116, 130].map((x) => <line key={x} x1={x} y1="4" x2={x} y2="86" {...S} />)}</>,
    MLB: <><path d="M80 82 30 40 80 8 130 40Z" {...S} /><circle cx="80" cy="46" r="5" {...S} /><path d="M80 82 4 14M80 82 156 14" {...S} /><path d="M18 26a90 90 0 0 1 124 0" {...S} /></>,
    Soccer: <><rect x="4" y="4" width="152" height="82" {...S} /><line x1="80" y1="4" x2="80" y2="86" {...S} /><circle cx="80" cy="45" r="13" {...S} /><rect x="4" y="22" width="24" height="46" {...S} /><rect x="132" y="22" width="24" height="46" {...S} /><rect x="4" y="34" width="9" height="22" {...S} /><rect x="147" y="34" width="9" height="22" {...S} /></>,
    Tennis: <><rect x="14" y="8" width="132" height="74" {...S} /><line x1="14" y1="18" x2="146" y2="18" {...S} /><line x1="14" y1="72" x2="146" y2="72" {...S} /><line x1="80" y1="4" x2="80" y2="86" strokeDasharray="3 3" {...S} /><line x1="46" y1="18" x2="46" y2="72" {...S} /><line x1="114" y1="18" x2="114" y2="72" {...S} /><line x1="46" y1="45" x2="114" y2="45" {...S} /></>,
    UFC: <><path d="M58 4h44l30 30v22l-30 30H58L28 56V34Z" {...S} /><path d="M64 18h32l20 20v14L96 72H64L44 52V38Z" {...S} /><circle cx="80" cy="45" r="6" {...S} /></>,
  };
  return <svg className={className} viewBox="0 0 160 90" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">{art[sport]}</svg>;
}

export function Logo() {
  const id = useId().replace(/:/g, "");
  return (
    <span className="logo">
      <svg className="logo-mark" width={30} height={30} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs><linearGradient id={`lg${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2EE6A0" /><stop offset="1" stopColor="#46CDF2" /></linearGradient></defs>
        <rect x="1" y="1" width="62" height="62" rx="16" fill="#0D141B" stroke="#1E2B36" strokeWidth="2" />
        <path d="M19 50V14h13a12 12 0 0 1 0 24H19" fill="none" stroke={`url(#lg${id})`} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="31" cy="26" r="4.5" fill="#F2C14E" />
        <path d="M36 46.5l5 4.5 10-12" fill="none" stroke={`url(#lg${id})`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="logo-word">IMD <span className="logo-accent">PICKS</span></span>
    </span>
  );
}
