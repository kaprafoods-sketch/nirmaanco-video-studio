// Render engine: Remotion → MP4 (1080x1920, 30fps, no baked audio).
//
// Three paths, in order:
//   1. Remotion Lambda — if REMOTION_LAMBDA_FUNCTION_NAME is set (needs the
//      owner's AWS account; see `npm run lambda:deploy` and README).
//   2. Local renderMedia — needs a Chrome/Chromium executable on the
//      machine running the server (works in `npm run dev` and in
//      `npm run render`; auto-detects /opt/meta-chromium/chrome and
//      Playwright's headless shell).
//   3. Honest failure — Vercel serverless has no Chrome and a 10s function
//      limit, so a render CANNOT complete there. The job fails fast with a
//      clear message + the local command instead of hanging forever.
//
// No path is ever presented as working when it does not.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Script } from "./script";
import type { Theme } from "./themes";

const execFileAsync = promisify(execFile);

export class RenderError extends Error {
  hint: string;
  constructor(message: string, hint: string) {
    super(message);
    this.hint = hint;
  }
}

export const LOCAL_RENDER_HINT =
  "Serverless rendering is not available on this deployment (no Chrome, 10s function limit). " +
  "Render locally instead:\n" +
  "  git clone https://github.com/kaprafoods-sketch/nirmaanco-video-studio\n" +
  "  npm install && npm run render -- --script <your-script.json> --theme <theme-id> --out out/video.mp4\n" +
  "Or set up Remotion Lambda (needs your AWS account): npm run lambda:deploy — see README.";

const CHROME_CANDIDATES = [
  process.env.CHROME_EXECUTABLE_PATH || "",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  // NOTE: /opt/meta-chromium/chrome is deliberately LAST — on this VM it
  // refuses to launch ("Hatch WebGL domain policy is required").
  "/opt/meta-chromium/chrome",
];

const HEADLESS_SHELL_LAYOUTS = [
  ["chrome-linux", "headless_shell"],
  ["chrome-linux", "chrome-headless-shell"],
  ["chrome-headless-shell-linux64", "chrome-headless-shell"],
];

