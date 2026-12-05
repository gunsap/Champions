import "server-only";

const MAX = 1_500_000;

/** Returns a validated image buffer and mime, or an error message. */
export async function readPhoto(file: FormDataEntryValue | null): Promise<{ buf: Buffer; mime: string } | { error: string } | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX) return { error: "Photo is too large. Use one under 1.5 MB." };
  const buf = Buffer.from(await file.arrayBuffer());
  const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const png = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (!jpg && !png && !webp) return { error: "Use a JPG, PNG or WebP photo." };
  return { buf, mime: jpg ? "image/jpeg" : png ? "image/png" : "image/webp" };
}
