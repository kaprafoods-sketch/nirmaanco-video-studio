// Durable render-job store on Vercel Blob (public store `nvs-render-queue`).
//
// Why Blob: on Vercel serverless the in-memory job map (lib/jobs.ts) lives
// in one invocation only, so a job created by POST /api/render is invisible
// to the next poll — and Vercel cannot render anyway (no Chrome, 10s limit).
// Blob is the one durable store creatable with the Vercel API token alone
// (KV has no API create path — dashboard only). The VM render worker reads
// the queue from the store's public URL and reports back through
// POST /api/worker/job, so no Blob token ever lives on the VM.
//
// Honest limits (Blob Hobby: 10,000 simple ops + 2,000 advanced ops/month,
// no billing — Blob stops until the next 30 days when exceeded):
//   - The worker polls queue.json every 5 minutes: ~8,600 simple ops/month.
//   - The browser polls GET /api/jobs/[id] every 30s while a worker job is
//     queued: ~12 simple ops per render. Capacity is roughly 100 renders a
//     month at those rates. If usage grows, move the queue to Vercel KV
//     (dashboard: Storage → Create Database → KV; 30,000 commands/month)
//     and poll every 2 minutes instead.
//   - queue.json is read-modify-written on enqueue, so two simultaneous
//     enqueues can drop one job from the index (the job JSON itself is
//     still written). Volume is tiny; accepted for v1.
//   - Job JSONs live at unguessable random ids and hold only the script,
//     theme and duration — no keys, no personal data. MP4s are public
//     download links by design.

import { put, get } from "@vercel/blob";
import type { Job } from "./jobs";

/** Public base URL of the Blob store, e.g. https://store_xxx.public.blob.vercel-storage.com */
export const BLOB_PUBLIC_URL = (process.env.BLOB_PUBLIC_URL || "").replace(/\/$/, "");

/** A Blob-backed job: the in-memory shape plus the worker fields. */
export interface BlobJob extends Job {
  downloadUrl?: string;
  via?: "local" | "lambda" | "worker";
  claimedAt?: number;
}

export function blobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN && BLOB_PUBLIC_URL);
}

const QUEUE_PATH = "queue.json";

function jobPath(id: string): string {
  return `jobs/${id}.json`;
}

function jobUrl(id: string): string {
  return `${BLOB_PUBLIC_URL}/${jobPath(id)}`;
}

/** Write (or overwrite) one job record. Advanced op. */
export async function putBlobJob(job: BlobJob): Promise<void> {
  await put(jobPath(job.id), JSON.stringify(job), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    // Job state changes (queued → rendering → ready). The Blob CDN caches
    // plain GETs for up to a month by default, so cap it at 60s — otherwise
    // a status poll can read a stale state forever. Server-side reads also
    // cache-bust (see getBlobJob); this covers everyone else.
    cacheControlMaxAge: 60,
  });
}

/**
 * Read one job record straight from origin storage.
 *
 * Plain public-URL fetches are CDN-cached (the edge ignores `?v=` cache
 * busting and honours the blob's Cache-Control, which defaulted to a
 * month). That made claim/complete read stale state — e.g. complete saw
 * the pre-claim "queued" and refused real work with a 409 (2026-12-09).
 * `get()` fetches with the Blob token (auth) and `useCache: false`, which
 * the SDK documents as fetching directly from origin. Do NOT append
 * `?cache=0` to a public blob URL — the edge rejects it with HTTP 400
 * (observed 2026-12-09); that param is only for private blobs.
 */
async function readBlobJson<T>(pathname: string): Promise<T | null> {
  if (!BLOB_PUBLIC_URL) return null;
  try {
    const result = await get(pathname, { access: "public", useCache: false });
    if (!result || !result.stream) return null;
    return JSON.parse(await new Response(result.stream).text()) as T;
  } catch {
    return null;
  }
}

/** Read one job record via its public URL. Simple op (cache miss). */
export async function getBlobJob(id: string): Promise<BlobJob | null> {
  return readBlobJson<BlobJob>(jobPath(id));
}

/** The pending-job index the worker polls. Simple op (cache miss). */
export async function readQueue(): Promise<{ pending: string[]; updatedAt: number }> {
  const q = await readBlobJson<{ pending?: unknown; updatedAt?: unknown }>(QUEUE_PATH);
  if (!q) return { pending: [], updatedAt: 0 };
  const pending = Array.isArray(q.pending)
    ? q.pending.filter((x): x is string => typeof x === "string")
    : [];
  return { pending, updatedAt: typeof q.updatedAt === "number" ? q.updatedAt : 0 };
}

async function writeQueue(pending: string[]): Promise<void> {
  await put(QUEUE_PATH, JSON.stringify({ pending, updatedAt: Date.now() }), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60, // same staleness reason as putBlobJob
  });
}

/** Store the job record and append its id to the worker's queue. */
export async function enqueueBlobJob(job: BlobJob): Promise<void> {
  await putBlobJob(job);
  const q = await readQueue();
  if (!q.pending.includes(job.id)) q.pending.push(job.id);
  await writeQueue(q.pending);
}

/** Remove one id from the worker's queue (after a successful claim). */
export async function removeFromQueue(id: string): Promise<boolean> {
  // Blob reads can lag a fresh write by seconds, so a first read that does
  // not include the id is not proof it is gone — retry a few times before
  // giving up (observed 2026-12-09: a claim's removal was skipped because
  // the read returned the pre-enqueue empty queue, leaving a dead entry
  // that the worker then retried on every poll).
  for (let attempt = 0; attempt < 4; attempt++) {
    const q = await readQueue();
    if (q.pending.includes(id)) {
      await writeQueue(q.pending.filter((p) => p !== id));
      return true;
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}
