// Zernio provider — Instagram Reels publish + schedule + comments via API.
//
// Why Zernio: the only provider in our 2026-12-09 comparison whose genuinely
// free tier covers all three (Reels publish, scheduling, comments view+reply)
// via API. First 2 connected Instagram accounts free forever, no card,
// unlimited posts, every feature. Paid scale: $6/account/mo for accounts
// 3–10, $3 for 11–100, $1 for 101+. Full table + sources: README §Instagram.
//
// API version: v2 — base https://api.zernio.com/v2, same API key as v1.
// v1 is supported until 2027-03-07; new features ship only in v2 (verified
// live 2026-12-09 at https://docs.zernio.com/resources/migrations/migrating-from-v1).
// Confirmed v2 facts used here: POST /v2/posts takes `scheduledFor` (ISO
// 8601, strict `T` format) + `timezone`; PATCH /v2/posts/{id} moves a
// scheduled post; POST /v2/media/uploads starts a file upload;
// GET /v2/jobs/{jobId} reads long work; ids are `id` (not v1 `_id`); errors
// are one body { error: { code, message, requestId, ... } }.
// The connect + comments paths below are the v1 paths carried to the v2
// base (the migration guide says every v2 operation lists the v1 route it
// replaces under x-replaces-v1) — confirm them against the live v2 spec
// when the first API key is created; no key exists yet, so no live call
// has been made. If a path differs, fix it here only — the interface above
// does not change.

import {
  SocialError,
  type PublishInput,
  type PublishResult,
  type ScheduledPostSummary,
  type SocialComment,
  type SocialProvider,
} from "./types";

export const ZERNIO_BASE =
  process.env.ZERNIO_API_BASE?.replace(/\/$/, "") || "https://api.zernio.com/v2";

function apiKey(): string {
  const key = process.env.ZERNIO_API_KEY?.trim() || "";
  if (!key) {
    throw new SocialError(
      "Instagram publishing is not configured yet: ZERNIO_API_KEY is missing.",
      503,
      "Create a free Zernio account (first 2 Instagram accounts free, no card) at https://zernio.com, " +
        "create an API key (Dashboard → API Keys), and set ZERNIO_API_KEY on the server. " +
        "See README §Instagram for the exact setup steps."
    );
  }
  return key;
}

interface ZernioErrorBody {
  error?: { code?: string; message?: string; requestId?: string };
}

