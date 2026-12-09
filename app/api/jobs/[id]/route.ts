import { NextResponse } from "next/server";
import { getJob, publicJob } from "@/lib/jobs";

export const runtime = "nodejs";

/** GET /api/jobs/[id] — poll render status. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) {
    return NextResponse.json({ error: "Unknown job id." }, { status: 404 });
  }
  return NextResponse.json(publicJob(job));
}
