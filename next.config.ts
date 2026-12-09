import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Remotion's renderer/bundler run in Node API routes; keep them out of
  // the client bundle.
  serverExternalPackages: ["@remotion/renderer", "@remotion/bundler", "@remotion/lambda"],
};

export default nextConfig;
