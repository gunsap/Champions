import { band, type Thresholds } from "@/lib/match-core";

const TONE = {
  excellent: "bg-good-soft text-good",
  strong: "bg-[#EAF0FB] text-navy",
  potential: "bg-warn-soft text-warn",
  low: "bg-canvas text-mute",
} as const;

export function ScoreBadge({ score, t, compact }: { score: number; t: Thresholds; compact?: boolean }) {
  const b = band(score, t);
  return (
    <span className={`chip gap-1 ${TONE[b.key]}`} title={b.label}>
      <b className="font-display">{score}%</b>{!compact && <span className="font-medium">{b.label.replace(" match", "")}</span>}
    </span>
  );
}

export function ScoreRing({ score, t, size = 56 }: { score: number; t: Thresholds; size?: number }) {
  const b = band(score, t);
  const color = b.key === "excellent" ? "#15803D" : b.key === "strong" ? "#14213D" : b.key === "potential" ? "#B45309" : "#5B6170";
  const r = size / 2 - 5, c = 2 * Math.PI * r;
  return (
    <div className="relative flex-none" style={{ width: size, height: size }} aria-label={`${score}% ${b.label}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E6E8EC" strokeWidth="5" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(c * score) / 100} ${c}`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-[15px] font-extrabold" style={{ color }}>{score}</span>
    </div>
  );
}
