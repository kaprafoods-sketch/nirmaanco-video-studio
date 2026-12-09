// Provider picker — one env var switches the Instagram provider.
// SOCIAL_PROVIDER=zernio (default). To swap later (e.g. Blotato, the
// cheapest verified paid fallback at $29/mo), implement SocialProvider and
// add a case here. No other code changes.

import type { SocialProvider } from "./types";
import { zernioProvider } from "./zernio";

export function getSocialProvider(): SocialProvider {
  const name = (process.env.SOCIAL_PROVIDER || "zernio").toLowerCase();
  if (name === "zernio") return zernioProvider;
  throw new Error(
    `Unknown SOCIAL_PROVIDER "${name}". Supported: zernio. ` +
      `Add the provider in lib/social/ and register it here.`
  );
}

export { zernioProvider };
export type { SocialProvider } from "./types";
export { SocialError } from "./types";
