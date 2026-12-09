// In-memory render job store.
//
// HONEST LIMIT: this Map lives in one server process. It works fully when
// the app runs on one machine (`npm run dev` / local render). On Vercel
// serverless each invocation is isolated, so a job created in one request is
// NOT visible to a later polling request — and Vercel cannot run the render
// anyway (no Chrome, 10s function limit). See lib/render.ts and README.

import type { Script } from "./script";
import type { Theme } from "./themes";

export type JobStatus = "queued" | "rendering" | "ready" | "failed";

export interface Job {
  id: string;
  status: JobStatus;
  progress: number; // 0..1
  message: string;
  error?: string;
  /** human-readable next step when a render cannot run here */
  hint?: string;
  outputPath?: string;
  /** public download URL once ready (Blob store for worker jobs) */
  downloadUrl?: string;
  /** where the render runs: local Chrome, Lambda, or the VM worker */
  via?: "local" | "lambda" | "worker";
  /** when the worker claimed the job (ms epoch) — stale-claim recovery */
  claimedAt?: number;
  createdAt: number;
  script: Script;
  theme: Theme;
  duration: number;
}

const jobs = new Map<string, Job>();

export function createJob(script: Script, theme: Theme, duration: number): Job {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const job: Job = {
    id,
    status: "queued",
    progress: 0,
    message: "Render queued.",
    createdAt: Date.now(),
    script,
    theme,
    duration,
  };
  jobs.set(id, job);
  return job;
}

export function getJob(id: string): Job | undefined {
  return jobs.get(id);
}

export function updateJob(id: string, patch: Partial<Job>): void {
  const job = jobs.get(id);
  if (job) jobs.set(id, { ...job, ...patch });
}

/** Public shape sent to the browser — never leaks server paths. */
export function publicJob(job: Job) {
  return {
    id: job.id,
    status: job.status,
    progress: job.progress,
    message: job.message,
    error: job.error,
    hint: job.hint,
    downloadUrl: job.downloadUrl,
    via: job.via,
    createdAt: job.createdAt,
  };
}
