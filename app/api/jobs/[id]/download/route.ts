import fs from "node:fs";
import { NextResponse } from "next/server";
import { getJob } from "@/lib/jobs";

export const runtime = "nodejs";

/** GET /api/jobs/[id]/download — download the finished MP4. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) {
    return NextResponse.json({ error: "Unknown job id." }, { status: 404 });
  }
  if (job.status !== "ready" || !job.outputPath || !fs.existsSync(job.outputPath)) {
    return NextResponse.json(
      { error: `Video is not ready yet (status: ${job.status}).` },
      { status: 409 }
    );
  }
  const data = fs.readFileSync(job.outputPath);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "video/mp4",
      "Content-Disposition": `attachment; filename="nirmaanco-cartoon-${id}.mp4"`,
      "Content-Length": String(data.length),
    },
  });
}
