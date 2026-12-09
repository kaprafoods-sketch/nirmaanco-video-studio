// Provider interface for Instagram publishing.
//
// The app talks to Instagram ONLY through a third-party provider — never a
// direct Meta Graph API integration (Jatin: no Meta developer app / app
// review hassle). The provider is swappable: implement this interface and
// point SOCIAL_PROVIDER at it. See lib/social/zernio.ts (current provider)
// and README §Instagram for the price comparison that picked it.

export interface PublishInput {
  accountId: string;
  /** Public https URL of the rendered MP4 — the provider fetches it. */
  videoUrl: string;
  caption: string;
  /** ISO 8601. When set, the post is scheduled instead of published now. */
  scheduledFor?: string;
  /** IANA timezone for scheduledFor without an offset, e.g. "Asia/Kolkata". */
  timezone?: string;
  /** One per logical post — retries with the same key replay the first answer. */
  idempotencyKey?: string;
}

export type PublishStatus = "published" | "scheduled" | "queued";

export interface PublishResult {
  postId: string;
  platformPostUrl?: string;
  status: PublishStatus;
}

export interface SocialComment {
  id: string;
  postId?: string;
  author?: string;
  text: string;
  createdAt?: string;
  canReply?: boolean;
  replies?: SocialComment[];
}

export interface ScheduledPostSummary {
  id: string;
  status: string;
  scheduledFor?: string;
  platformPostUrl?: string;
  caption?: string;
}

export interface SocialProvider {
  name: string;
  /** Create one profile per end user (a profile = one customer/brand). */
  createProfile(name: string): Promise<{ profileId: string }>;
  /** Provider-hosted OAuth URL the end user's browser is sent to. */
  getConnectUrl(profileId: string, redirectUrl: string): Promise<{ authUrl: string }>;
  /** Publish now, or schedule when scheduledFor is set. */
  publishReel(input: PublishInput): Promise<PublishResult>;
  /** Read a post back (status / live URL). */
  getPost(postId: string): Promise<{ status: string; platformPostUrl?: string }>;
  /** Cancel / delete a scheduled post that has not gone out yet. */
  cancelPost(postId: string): Promise<void>;
  /** Comments on one post, or across the profile when postId is omitted. */
  listComments(input: { accountId: string; postId?: string }): Promise<SocialComment[]>;
  /** Reply to a comment (commentId) or leave a top-level comment (no commentId). */
  replyToComment(input: {
    accountId: string;
    postId: string;
    commentId?: string;
    message: string;
  }): Promise<{ ok: boolean }>;
  /** Scheduled posts held by the provider for this profile. */
  listScheduled(profileId: string): Promise<ScheduledPostSummary[]>;
}

/** Thrown when the provider is not configured (no key) or refuses a call. */
export class SocialError extends Error {
  status: number;
  hint?: string;
  constructor(message: string, status = 502, hint?: string) {
    super(message);
    this.name = "SocialError";
    this.status = status;
    this.hint = hint;
  }
}
