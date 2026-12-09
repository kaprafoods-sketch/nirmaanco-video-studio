import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { Script } from "../lib/script";
import { wordTimings } from "../lib/script";
import type { Theme } from "../lib/themes";

export interface CartoonShortProps {
  script: Script;
  theme: Theme;
  duration: number;
}

/** Camera scale per beat: wide / medium / close-up, like the cartoon flow. */
const BEAT_SCALE: Record<string, number> = {
  opening: 0.85,
  build: 1,
  reaction: 1.35,
  answer: 1.05,
  end: 0.85,
};

function patternStyle(theme: Theme): React.CSSProperties {
  if (theme.pattern === "dots") {
    return {
      backgroundImage: `radial-gradient(${theme.ink}14 3px, transparent 3.5px)`,
      backgroundSize: "72px 72px",
    };
  }
  if (theme.pattern === "grid") {
    return {
      backgroundImage: `linear-gradient(${theme.ink}10 2px, transparent 2px), linear-gradient(90deg, ${theme.ink}10 2px, transparent 2px)`,
      backgroundSize: "90px 90px",
    };
  }
  if (theme.pattern === "stripes") {
    return {
      backgroundImage: `repeating-linear-gradient(45deg, transparent 0 46px, ${theme.ink}08 46px 52px)`,
    };
  }
  return {};
}

/** Simple flat cartoon character ("Bholu") drawn with SVG. */
const Character: React.FC<{ theme: Theme; bob: number; scale: number }> = ({
  theme,
  bob,
  scale,
}) => (
  <div
    style={{
      transform: `translateY(${bob}px) scale(${scale})`,
      transformOrigin: "50% 100%",
    }}
  >
    <svg width="520" height="640" viewBox="0 0 520 640">
      {/* body / hoodie */}
      <path
        d="M110 640 L110 470 Q110 380 260 380 Q410 380 410 470 L410 640 Z"
        fill={theme.accent}
        stroke={theme.ink}
        strokeWidth="10"
        strokeLinejoin="round"
      />
      {/* hoodie pocket */}
      <rect x="190" y="520" width="140" height="70" rx="24" fill={theme.accent2} stroke={theme.ink} strokeWidth="8" />
      {/* head */}
      <circle cx="260" cy="240" r="150" fill="#FFDBAC" stroke={theme.ink} strokeWidth="10" />
      {/* spiky hair */}
      <path
        d="M120 210 L95 110 L170 165 L185 60 L250 140 L300 45 L330 150 L410 90 L395 200 Q330 110 260 110 Q185 110 120 210 Z"
        fill="#FFD23F"
        stroke={theme.ink}
        strokeWidth="9"
        strokeLinejoin="round"
      />
      {/* eyes */}
      <circle cx="205" cy="250" r="20" fill={theme.ink} />
      <circle cx="315" cy="250" r="20" fill={theme.ink} />
      <circle cx="212" cy="243" r="7" fill="#fff" />
      <circle cx="322" cy="243" r="7" fill="#fff" />
      {/* smile */}
      <path d="M210 310 Q260 350 310 310" fill="none" stroke={theme.ink} strokeWidth="10" strokeLinecap="round" />
      {/* cheeks */}
      <circle cx="165" cy="300" r="22" fill="#FF9E9E" opacity="0.7" />
      <circle cx="355" cy="300" r="22" fill="#FF9E9E" opacity="0.7" />
    </svg>
  </div>
);

