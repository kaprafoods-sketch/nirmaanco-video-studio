import { NextResponse } from "next/server";
import { getSocialProvider, SocialError } from "@/lib/social";

export const runtime = "nodejs";

/**
 * POST /api/social/connect
 * Body: { profileId?: string }
 * Creates a Zernio profile for the end user when needed, then returns the
 * provider-hosted OAuth URL. The browser is sent there; the user approves
 * on Instagram; Zernio redirects to /api/social/callback with accountId.
 * No Meta developer app for us or the end user — the provider handles it.
 */
export async function POST(req: Request) {
  let body: { profileId?: unknown };
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const origin = new URL(req.url).origin;
  try {
    const provider = getSocialProvider();
    let profileId =
      typeof body.profileId === "string" && body.profileId.trim()
        ? body.profileId.trim()
        : "";
    if (!profileId) {
      const created = await provider.createProfile(
        `nirmaanco-video-studio-${Date.now().toString(36)}`
      );
      profileId = created.profileId;
    }
    const { authUrl } = await provider.getConnectUrl(
      profileId,
      `${origin}/api/social/callback`
    );
    return NextResponse.json({ profileId, authUrl });
  } catch (e) {
    if (e instanceof SocialError) {
      return NextResponse.json(
        { error: e.message, hint: e.hint },
        { status: e.status }
      );
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Connect failed." },
      { status: 502 }
    );
  }
}