/** Chrome Remotion itself ships (node_modules/.remotion) — the version it tests against. */
function findRemotionShell(): string | undefined {
  const base = path.join(process.cwd(), "node_modules", ".remotion", "chrome-headless-shell");
  try {
    for (const ver of fs.readdirSync(base)) {
      const candidate = path.join(base, ver, "linux64", "chrome-headless-shell-linux64", "chrome-headless-shell");
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // not installed
  }
  return undefined;
}

async function findChromeExecutable(): Promise<string | undefined> {
  if (process.env.CHROME_EXECUTABLE_PATH && fs.existsSync(process.env.CHROME_EXECUTABLE_PATH)) {
    return process.env.CHROME_EXECUTABLE_PATH;
  }
  // 1. Remotion's own bundled headless shell — launches cleanly on this VM.
  const remotionShell = findRemotionShell();
  if (remotionShell) return remotionShell;
  // 2. Playwright's headless shell.
  const base = path.join(os.homedir(), ".cache", "ms-playwright");
  try {
    for (const dir of fs.readdirSync(base)) {
      if (!dir.startsWith("chromium_headless_shell-")) continue;
      for (const layout of HEADLESS_SHELL_LAYOUTS) {
        const candidate = path.join(base, dir, ...layout);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  } catch {
    // no playwright cache — ignore
  }
  for (const p of CHROME_CANDIDATES) {
    if (p && fs.existsSync(p)) return p;
  }
  try {
    const { stdout } = await execFileAsync("which", ["chromium", "google-chrome"]);
    const found = stdout.split("\n").map((s) => s.trim()).find(Boolean);
    if (found) return found;
  } catch {
    // not on PATH
  }
  return undefined;
}

export type RenderMode = "lambda" | "local" | "none";

export async function renderCapability(): Promise<{ mode: RenderMode; detail: string }> {
  if (process.env.REMOTION_LAMBDA_FUNCTION_NAME) {
    return { mode: "lambda", detail: `Remotion Lambda function ${process.env.REMOTION_LAMBDA_FUNCTION_NAME}` };
  }
  const chrome = await findChromeExecutable();
  if (chrome) return { mode: "local", detail: `Local Chrome at ${chrome}` };
  return { mode: "none", detail: "No Chrome executable found and no Lambda function configured." };
}

let bundlePromise: Promise<string> | null = null;

async function getBundle(): Promise<string> {
  if (!bundlePromise) {
    const { bundle } = await import("@remotion/bundler");
    bundlePromise = bundle({
      entryPoint: path.join(process.cwd(), "remotion", "index.ts"),
      outDir: path.join(os.tmpdir(), "nirmaanco-video-studio", "bundle"),
      onProgress: () => undefined,
    });
  }
  return bundlePromise;
}

export interface RenderInput {
  script: Script;
  theme: Theme;
  duration: number;
  outPath: string;
  onProgress?: (progress: number, message: string) => void;
}

export async function renderToFile(input: RenderInput): Promise<{ outPath: string; via: RenderMode }> {
  const { script, theme, duration, outPath, onProgress } = input;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  // Path 1: Remotion Lambda.
  if (process.env.REMOTION_LAMBDA_FUNCTION_NAME) {
    const region = process.env.REMOTION_LAMBDA_REGION || "us-east-1";
    const functionName = process.env.REMOTION_LAMBDA_FUNCTION_NAME;
    const { renderMediaOnLambda, downloadMedia } = await import("@remotion/lambda");
    onProgress?.(0.05, "Starting Remotion Lambda render…");
    const { renderId, bucketName } = await renderMediaOnLambda({
      region: region as never,
      functionName,
      serveUrl: await getBundle(),
      composition: "CartoonShort",
      inputProps: { script, theme, duration },
      codec: "h264",
      imageFormat: "jpeg",
    });
    onProgress?.(0.5, "Lambda render running…");
    await downloadMedia({
      region: region as never,
      bucketName,
      renderId,
      outPath,
      onProgress: ({ percent }) => onProgress?.(0.5 + percent * 0.5, "Downloading MP4…"),
    });
    return { outPath, via: "lambda" };
  }

  // Path 2: local renderMedia with a real Chrome.
  const chrome = await findChromeExecutable();
  if (!chrome) {
    throw new RenderError(
      "No Chrome/Chromium executable on this server, and no Remotion Lambda function is configured.",
      LOCAL_RENDER_HINT
    );
  }
  const { renderMedia, selectComposition } = await import("@remotion/renderer");
  onProgress?.(0.05, "Bundling Remotion site…");
  const serveUrl = await getBundle();
  onProgress?.(0.15, "Rendering frames…");
  const composition = await selectComposition({
    serveUrl,
    id: "CartoonShort",
    inputProps: { script, theme, duration },
  });
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: outPath,
    inputProps: { script, theme, duration },
    browserExecutable: chrome,
    onProgress: ({ progress }) => onProgress?.(0.15 + progress * 0.85, "Rendering frames…"),
  });
  return { outPath, via: "local" };
}

export function defaultOutPath(jobId: string): string {
  return path.join(os.tmpdir(), "nirmaanco-video-studio", "renders", `${jobId}.mp4`);
}

// ---------------------------------------------------------------------------
// Preview stills — Review step renders 2–3 frames (NOT the full video).
// ---------------------------------------------------------------------------

export interface StillFrame {
  /** label shown in the review step */
  label: string;
  /** frame number (30fps) */
  frame: number;
  /** time in seconds */
  atSeconds: number;
}

/** Frame 1, a mid-hook frame (1.5s), and an Answer-beat frame (13s). */
export function reviewFrames(duration: number): StillFrame[] {
  const frames: StillFrame[] = [
    { label: "Frame 1 — Opening", frame: 1, atSeconds: 0 },
    { label: "Mid-hook — 1.5s", frame: Math.round(1.5 * 30), atSeconds: 1.5 },
    { label: "Answer beat — 13s", frame: Math.round(13 * 30), atSeconds: 13 },
  ];
  return frames.filter((f) => f.atSeconds < duration);
}

export async function renderStillFrame(input: {
  script: Script;
  theme: Theme;
  frame: number;
  duration: number;
  outPath: string;
}): Promise<string> {
  const { script, theme, frame, duration, outPath } = input;
  const chrome = await findChromeExecutable();
  if (!chrome && !process.env.REMOTION_LAMBDA_FUNCTION_NAME) {
    throw new RenderError(
      "No Chrome/Chromium executable on this server, and no Remotion Lambda function is configured.",
      LOCAL_RENDER_HINT
    );
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const { renderStill } = await import("@remotion/renderer");
  const { selectComposition } = await import("@remotion/renderer");
  const serveUrl = await getBundle();
  const composition = await selectComposition({
    serveUrl,
    id: "CartoonShort",
    inputProps: { script, theme, duration },
  });
  await renderStill({
    composition,
    serveUrl,
    frame,
    output: outPath,
    inputProps: { script, theme, duration },
    imageFormat: "jpeg",
    ...(chrome ? { browserExecutable: chrome } : {}),
  });
  return outPath;
}

export function defaultStillPath(jobId: string, index: number): string {
  return path.join(os.tmpdir(), "nirmaanco-video-studio", "stills", `${jobId}-${index}.jpg`);
}