export const CartoonShort: React.FC<CartoonShortProps> = ({ script, theme, duration }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const beatIndex = Math.max(
    0,
    script.beats.findIndex((b) => t >= b.from && t < b.to)
  );
  const beat = script.beats[beatIndex] ?? script.beats[0];
  const cues = wordTimings(beat);

  // Beat entrance spring.
  const beatStart = spring({
    frame: frame - Math.round(beat.from * fps),
    fps,
    config: { damping: 12, stiffness: 120 },
  });
  const entrance = interpolate(beatStart, [0, 1], [0.92, 1]);
  const bob =
    Math.sin(frame / 14) * 10 * theme.bounce +
    interpolate(beatStart, [0, 1], [30, 0]);
  const camScale = BEAT_SCALE[beat.id] ?? 1;

  // Word-by-word caption: current word highlighted.
  const currentWord = cues.findIndex((c) => t >= c.start && t < c.end);

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(180deg, ${theme.bg} 0%, ${theme.bg2} 100%)`,
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        color: theme.ink,
      }}
    >
      <AbsoluteFill style={patternStyle(theme)} />

      {/* top bar */}
      <div
        style={{
          position: "absolute",
          top: 64,
          left: 64,
          right: 64,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div
          style={{
            background: theme.ink,
            color: theme.bg,
            fontSize: 34,
            fontWeight: 800,
            letterSpacing: 2,
            padding: "14px 28px",
            borderRadius: 999,
            textTransform: "uppercase",
          }}
        >
          {beat.label}
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, opacity: 0.75 }}>
          Nirmaanco · AI cartoon
        </div>
      </div>

      {/* question, small, under the top bar */}
      <div
        style={{
          position: "absolute",
          top: 170,
          left: 64,
          right: 64,
          fontSize: 40,
          fontWeight: 600,
          lineHeight: 1.25,
          opacity: 0.85,
          textAlign: "center",
        }}
      >
        {script.question}
      </div>

      {/* character, camera scale per beat */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 560,
          display: "flex",
          justifyContent: "center",
          transform: `scale(${camScale * entrance})`,
          transformOrigin: "50% 100%",
        }}
      >
        <Character theme={theme} bob={bob} scale={1} />
      </div>

      {/* big beat emoji-free key visual: the takeaway star on Answer/End */}
      {(beat.id === "answer" || beat.id === "end") && (
        <div
          style={{
            position: "absolute",
            top: 640,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: theme.accent2,
              color: theme.ink,
              fontSize: 44,
              fontWeight: 800,
              padding: "18px 36px",
              borderRadius: 24,
              border: `5px solid ${theme.ink}`,
              transform: `scale(${entrance})`,
            }}
          >
            {beat.id === "answer" ? "★ The one fact" : "★ Takeaway"}
          </div>
        </div>
      )}

      {/* word-by-word captions */}
      <div
        style={{
          position: "absolute",
          left: 56,
          right: 56,
          bottom: 210,
          background: theme.captionBg,
          borderRadius: 32,
          padding: "36px 44px",
          minHeight: 220,
          display: "flex",
          flexWrap: "wrap",
          alignContent: "center",
          justifyContent: "center",
          gap: "0 18px",
        }}
      >
        {cues.map((cue, i) => {
          const isCurrent = i === currentWord;
          const isPast = currentWord === -1 ? t >= cue.end : i < currentWord;
          return (
            <span
              key={i}
              style={{
                fontSize: 58,
                fontWeight: 800,
                lineHeight: 1.3,
                color: isCurrent ? theme.accent2 : theme.captionText,
                background: isCurrent ? theme.accent : "transparent",
                borderRadius: 14,
                padding: "2px 12px",
                opacity: isPast ? 0.85 : isCurrent ? 1 : 0.45,
                transform: isCurrent ? "scale(1.08)" : "scale(1)",
                display: "inline-block",
              }}
            >
              {cue.word}
            </span>
          );
        })}
      </div>

      {/* progress bar */}
      <div
        style={{
          position: "absolute",
          left: 56,
          right: 56,
          bottom: 120,
          height: 14,
          background: `${theme.ink}22`,
          borderRadius: 999,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${Math.min(100, (t / duration) * 100)}%`,
            height: "100%",
            background: theme.accent,
            borderRadius: 999,
          }}
        />
      </div>

    </AbsoluteFill>
  );
};
