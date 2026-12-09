// Scheduled-post store — the app's own record of what was scheduled to
// Instagram, who approved it, and what happened.
//
// APPROVAL GATE: a schedule is only ever created from the Publish step,
// when the user clicks "Schedule" on a video they just reviewed. That click
// IS the approval — nothing is ever published or scheduled without it, and
// the store records approvedAt. Zernio itself does the publishing at the
// due time (scheduledFor); this store is the audit trail + list UI.
//
// STORAGE: a JSON file (data/scheduled-posts.json) when the filesystem is
// writable (local dev / one-machine deploys), with an in-memory fallback
// when it is not (Vercel serverless — same honest limit as lib/jobs.ts:
// serverless invocations do not share state, so treat the list as
// best-effort there and the Zernio dashboard as the source of truth).

import { promises as fs } from "fs";
import path from "path";

export type ScheduleStatus = "scheduled" | "published" | "failed" | "cancelled";

export interface ScheduledRecord {
  id: string;
  profileId: string;
  accountId: string;
  videoUrl: string;
  caption: string;
  scheduledFor: string;
  timezone: string;
  status: ScheduleStatus;
  zernioPostId?: string;
  platformPostUrl?: string;
  /** the render job this video came from, when rendered in this app */
  jobId?: string;
  /** the click on "Schedule" — approval is never implicit */
  approvedAt: string;
  createdAt: string;
  error?: string;
}

const FILE = path.join(process.cwd(), "data", "scheduled-posts.json");

let memory: ScheduledRecord[] | null = null;
let fileUsable: boolean | null = null;

async function load(): Promise<ScheduledRecord[]> {
  if (memory) return memory;
  if (fileUsable === false) return (memory = []);
  try {
    const raw = await fs.readFile(FILE, "utf8");
    memory = JSON.parse(raw) as ScheduledRecord[];
    fileUsable = true;
    return memory;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") {
      fileUsable = true;
      return (memory = []);
    }
    // Unwritable / serverless — in-memory only for this invocation.
    fileUsable = false;
    return (memory = []);
  }
}

async function save(): Promise<void> {
  if (fileUsable === false || !memory) return;
  try {
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(memory, null, 2), "utf8");
  } catch {
    fileUsable = false;
  }
}

export async function listScheduled(profileId?: string): Promise<ScheduledRecord[]> {
  const all = await load();
  const rows = profileId ? all.filter((r) => r.profileId === profileId) : all;
  return [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getScheduled(id: string): Promise<ScheduledRecord | undefined> {
  const all = await load();
  return all.find((r) => r.id === id);
}

export async function addScheduled(
  rec: Omit<ScheduledRecord, "id" | "createdAt" | "approvedAt" | "status"> & {
    status?: ScheduleStatus;
  }
): Promise<ScheduledRecord> {
  const all = await load();
  const now = new Date().toISOString();
  const row: ScheduledRecord = {
    ...rec,
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    status: rec.status ?? "scheduled",
    approvedAt: now,
    createdAt: now,
  };
  all.push(row);
  await save();
  return row;
}

export async function updateScheduled(
  id: string,
  patch: Partial<ScheduledRecord>
): Promise<ScheduledRecord | undefined> {
  const all = await load();
  const row = all.find((r) => r.id === id);
  if (!row) return undefined;
  Object.assign(row, patch);
  await save();
  return row;
}

/** Due (or past-due) schedules that still need a status check. */
export async function dueScheduled(now = new Date()): Promise<ScheduledRecord[]> {
  const all = await load();
  return all.filter(
    (r) => r.status === "scheduled" && new Date(r.scheduledFor).getTime() <= now.getTime()
  );
}
