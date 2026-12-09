import { NextResponse } from "next/server";
import { getSocialProvider, SocialError } from "@/lib/social";

export const runtime = "nodejs";

/**
 * GET  /api/social/comments?accountId=…&postId=…
 * POST /api/social/comments { accountId, postId, commentId?, message }
 * View comments on a published Reel and reply from inside the app.
 * Comment lists can lag new comments by up to ~10 minutes (provider cache).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const accountId = url.searchParams.get("accountId") ?? "";
  const postId = url.searchParams.get("postId") ?? undefined;
  if (!accountId) {
    return NextResponse.json({ error: "accountId is required." }, { status: 400 });
  }
  try {
    const comments = await getSocialProvider().listComments({ accountId, postId });
    return NextResponse.json({ comments });
  } catch (e) {
    if (e instanceof SocialError) {
      return NextResponse.json({ error: e.message, hint: e.hint }, { status: e.status });
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Could not load comments." },
      { status: 502 }
    );
  }
}

export async function POST(req: Request) {
  let body: { accountId?: unknown; postId?: unknown; commentId?: unknown; message?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const accountId = typeof body.accountId === "string" ? body.accountId.trim() : "";
  const postId = typeof body.postId === "string" ? body.postId.trim() : "";
  const commentId =
    typeof body.commentId === "string" && body.commentId.trim()
      ? body.commentId.trim()
      : undefined;
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!accountId || !postId) {
    return NextResponse.json({ error: "accountId and postId are required." }, { status: 400 });
  }
  if (!message) {
    return NextResponse.json({ error: "Write a reply first." }, { status: 400 });
  }
  try {
    await getSocialProvider().replyToComment({ accountId, postId, commentId, message });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof SocialError) {
      return NextResponse.json({ error: e.message, hint: e.hint }, { status: e.status });
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Reply failed." },
      { status: 502 }
    );
  }
}
