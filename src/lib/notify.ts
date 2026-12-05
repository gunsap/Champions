import "server-only";
import { db, schema } from "@/db";

export async function notify(memberId: number, kind: string, title: string, body?: string | null, link?: string | null) {
  await db.insert(schema.notifications).values({ memberId, kind, title, body: body ?? null, link: link ?? null });
}
