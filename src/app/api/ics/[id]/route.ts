import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMeeting } from "@/lib/one-to-ones";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Calendar file so members can add a confirmed one-to-one to their phone calendar. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const m = user ? await getMeeting(Number((await params).id)) : null;
  if (!user || !m || (user.memberId !== m.requester.id && user.memberId !== m.invitee.id)) return new NextResponse("Not found", { status: 404 });
  const other = user.memberId === m.requester.id ? m.invitee : m.requester;
  const end = new Date(m.startsAt.getTime() + m.durationMin * 60000);
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Champions Connect//EN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:o2o-${m.id}@champions-connect`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(m.startsAt)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(`One-to-one with ${other.name}`)}`,
    `DESCRIPTION:${esc([m.agenda, m.meetingLink].filter(Boolean).join("\n"))}`,
    `LOCATION:${esc(m.mode === "online" ? m.meetingLink ?? "Online" : m.location ?? "")}`,
    "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:One-to-one in 1 hour", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  return new NextResponse(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="one-to-one-${m.id}.ics"`, "Cache-Control": "private, no-store" } });
}
