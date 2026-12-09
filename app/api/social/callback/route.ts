import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * GET /api/social/callback
 * Zernio redirects the end user's browser here after Instagram connect,
 * with ?connected=...&profileId=...&accountId=...&username=...
 * We redirect straight back to the studio with those values in the query —
 * the home page saves them to localStorage (profile + account ids only;
 * no tokens ever touch the browser).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const connected = url.searchParams.get("connected");
  const profileId = url.searchParams.get("profileId") ?? "";
  const accountId = url.searchParams.get("accountId") ?? "";
  const username = url.searchParams.get("username") ?? "";
  const home = new URL("/", origin);
  if (!connected || connected === "false" || !accountId) {
    home.searchParams.set("instagram", "failed");
    return NextResponse.redirect(home);
  }
  home.searchParams.set("instagram", "connected");
  home.searchParams.set("profileId", profileId);
  home.searchParams.set("accountId", accountId);
  if (username) home.searchParams.set("username", username);
  return NextResponse.redirect(home);
}
