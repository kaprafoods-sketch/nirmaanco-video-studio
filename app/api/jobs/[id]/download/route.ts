import fs from "node:fs";
import { NextResponse } from "next/server";
import { getJob } from "@/lib/jobs";
import { getBlobJob } from "@/lib/blob-jobs";

export const runtime = "nodejs";

/**
 * GET /api/jobs/[id]/download — download the finished MP4.
 * Local/Lambda jobs are served from disk. Worker jobs (rendered on the VM)
 * live in the Blob store — redirect to the public Blob URL instead.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getJob(id);
  if (job) {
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
  const blobJob = await getBlobJob(id);
  if (!blobJob) {
    return NextResponse.json({ error: "Unknown job id." }, { status: 404 });
  }
  if (blobJob.status !== "ready" || !blobJob.downloadUrl) {
    return NextResponse.json(
      { error: `Video is not ready yet (status: ${blobJob.status}).` },
      { status: 409 }
    );
  }
  return NextResponse.redirect(blobJob.downloadUrl);
}
