import { NextResponse } from "next/server";
import { getSocialProvider, SocialError } from "@/lib/social";
import { addScheduled } from "@/lib/schedule-store";

export const runtime = "nodejs";

/**
 * POST /api/social/publish
 * Body: { videoUrl, caption, accountId, profileId, scheduledFor?, timezone?, jobId? }
 *
 * Publish now, or schedule when scheduledFor (ISO 8601) is set. The call
 * itself comes from the Publish step, when the user clicks Publish /
 * Schedule on a video they just reviewed — that click IS the approval.
 * Scheduled posts are recorded in the store (approvedAt = now); the
 * provider publishes at the due time. Nothing here publishes without that
 * click.
 */
export async function POST(req: Request) {
  let body: {
    videoUrl?: unknown;
    caption?: unknown;
    accountId?: unknown;
    profileId?: unknown;
    scheduledFor?: unknown;
    timezone?: unknown;
    jobId?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const videoUrl = typeof body.videoUrl === "string" ? body.videoUrl.trim() : "";
  const caption = typeof body.caption === "string" ? body.caption.trim() : "";
  const accountId = typeof body.accountId === "string" ? body.accountId.trim() : "";
  const profileId = typeof body.profileId === "string" ? body.profileId.trim() : "";
  const scheduledFor =
    typeof body.scheduledFor === "string" && body.scheduledFor.trim()
      ? body.scheduledFor.trim()
      : undefined;
  const timezone =
    typeof body.timezone === "string" && body.timezone.trim()
      ? body.timezone.trim()
      : "Asia/Kolkata";
  const jobId = typeof body.jobId === "string" ? body.jobId : undefined;

  if (!videoUrl) return NextResponse.json({ error: "A video URL is required." }, { status: 400 });
  if (!accountId) {
    return NextResponse.json(
      { error: "No Instagram account connected. Connect Instagram first (step 6)." },
      { status: 400 }
    );
  }
  if (!profileId) {
    return NextResponse.json({ error: "No provider profile. Connect Instagram first (step 6)." }, { status: 400 });
  }
  if (scheduledFor) {
    const when = new Date(scheduledFor).getTime();
    if (Number.isNaN(when) || when <= Date.now()) {
      return NextResponse.json(
        { error: "scheduledFor must be a future date-time (ISO 8601)." },
        { status: 400 }
      );
    }
  }

  try {
    const result = await getSocialProvider().publishReel({
      accountId,
      videoUrl,
      caption,
      scheduledFor,
      timezone,
      idempotencyKey: `web-${accountId}-${Date.now()}`,
    });
    if (scheduledFor) {
      const record = await addScheduled({
        profileId,
        accountId,
        videoUrl,
        caption,
        scheduledFor,
        timezone,
        zernioPostId: result.postId,
        platformPostUrl: result.platformPostUrl,
        jobId,
      });
      return NextResponse.json({
        scheduleId: record.id,
        postId: result.postId,
        status: result.status,
        platformPostUrl: result.platformPostUrl,
        scheduledFor,
      });
    }
    return NextResponse.json({
      postId: result.postId,
      status: result.status,
      platformPostUrl: result.platformPostUrl,
    });
  } catch (e) {
    if (e instanceof SocialError) {
      return NextResponse.json({ error: e.message, hint: e.hint }, { status: e.status });
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Publish failed." },
      { status: 502 }
    );
  }
}
