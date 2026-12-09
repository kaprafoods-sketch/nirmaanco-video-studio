// 6 starter cartoon themes. A theme is a pure look: palette + pattern +
// motion feel. The script never changes when the theme changes.

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  /** page background */
  bg: string;
  /** second background tone (gradient) */
  bg2: string;
  /** main text / outline colour */
  ink: string;
  /** primary accent */
  accent: string;
  /** secondary accent */
  accent2: string;
  /** character body colour */
  character: string;
  /** caption bar background */
  captionBg: string;
  /** caption text colour */
  captionText: string;
  /** background pattern */
  pattern: "dots" | "stripes" | "grid" | "none";
  /** how bouncy the motion feels (0 = calm, 1 = very bouncy) */
  bounce: number;
}

export const THEMES: Theme[] = [
  {
    id: "flat-2d",
    name: "2D Flat",
    tagline: "Bold shapes, bright colours — the classic cartoon look.",
    bg: "#FFF3E0",
    bg2: "#FFE0B2",
    ink: "#111111",
    accent: "#FF3300",
    accent2: "#FFB020",
    character: "#FFD23F",
    captionBg: "#111111",
    captionText: "#FFFFFF",
    pattern: "dots",
    bounce: 0.6,
  },
  {
    id: "anime-pop",
    name: "Anime Pop",
    tagline: "Big eyes, big reactions, punchy colours.",
    bg: "#E3F2FD",
    bg2: "#BBDEFB",
    ink: "#1A237E",
    accent: "#D81B60",
    accent2: "#00BCD4",
    character: "#FF8A65",
    captionBg: "#1A237E",
    captionText: "#FFFFFF",
    pattern: "none",
    bounce: 0.9,
  },
  {
    id: "doodle-sketch",
    name: "Doodle Sketch",
    tagline: "Hand-drawn paper feel — ink lines on white.",
    bg: "#FFFDF5",
    bg2: "#F5F0DC",
    ink: "#222222",
    accent: "#222222",
    accent2: "#E4572E",
    character: "#FFFFFF",
    captionBg: "#222222",
    captionText: "#FFFDF5",
    pattern: "grid",
    bounce: 0.4,
  },
  {
    id: "clay-play",
    name: "Clay Play",
    tagline: "Soft pastels, rounded shapes, gentle motion.",
    bg: "#FCE4EC",
    bg2: "#E8F5E9",
    ink: "#4E342E",
    accent: "#AB47BC",
    accent2: "#66BB6A",
    character: "#FFCCBC",
    captionBg: "#4E342E",
    captionText: "#FFFFFF",
    pattern: "dots",
    bounce: 0.5,
  },
  {
    id: "pixel-retro",
    name: "Pixel Retro",
    tagline: "Chunky pixels, neon on dark — old-school game vibe.",
    bg: "#0D0D1A",
    bg2: "#1A1A2E",
    ink: "#E0F7FA",
    accent: "#00E676",
    accent2: "#FFEA00",
    character: "#FF6D00",
    captionBg: "#000000",
    captionText: "#00E676",
    pattern: "grid",
    bounce: 0.3,
  },
  {
    id: "minimal-clean",
    name: "Minimal Clean",
    tagline: "White space, one accent, nothing extra.",
    bg: "#FFFFFF",
    bg2: "#F5F5F5",
    ink: "#111111",
    accent: "#FF3300",
    accent2: "#111111",
    character: "#E0E0E0",
    captionBg: "#111111",
    captionText: "#FFFFFF",
    pattern: "none",
    bounce: 0.35,
  },
];

export function getTheme(id: string): Theme | undefined {
  return THEMES.find((t) => t.id === id);
}
