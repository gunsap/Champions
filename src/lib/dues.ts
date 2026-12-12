import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { istDay } from "./time";
import { quarterOf, type DueSettings, DEFAULT_DUE_SETTINGS } from "./dues-core";

export * from "./dues-core";

export async function getDueSettings(): Promise<DueSettings> {
  const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "dues")).limit(1);
  return { ...DEFAULT_DUE_SETTINGS, ...((row?.value ?? {}) as Partial<DueSettings>) };
}

export async function setDueSettings(v: DueSettings) {
  await db.insert(schema.appSettings).values({ key: "dues", value: v })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: v, updatedAt: new Date() } });
}

export type DueStatus = "paid" | "overdue" | "partial" | "due";
export type DueRow = Awaited<ReturnType<typeof listDues>>[number];

export function dueStatus(d: { amount: number; paidAmount: number; dueDate: string }, today = istDay(new Date())): DueStatus {
  if (d.paidAmount >= d.amount) return "paid";
  if (d.dueDate < today) return "overdue";
  return d.paidAmount > 0 ? "partial" : "due";
}

const cols = {
  id: schema.dues.id, memberId: schema.dues.memberId, kind: schema.dues.kind, period: schema.dues.period, label: schema.dues.label,
  amount: schema.dues.amount, dueDate: schema.dues.dueDate, paidAmount: schema.dues.paidAmount, paidOn: schema.dues.paidOn,
  paymentMode: schema.dues.paymentMode, reference: schema.dues.reference, notes: schema.dues.notes, updatedAt: schema.dues.updatedAt,
  fullName: schema.members.fullName, mobile: schema.members.mobile, memberStatus: schema.members.status, photoAt: schema.members.photoUpdatedAt,
};

export async function listDues(opts: { memberId?: number; kind?: "meeting_fee" | "renewal" } = {}) {
  const where = [opts.memberId ? eq(schema.dues.memberId, opts.memberId) : undefined, opts.kind ? eq(schema.dues.kind, opts.kind) : undefined].filter(Boolean);
  const rows = await db.select(cols).from(schema.dues).innerJoin(schema.members, eq(schema.members.id, schema.dues.memberId))
    .where(where.length ? and(...where) : undefined).orderBy(asc(schema.dues.dueDate), asc(schema.members.fullName));
  const today = istDay(new Date());
  return rows.map((r) => ({ ...r, balance: Math.max(0, r.amount - r.paidAmount), status: dueStatus(r, today) }));
}

/** Totals for the tiles: outstanding, overdue and this quarter's meeting fee collection. */
export function summarise(rows: DueRow[]) {
  const q = quarterOf(istDay(new Date()));
  const open = rows.filter((r) => r.status !== "paid");
  const overdue = open.filter((r) => r.status === "overdue");
  const thisQ = rows.filter((r) => r.kind === "meeting_fee" && r.period === q.key);
  return {
    outstanding: open.reduce((a, r) => a + r.balance, 0),
    outstandingMembers: new Set(open.map((r) => r.memberId)).size,
    overdue: overdue.reduce((a, r) => a + r.balance, 0),
    overdueMembers: new Set(overdue.map((r) => r.memberId)).size,
    quarter: q,
    quarterBilled: thisQ.reduce((a, r) => a + r.amount, 0),
    quarterCollected: thisQ.reduce((a, r) => a + Math.min(r.paidAmount, r.amount), 0),
    quarterPaidMembers: thisQ.filter((r) => r.status === "paid").length,
    quarterMembers: thisQ.length,
    renewalsOpen: open.filter((r) => r.kind === "renewal").length,
  };
}

/** What a member still owes, for their own My Business page. */
export async function myOpenDues(memberId: number) {
  const rows = await listDues({ memberId });
  return { rows, open: rows.filter((r) => r.status !== "paid"), total: rows.filter((r) => r.status !== "paid").reduce((a, r) => a + r.balance, 0) };
}

export async function recentPayments(limit = 60) {
  return db.select(cols).from(schema.dues).innerJoin(schema.members, eq(schema.members.id, schema.dues.memberId))
    .where(sql`${schema.dues.paidAmount} > 0`).orderBy(desc(schema.dues.paidOn), desc(schema.dues.updatedAt)).limit(limit);
}