async function zernio<T>(
  path: string,
  init: RequestInit & { idempotencyKey?: string } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey()}`,
    "Content-Type": "application/json",
  };
  if (init.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
  let res: Response;
  try {
    res = await fetch(`${ZERNIO_BASE}${path}`, { ...init, headers });
  } catch (e) {
    throw new SocialError(
      `Could not reach Zernio: ${e instanceof Error ? e.message : "network error"}`,
      502
    );
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = (data as ZernioErrorBody | null)?.error;
    throw new SocialError(
      err?.message || `Zernio error (${res.status}).`,
      res.status,
      err?.requestId ? `Zernio request id: ${err.requestId}` : undefined
    );
  }
  return data as T;
}

interface ZernioPost {
  id?: string;
  _id?: string;
  platformPostUrl?: string;
  status?: string;
}

interface ZernioComment {
  id?: string;
  _id?: string;
  postId?: string;
  from?: { username?: string; name?: string };
  author?: string;
  text?: string;
  message?: string;
  createdAt?: string;
  canReply?: boolean;
  replies?: ZernioComment[];
}

function toComment(c: ZernioComment, postId?: string): SocialComment {
  return {
    id: c.id ?? c._id ?? "",
    postId: c.postId ?? postId,
    author: c.from?.username ?? c.from?.name ?? c.author ?? "",
    text: c.text ?? c.message ?? "",
    createdAt: c.createdAt,
    canReply: c.canReply,
    replies: Array.isArray(c.replies) ? c.replies.map((r) => toComment(r, postId)) : undefined,
  };
}

export const zernioProvider: SocialProvider = {
  name: "zernio",

  async createProfile(name: string) {
    const data = await zernio<{ id?: string; _id?: string }>("/profiles", {
      method: "POST",
      body: JSON.stringify({ name }),
      idempotencyKey: `profile-${Date.now()}`,
    });
    const profileId = data.id ?? data._id;
    if (!profileId) throw new SocialError("Zernio did not return a profile id.", 502);
    return { profileId };
  },

  async getConnectUrl(profileId: string, redirectUrl: string) {
    const qs = new URLSearchParams({
      profileId,
      redirect_url: redirectUrl,
      scopes: "posting,analytics,comments,messaging",
      welcome: "true",
    });
    const data = await zernio<{ authUrl?: string; url?: string }>(
      `/connect/instagram?${qs.toString()}`,
      { method: "GET" }
    );
    const authUrl = data.authUrl ?? data.url;
    if (!authUrl) {
      throw new SocialError("Zernio did not return a connect URL.", 502);
    }
    return { authUrl };
  },

  async publishReel(input: PublishInput): Promise<PublishResult> {
    if (!/^https:\/\//.test(input.videoUrl)) {
      throw new SocialError(
        "Zernio needs a public https URL for the video — it fetches the MP4 itself.",
        400,
        "Host the rendered MP4 somewhere public (e.g. upload it, or serve it from a public URL), then paste that URL here."
      );
    }
    const body: Record<string, unknown> = {
      content: input.caption,
      platforms: [{ platform: "instagram", accountId: input.accountId }],
      mediaItems: [{ url: input.videoUrl, type: "video" }],
    };
    if (input.scheduledFor) {
      body.scheduledFor = input.scheduledFor;
      if (input.timezone) body.timezone = input.timezone;
    } else {
      body.publishNow = true;
    }
    const data = await zernio<ZernioPost>("/posts", {
      method: "POST",
      body: JSON.stringify(body),
      idempotencyKey:
        input.idempotencyKey ?? `post-${input.accountId}-${Date.now()}`,
    });
    const postId = data.id ?? data._id;
    if (!postId) throw new SocialError("Zernio did not return a post id.", 502);
    return {
      postId,
      platformPostUrl: data.platformPostUrl,
      status: input.scheduledFor ? "scheduled" : "published",
    };
  },

  async getPost(postId: string) {
    const data = await zernio<ZernioPost>(`/posts/${encodeURIComponent(postId)}`, {
      method: "GET",
    });
    return { status: data.status ?? "unknown", platformPostUrl: data.platformPostUrl };
  },

  async cancelPost(postId: string) {
    await zernio(`/posts/${encodeURIComponent(postId)}`, { method: "DELETE" });
  },

  async listComments({ accountId, postId }: { accountId: string; postId?: string }) {
    if (postId) {
      const data = await zernio<{ comments?: ZernioComment[] } | ZernioComment[]>(
        `/inbox/comments/${encodeURIComponent(postId)}?accountId=${encodeURIComponent(accountId)}`,
        { method: "GET" }
      );
      const list = Array.isArray(data) ? data : data.comments ?? [];
      return list.map((c) => toComment(c, postId));
    }
    const data = await zernio<{ comments?: ZernioComment[] } | ZernioComment[]>(
      `/inbox/comments?accountId=${encodeURIComponent(accountId)}`,
      { method: "GET" }
    );
    const list = Array.isArray(data) ? data : data.comments ?? [];
    return list.map((c) => toComment(c));
  },

  async replyToComment({ accountId, postId, commentId, message }) {
    const body: Record<string, unknown> = { accountId, message };
    if (commentId) body.commentId = commentId;
    await zernio(`/inbox/comments/${encodeURIComponent(postId)}`, {
      method: "POST",
      body: JSON.stringify(body),
      idempotencyKey: `reply-${postId}-${Date.now()}`,
    });
    return { ok: true };
  },

  async listScheduled(profileId: string): Promise<ScheduledPostSummary[]> {
    const data = await zernio<{ posts?: ZernioPost[] } | ZernioPost[]>(
      `/posts?profileId=${encodeURIComponent(profileId)}&status=scheduled&limit=50`,
      { method: "GET" }
    );
    const list = Array.isArray(data) ? data : data.posts ?? [];
    return list.map((p) => ({
      id: p.id ?? p._id ?? "",
      status: p.status ?? "scheduled",
      platformPostUrl: p.platformPostUrl,
    }));
  },
};
