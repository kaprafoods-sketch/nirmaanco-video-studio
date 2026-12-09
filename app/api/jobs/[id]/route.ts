import { NextResponse } from "next/server";
import { getJob, publicJob } from "@/lib/jobs";
import { getBlobJob } from "@/lib/blob-jobs";

export const runtime = "nodejs";

/**
 * GET /api/jobs/[id] — poll render status.
 * In-memory first (local dev / Lambda), then the Blob queue (VM worker jobs
 * created on Vercel serverless). A 404 here means the job exists nowhere.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getJob(id);
  if (job) {
    return NextResponse.json(publicJob(job));
  }
  const blobJob = await getBlobJob(id);
  if (blobJob) {
    return NextResponse.json(publicJob(blobJob));
  }
  return NextResponse.json({ error: "Unknown job id." }, { status: 404 });
}
