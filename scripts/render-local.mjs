#!/usr/bin/env node
/**
 * Local MP4 render — the render path that always works.
 *
 * Usage:
 *   npm run render -- --script samples/train-x.json --theme flat-2d --duration 30 --out out/train-x.mp4
 *
 * Reads a script JSON (same shape the app generates), a theme id from
 * templates/themes.json, bundles the Remotion site and renders
 * 1080x1920 @ 30fps with word-by-word captions, no baked audio.
 * Needs a Chrome/Chromium executable (auto-detected, or CHROME_EXECUTABLE_PATH).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1 || i + 1 >= process.argv.length) return fallback;
  return process.argv[i + 1];
}

const scriptPath = arg("script", "samples/train-x.json");
const themeId = arg("theme", "flat-2d");
const duration = Number(arg("duration", "30"));
const out = path.resolve(arg("out", "out/video.mp4"));

const script = JSON.parse(fs.readFileSync(path.resolve(root, scriptPath), "utf-8"));
const themes = JSON.parse(fs.readFileSync(path.join(root, "templates", "themes.json"), "utf-8"));
const theme = themes.find((t) => t.id === themeId);
if (!theme) {
  console.error(`Unknown theme "${themeId}". Available: ${themes.map((t) => t.id).join(", ")}`);
  process.exit(1);
}
if (!Array.isArray(script.beats) || script.beats.length !== 5) {
  console.error("Script JSON needs exactly 5 beats (opening/build/reaction/answer/end).");
  process.exit(1);
}

function findChrome() {
  if (process.env.CHROME_EXECUTABLE_PATH && fs.existsSync(process.env.CHROME_EXECUTABLE_PATH)) {
    return process.env.CHROME_EXECUTABLE_PATH;
  }
  // 1. Remotion's own bundled headless shell — launches cleanly on this VM.
  const remotionBase = path.join(root, "node_modules", ".remotion", "chrome-headless-shell");
  try {
    for (const ver of fs.readdirSync(remotionBase)) {
      const c = path.join(remotionBase, ver, "linux64", "chrome-headless-shell-linux64", "chrome-headless-shell");
      if (fs.existsSync(c)) return c;
    }
  } catch { /* not installed */ }
  // 2. Playwright's headless shell.
  // NOTE: /opt/meta-chromium/chrome is deliberately LAST — on this VM it
  // refuses to launch ("Hatch WebGL domain policy is required").
  const base = path.join(os.homedir(), ".cache", "ms-playwright");
  const layouts = [
    ["chrome-linux", "headless_shell"],
    ["chrome-linux", "chrome-headless-shell"],
    ["chrome-headless-shell-linux64", "chrome-headless-shell"],
  ];
  try {
    for (const dir of fs.readdirSync(base)) {
      if (!dir.startsWith("chromium_headless_shell-")) continue;
      for (const layout of layouts) {
        const c = path.join(base, dir, ...layout);
        if (fs.existsSync(c)) return c;
      }
    }
  } catch { /* no playwright cache */ }
  const candidates = [
    process.env.CHROME_EXECUTABLE_PATH || "",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/opt/meta-chromium/chrome",
  ];
  for (const p of candidates) if (p && fs.existsSync(p)) return p;
  return undefined;
}

const chrome = findChrome();
if (!chrome) {
  console.error("No Chrome/Chromium found. Set CHROME_EXECUTABLE_PATH and retry.");
  process.exit(1);
}
console.log(`Chrome: ${chrome}`);
console.log(`Theme: ${theme.name} | Duration: ${duration}s | Out: ${out}`);

const { bundle } = await import("@remotion/bundler");
const { renderMedia, selectComposition } = await import("@remotion/renderer");

console.log("Bundling Remotion site…");
const serveUrl = await bundle({
  entryPoint: path.join(root, "remotion", "index.ts"),
  outDir: path.join(os.tmpdir(), "nirmaanco-video-studio", "bundle"),
  onProgress: () => undefined,
});

fs.mkdirSync(path.dirname(out), { recursive: true });
console.log("Resolving composition…");
const composition = await selectComposition({
  serveUrl,
  id: "CartoonShort",
  inputProps: { script, theme, duration },
});
console.log("Rendering frames…");
await renderMedia({
  composition,
  serveUrl,
  codec: "h264",
  outputLocation: out,
  inputProps: { script, theme, duration },
  // NOTE: pass the Chrome path as top-level `browserExecutable`. The older
  // `chromiumOptions.executablePath` form is ignored by renderMedia() when
  // the composition is given as a string id, and Remotion then spins
  // forever trying to resolve/download a browser instead of rendering
  // (observed 2026-12-09: 8+ min at 98% CPU, no Chrome process, no frames).
  browserExecutable: chrome,
  onProgress: ({ progress }) => {
    process.stdout.write(`\r${Math.round(progress * 100)}%`);
  },
});
console.log(`\nDone: ${out} (${(fs.statSync(out).size / 1024 / 1024).toFixed(2)} MB)`);
