import { NextResponse } from "next/server";
import { dueScheduled, updateScheduled } from "@/lib/schedule-store";
import { getSocialProvider } from "@/lib/social";

export const runtime = "nodejs";

/**
 * GET/POST /api/social/publish-due
 * Status sync for scheduled posts whose due time has passed: ask the
 * provider for each post's live status and mark it published / failed in
 * our store. The provider (Zernio) does the actual publishing at the due
 * time via scheduledFor — this endpoint only keeps our record honest.
 *
 * Wired to Vercel Cron (vercel.json, once daily on Hobby) and callable by
 * any cron. When CRON_SECRET is set, the request must carry
 * `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends this
 * automatically). When it is not set, the endpoint is open — set it in
 * production.
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const auth = req.headers.get("authorization") ?? "";
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
  }
  const due = await dueScheduled();
  const provider = getSocialProvider();
  const results: { id: string; status: string }[] = [];
  for (const row of due) {
    if (!row.zernioPostId) {
      await updateScheduled(row.id, { status: "failed", error: "No provider post id recorded." });
      results.push({ id: row.id, status: "failed" });
      continue;
    }
    try {
      const post = await provider.getPost(row.zernioPostId);
      const published = /publish/i.test(post.status) || Boolean(post.platformPostUrl);
      await updateScheduled(row.id, {
        status: published ? "published" : "scheduled",
        platformPostUrl: post.platformPostUrl ?? row.platformPostUrl,
      });
      results.push({ id: row.id, status: published ? "published" : "scheduled" });
    } catch (e) {
      await updateScheduled(row.id, {
        status: "failed",
        error: e instanceof Error ? e.message : "Status check failed.",
      });
      results.push({ id: row.id, status: "failed" });
    }
  }
  return NextResponse.json({ checked: due.length, results });
}

export async function GET(req: Request) {
  return POST(req);
}
