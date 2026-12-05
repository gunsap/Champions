/**
 * Small server-rendered charts. One series each, so no legend box: the card title names it.
 * Thin columns with a 4px rounded top, a hairline baseline, a label only on the largest value,
 * a hover/focus tooltip on every mark, and a table view underneath for screen readers and exact numbers.
 */
type Point = { label: string; value: number; month?: string };

function compact(n: number, money: boolean) {
  const pre = money ? "₹" : "";
  if (n >= 1e7) return `${pre}${(n / 1e7).toFixed(n >= 1e8 ? 0 : 1)}Cr`;
  if (n >= 1e5) return `${pre}${(n / 1e5).toFixed(n >= 1e6 ? 0 : 1)}L`;
  if (n >= 1e3 && money) return `${pre}${(n / 1e3).toFixed(0)}K`;
  return `${pre}${new Intl.NumberFormat("en-IN").format(Math.round(n))}`;
}
const full = (n: number, money: boolean) => (money ? "₹" : "") + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);

function TableView({ data, money, caption }: { data: Point[]; money: boolean; caption: string }) {
  return (
    <details className="mt-2 text-xs text-mute">
      <summary className="cursor-pointer select-none font-semibold">Show as table</summary>
      <table className="mt-1 w-full"><caption className="sr-only">{caption}</caption>
        <tbody>{data.map((d) => <tr key={d.label + (d.month ?? "")} className="border-t border-line"><th scope="row" className="py-1 text-left font-medium">{d.month ?? d.label}</th><td className="py-1 text-right text-ink">{full(d.value, money)}</td></tr>)}</tbody>
      </table>
    </details>
  );
}

export function ColumnChart({ title, data, money = false, tone = "navy", empty }: { title: string; data: Point[]; money?: boolean; tone?: "navy" | "good"; empty?: string }) {
  const max = Math.max(...data.map((d) => d.value), 0);
  const H = 120, W = 300, gap = W / data.length, bw = Math.min(24, gap * 0.5);
  const color = tone === "good" ? "#15803D" : "#14213D";
  const top = max ? data.findIndex((d) => d.value === max) : -1;
  return (
    <section className="card p-4">
      <h2 className="font-display text-[15px] font-bold">{title}</h2>
      {max === 0 ? <p className="mt-6 pb-6 text-center text-sm text-mute">{empty ?? "Nothing yet in the last 6 months."}</p> : (
        <div className="relative mt-3">
          <svg viewBox={`0 0 ${W} ${H + 22}`} className="w-full overflow-visible" role="img" aria-label={`${title}: ${data.map((d) => `${d.label} ${full(d.value, money)}`).join(", ")}`}>
            <line x1="0" x2={W} y1={H} y2={H} stroke="#E6E8EC" strokeWidth="1" />
            {data.map((d, i) => {
              const h = max ? Math.max((d.value / max) * (H - 18), d.value ? 3 : 0) : 0;
              const x = i * gap + (gap - bw) / 2, y = H - h, r = Math.min(4, h);
              return (
                <g key={d.label + i} className="group" tabIndex={0} aria-label={`${d.label}: ${full(d.value, money)}`}>
                  <rect x={i * gap} y={0} width={gap} height={H} fill="transparent" />
                  {h > 0 && <path d={`M${x},${H} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${H} Z`} fill={color} className="transition-opacity group-hover:opacity-80" />}
                  {i === top && <text x={x + bw / 2} y={y - 5} textAnchor="middle" className="fill-ink text-[10px] font-semibold">{compact(d.value, money)}</text>}
                  <text x={x + bw / 2} y={H + 15} textAnchor="middle" className="fill-mute text-[10px]">{d.label}</text>
                  <g className="pointer-events-none opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">
                    <rect x={Math.min(Math.max(x + bw / 2 - 40, 0), W - 80)} y={Math.max(y - 30, 0)} width="80" height="20" rx="6" fill="#1F2328" />
                    <text x={Math.min(Math.max(x + bw / 2, 40), W - 40)} y={Math.max(y - 30, 0) + 14} textAnchor="middle" className="fill-white text-[10px] font-semibold">{full(d.value, money)}</text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
      )}
      <TableView data={data} money={money} caption={title} />
    </section>
  );
}

/** Horizontal bars for a breakdown (one hue; the row label names each bar, the count sits at the tip). */
export function BarList({ title, data, highlight }: { title: string; data: Point[]; highlight?: Record<string, string> }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((t, d) => t + d.value, 0);
  return (
    <section className="card p-4">
      <h2 className="font-display text-[15px] font-bold">{title}</h2>
      {total === 0 ? <p className="mt-4 pb-4 text-center text-sm text-mute">No leads in this period.</p> : (
        <ul className="mt-3 space-y-2">
          {data.map((d) => (
            <li key={d.label} className="flex items-center gap-2" title={`${d.label}: ${d.value} of ${total}`}>
              <span className="w-24 flex-none truncate text-xs text-mute">{d.label}</span>
              <span className="relative h-[18px] flex-1">
                {d.value > 0 && <span className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ width: `${(d.value / max) * 100}%`, background: highlight?.[d.label] ?? "#14213D" }} />}
              </span>
              <span className="w-12 flex-none text-right text-xs font-semibold">{d.value} <span className="font-normal text-mute">{Math.round((d.value / total) * 100)}%</span></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Conversion steps: each step as a share of the first, with step-to-step rate. */
export function Steps({ title, steps, note }: { title: string; steps: [string, number][]; note?: string }) {
  const first = steps[0]?.[1] ?? 0;
  return (
    <section className="card p-4">
      <div className="flex items-baseline justify-between"><h2 className="font-display text-[15px] font-bold">{title}</h2>{first > 0 && <span className="text-xs font-bold text-good">{Math.round(((steps[steps.length - 1][1]) / first) * 100)}% overall</span>}</div>
      {first === 0 ? <p className="mt-3 text-sm text-mute">{note ?? "Nothing to measure yet."}</p> : (
        <ol className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map(([label, n], i) => (
            <li key={label} className="text-center">
              <div className="relative mx-auto flex h-16 items-end justify-center rounded-lg bg-canvas">
                <span className={`w-full rounded-t-[4px] ${i === steps.length - 1 ? "bg-good" : "bg-navy"}`} style={{ height: `${Math.max((n / first) * 100, n ? 6 : 0)}%` }} />
              </div>
              <div className="mt-1 font-display text-lg font-extrabold leading-none">{n}</div>
              <div className="text-[10.5px] leading-tight text-mute">{label}</div>
              {i > 0 && <div className="text-[10px] text-mute">{steps[i - 1][1] ? `${Math.round((n / steps[i - 1][1]) * 100)}%` : "–"}</div>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
