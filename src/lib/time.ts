/** All meeting times are entered and shown in India time, whatever the server's time zone. */
export const TZ = "Asia/Kolkata";

export function fromIst(dateStr: string, timeStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(timeStr)) return null;
  const d = new Date(`${dateStr}T${timeStr}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** yyyy-mm-dd and HH:MM in India time, for form defaults. */
export function toIstParts(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export const istDay = (d: Date) => toIstParts(d).date;

export function fmtWhen(d: Date) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}
export function fmtTime(d: Date) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}
export function fmtDayLabel(dateStr: string) {
  const today = istDay(new Date());
  const tomorrow = istDay(new Date(Date.now() + 86400000));
  if (dateStr === today) return "Today";
  if (dateStr === tomorrow) return "Tomorrow";
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date(`${dateStr}T12:00:00+05:30`));
}

export function inr(n: number | null | undefined) {
  if (n == null) return "";
  return "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);
}
