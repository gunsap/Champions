/** Pure helpers for dues (no database), shared by pages, actions and client forms. */

export type DueSettings = { meetingFee: number; renewalFee: number | null };
export const DEFAULT_DUE_SETTINGS: DueSettings = { meetingFee: 7000, renewalFee: null };

export const KIND_LABEL = { meeting_fee: "Quarterly meeting fee", renewal: "Membership renewal" } as const;
export const PAYMENT_MODES = ["UPI", "Bank transfer", "Cash", "Cheque"] as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type Quarter = { key: string; label: string; start: string; end: string };

/** Calendar quarters (Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec), which also line up with the Apr–Mar financial year. */
export function quarterOf(day: string): Quarter {
  const [y, m] = day.split("-").map(Number);
  const sm = Math.floor((m - 1) / 3) * 3 + 1;
  return quarterFrom(y, sm);
}

function quarterFrom(y: number, sm: number): Quarter {
  const em = sm + 2;
  const last = new Date(Date.UTC(y, em, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return { key: `${y}-${pad(sm)}`, label: `${MONTHS[sm - 1]}–${MONTHS[em - 1]} ${y}`, start: `${y}-${pad(sm)}-01`, end: `${y}-${pad(em)}-${pad(last)}` };
}

export function quarterByKey(key: string): Quarter | null {
  const m = key.match(/^(\d{4})-(01|04|07|10)$/);
  return m ? quarterFrom(Number(m[1]), Number(m[2])) : null;
}

/** The previous, current and next two quarters, for the "raise fee" picker. */
export function nearbyQuarters(today: string): Quarter[] {
  const q = quarterOf(today);
  const [y, m] = q.key.split("-").map(Number);
  return [-1, 0, 1, 2].map((k) => {
    const idx = y * 12 + (m - 1) + k * 3;
    return quarterFrom(Math.floor(idx / 12), (idx % 12) + 1);
  });
}

export function fmtDate(day: string | null | undefined) {
  if (!day) return "";
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
