import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const [row] = await db.select({ photo: schema.members.photo, mime: schema.members.photoMime })
    .from(schema.members).where(eq(schema.members.id, id)).limit(1);
  if (!row?.photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.photo), {
    headers: {
      "Content-Type": row.mime ?? "image/jpeg",
      // A versioned URL (?v=) changes whenever the photo does, so the browser can keep it for a year.
      "Cache-Control": new URL(req.url).searchParams.has("v") ? "private, max-age=31536000, immutable" : "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
