import { NextResponse } from "next/server";
import { listScheduled } from "@/lib/schedule-store";

export const runtime = "nodejs";

/**
 * GET /api/social/scheduled?profileId=…
 * The app's own record of scheduled posts (caption, due time, status,
 * live URL when published). On serverless this is best-effort (no shared
 * state between invocations) — the provider dashboard is the source of
 * truth there.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const profileId = url.searchParams.get("profileId") ?? undefined;
  const rows = await listScheduled(profileId);
  return NextResponse.json({
    scheduled: rows.map((r) => ({
      id: r.id,
      caption: r.caption,
      scheduledFor: r.scheduledFor,
      timezone: r.timezone,
      status: r.status,
      providerPostId: r.zernioPostId,
      platformPostUrl: r.platformPostUrl,
      approvedAt: r.approvedAt,
      error: r.error,
    })),
  });
}
