import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { DEFAULT_THRESHOLDS, type Thresholds } from "./match-core";

export async function getThresholds(): Promise<Thresholds> {
  const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "match_thresholds")).limit(1);
  const v = (row?.value ?? {}) as Partial<Thresholds>;
  return { ...DEFAULT_THRESHOLDS, ...v };
}

export async function setThresholds(t: Thresholds) {
  await db.insert(schema.appSettings).values({ key: "match_thresholds", value: t })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: t, updatedAt: new Date() } });
}
