import "server-only";
import { db, schema } from "@/db";

export async function audit(actorUserId: number | null, action: string, entity: string, entityId?: string | number, details?: unknown) {
  await db.insert(schema.auditLogs).values({
    actorUserId,
    action,
    entity,
    entityId: entityId === undefined ? null : String(entityId),
    details: details ?? null,
  });
}
