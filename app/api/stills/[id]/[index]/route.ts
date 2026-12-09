import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** GET /api/stills/[id]/[index] — serve one rendered preview frame. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; index: string }> }
) {
  const { id, index } = await params;
  const safeId = id.replace(/[^a-zA-Z0-9-]/g, "");
  const idx = Number(index);
  if (!safeId || Number.isNaN(idx) || idx < 0 || idx > 2) {
    return NextResponse.json({ error: "Bad still reference." }, { status: 400 });
  }
  const file = path.join(os.tmpdir(), "nirmaanco-video-studio", "stills", `${safeId}-${idx}.jpg`);
  if (!fs.existsSync(file)) {
    return NextResponse.json({ error: "Still not found (it may have expired)." }, { status: 404 });
  }
  const data = fs.readFileSync(file);
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/jpeg", "Content-Length": String(data.length) },
  });
}
