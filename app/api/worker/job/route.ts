import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { put, list } from "@vercel/blob";
import {
  blobConfigured,
  getBlobJob,
  putBlobJob,
  removeFromQueue,
  type BlobJob,
} from "@/lib/blob-jobs";

export const runtime = "nodejs";

/**
 * POST /api/worker/job — the VM render worker's only write path.
 *
 * The worker cannot hold the Blob token (it is not retrievable from the
 * Vercel API), so it reports back through here and this route does the
 * Blob writes with the server's own token.
 *
 * Auth: WORKER_SECRET env var (set via the Vercel API, shared with the
 * worker's local .env only). Send `Authorization: Bearer <secret>` or the
 * `x-worker-secret` header. No secret configured = the route refuses
 * everything (fail closed).
 *
 * Body (JSON, except `complete` which is multipart):
 *   { action: "claim", jobId }            → job must be "queued" (or a stale
 *                                            "rendering" claim > 30 min old);
 *                                            marks it rendering, removes it
 *                                            from the queue, returns the job.
 *   { action: "fail", jobId, error }      → marks the job failed with a reason.
 *   complete (multipart: jobId + file)    → stores the MP4 in Blob as
 *                                            renders/<id>.mp4, marks the job
 *                                            ready with its public URL.
 *
 * A job id that does not exist in Blob is a 404, never a new job — the
 * worker cannot invent jobs through this route.
 */

const MAX_MP4_BYTES = 50 * 1024 * 1024; // renders are ~2 MB; 50 MB is a hard sanity cap
const STALE_CLAIM_MS = 30 * 60 * 1000; // a "rendering" claim older than this can be re-claimed

function timingSafeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function checkWorkerAuth(req: Request): NextResponse | null {
  const secret = (process.env.WORKER_SECRET || "").trim();
  if (!secret) {
    return NextResponse.json(
      { error: "Worker route is not configured (WORKER_SECRET is unset)." },
      { status: 503 }
    );
  }
  const header = req.headers.get("authorization") || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const alt = (req.headers.get("x-worker-secret") || "").trim();
  if ((bearer && timingSafeEqual(bearer, secret)) || (alt && timingSafeEqual(alt, secret))) {
    return null;
  }
  return NextResponse.json({ error: "Unauthorized: bad worker secret." }, { status: 401 });
}

function validJobId(id: unknown): id is string {
  return typeof id === "string" && /^[A-Za-z0-9-]{4,64}$/.test(id);
}

async function handlePost(req: Request) {
  const unauthorized = checkWorkerAuth(req);
  if (unauthorized) return unauthorized;
  if (!blobConfigured()) {
    return NextResponse.json(
      { error: "Blob queue is not configured (BLOB_READ_WRITE_TOKEN / BLOB_PUBLIC_URL)." },
      { status: 503 }
    );
  }

  const contentType = req.headers.get("content-type") || "";

  // --- complete: multipart upload of the finished MP4 ---
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const jobId = form.get("jobId");
    const file = form.get("file");
    if (!validJobId(jobId)) {
      return NextResponse.json({ error: "Bad or missing jobId." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing MP4 file field." }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_MP4_BYTES) {
      return NextResponse.json(
        { error: `MP4 must be 1 byte – 50 MB; got ${file.size} bytes.` },
        { status: 400 }
      );
    }
    const job = await getBlobJob(jobId);
    if (!job) {
      return NextResponse.json({ error: `Unknown job id "${jobId}".` }, { status: 404 });
    }
    // No "must be rendering" gate here, deliberately. The Blob CDN can
    // serve a stale job record for minutes after the claim overwrote it
    // (observed 2026-12-09: complete read the pre-claim "queued" and
    // refused real work with a 409, even though the claim had succeeded).
    // The route is secret-authenticated and the worker only ever completes
    // a job it claimed, so existence is the check that matters. The ready
    // write below overwrites every mutable field (status, progress,
    // message, downloadUrl); the fields carried over from the read
    // (script, theme, duration, via, createdAt) never change after enqueue.
    const bytes = Buffer.from(await file.arrayBuffer());
    const stored = await put(`renders/${jobId}.mp4`, bytes, {
      access: "public",
      contentType: "video/mp4",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    const done: BlobJob = {
      ...job,
      status: "ready",
      progress: 1,
      message: "Your video is ready — 1080×1920, 30fps, no baked audio.",
      downloadUrl: stored.url,
    };
    await putBlobJob(done);
    return NextResponse.json({ ok: true, jobId, status: "ready", downloadUrl: stored.url });
  }

  // --- claim / fail: JSON ---
  let body: { action?: unknown; jobId?: unknown; error?: unknown; prefix?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }
  // list: diagnostic + worker fallback discovery. Returns the real blob
  // pathnames in the store (no jobId needed). Advanced op — do not poll it.
  if (body.action === "list") {
    const found = await list({ prefix: typeof body.prefix === "string" ? body.prefix : "" });
    return NextResponse.json({
      ok: true,
      blobs: found.blobs.map((b) => ({ pathname: b.pathname, size: b.size, url: b.url })),
    });
  }
  // dequeue: drop one id from the queue index (stale-entry cleanup).
  // The worker calls this when a claim is refused because the job is
  // already in a terminal state (ready/failed) — the entry is dead and
  // would otherwise be retried on every poll.
  if (body.action === "dequeue") {
    if (!validJobId(body.jobId)) {
      return NextResponse.json({ error: "Bad or missing jobId." }, { status: 400 });
    }
    const removed = await removeFromQueue(body.jobId as string);
    return NextResponse.json({ ok: true, jobId: body.jobId, dequeued: removed });
  }
  if (!validJobId(body.jobId)) {
    return NextResponse.json({ error: "Bad or missing jobId." }, { status: 400 });
  }
  const jobId = body.jobId as string;

  const job = await getBlobJob(jobId);
  if (!job) {
    return NextResponse.json({ error: `Unknown job id "${jobId}".` }, { status: 404 });
  }

  if (body.action === "claim") {
    const stale =
      job.status === "rendering" &&
      job.claimedAt !== undefined &&
      Date.now() - job.claimedAt > STALE_CLAIM_MS;
    if (job.status !== "queued" && !stale) {
      return NextResponse.json(
        { error: `Job is ${job.status}, not queued — nothing to claim.` },
        { status: 409 }
      );
    }
    const claimed: BlobJob = {
      ...job,
      status: "rendering",
      progress: 0.05,
      message: "Rendering on the worker…",
      claimedAt: Date.now(),
    };
    await putBlobJob(claimed);
    await removeFromQueue(jobId);
    return NextResponse.json({ ok: true, job: claimed });
  }

  if (body.action === "fail") {
    const reason =
      typeof body.error === "string" && body.error.trim()
        ? body.error.trim().slice(0, 500)
        : "Render failed on the worker.";
    const failed: BlobJob = {
      ...job,
      status: "failed",
      message: "Render failed.",
      error: reason,
    };
    await putBlobJob(failed);
    await removeFromQueue(jobId);
    return NextResponse.json({ ok: true, jobId, status: "failed" });
  }

  return NextResponse.json(
    { error: 'Unknown action. Use "claim", "fail", or multipart "complete".' },
    { status: 400 }
  );
}

export async function POST(req: Request) {
  try {
    return await handlePost(req);
  } catch (err) {
    // The worker needs the real reason, not an empty 500. This route is
    // secret-authenticated and only ever talks to our own worker, so
    // returning the message is safe.
    console.error("[worker/job] POST failed:", err);
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Worker route failed: ${msg.slice(0, 500)}` },
      { status: 500 }
    );
  }
}
