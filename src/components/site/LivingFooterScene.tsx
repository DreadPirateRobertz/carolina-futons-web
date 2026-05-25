"use client";

// LivingFooterScene — the footer's one living zone.
// viewBox: 0 0 1920 260 (bumped from 120 per Stilgar — more room to breathe).
// Four time-of-day phases, all CSS-driven (no RAF):
//   night  → star field + moon + fireflies + sleeping bear
//   dawn   → sunrise rays + horizon glow + sitting bear (waking)
//   day    → sun disc + sitting bear (active)
//   dusk   → sunset glow + sleeping bear (settling in)
// Phase elements cross-fade over 4s matching LivingFooterBg transitions.

import type React from "react";
import { V3_PAL as c } from "@/components/mascot/MascotPalette";
import { Bear } from "@/components/mascot/MascotCharacters";
import { useTimeOfDay } from "@/lib/hooks/useTimeOfDay";

// ── Static data ────────────────────────────────────────────────────────────

const PINE_POSITIONS = [
  { x: 115,  y: 236, h: 62, w: 19 },
  { x: 162,  y: 244, h: 50, w: 15 },
  { x: 1758, y: 234, h: 66, w: 20 },
  { x: 1804, y: 242, h: 54, w: 17 },
  { x: 1848, y: 240, h: 44, w: 14 },
  { x: 400,  y: 246, h: 42, w: 13 },
  { x: 1520, y: 243, h: 48, w: 15 },
];

// Valley mist — always visible.
const MIST_FILL = c.ridge5 + "66";
const MIST_PARTICLES: ReadonlyArray<{
  cx: number; cy: number; r: number; mx: number; dur: string; delay: string;
}> = [
  { cx: 200,  cy: 212, r: 4.2, mx: -9,  dur: "5.8s", delay: "0.0s" },
  { cx: 480,  cy: 209, r: 3.5, mx:  8,  dur: "6.4s", delay: "1.3s" },
  { cx: 760,  cy: 214, r: 4.6, mx: -10, dur: "5.2s", delay: "0.6s" },
  { cx: 960,  cy: 205, r: 3.4, mx:  6,  dur: "7.1s", delay: "2.2s" },
  { cx: 1160, cy: 210, r: 3.8, mx: -7,  dur: "6.0s", delay: "0.9s" },
  { cx: 1380, cy: 208, r: 4.4, mx:  9,  dur: "5.5s", delay: "1.7s" },
  { cx: 1600, cy: 212, r: 3.6, mx: -11, dur: "6.8s", delay: "0.3s" },
  { cx: 640,  cy: 215, r: 4.0, mx: 10,  dur: "5.9s", delay: "2.8s" },
  { cx: 1100, cy: 207, r: 3.2, mx: -6,  dur: "6.3s", delay: "0.5s" },
  { cx: 1520, cy: 210, r: 4.3, mx:  5,  dur: "5.7s", delay: "1.4s" },
];

// Night star field — 40 stars across the expanded sky (y=5-140).
const STAR_FIELD: ReadonlyArray<{
  cx: number; cy: number; r: number; dur: string; delay: string;
}> = Array.from({ length: 40 }, (_, i) => ({
  cx:    20 + ((i * 47) % 1880),
  cy:     5 + ((i * 37) % 130),
  r:    0.6 + (i % 5) * 0.26,
  dur:  `${2.0 + (i % 6) * 0.45}s`,
  delay: `${((i * 0.41) % 3.6).toFixed(2)}s`,
}));

// Night fireflies — scattered in the lower valley.
const FIREFLY_COLOR = "#F5E89A";
const FIREFLY_POSITIONS: ReadonlyArray<{
  cx: number; cy: number; dur: string; delay: string;
}> = [
  { cx: 240,  cy: 188, dur: "2.8s", delay: "0.0s" },
  { cx: 520,  cy: 196, dur: "3.2s", delay: "1.1s" },
  { cx: 800,  cy: 184, dur: "2.5s", delay: "0.5s" },
  { cx: 1040, cy: 192, dur: "3.0s", delay: "1.8s" },
  { cx: 1320, cy: 186, dur: "2.7s", delay: "0.3s" },
  { cx: 1600, cy: 194, dur: "3.4s", delay: "1.4s" },
  { cx: 680,  cy: 200, dur: "2.9s", delay: "2.1s" },
  { cx: 1160, cy: 198, dur: "3.1s", delay: "0.8s" },
];

const MOON_COLOR = "#FAF2DE";

// Dawn rays fan from left-center horizon (x=460, y=185).
const DAWN_RAYS = [
  { x2: -380, y2: -155 },
  { x2: -190, y2: -175 },
  { x2:    0, y2: -185 },
  { x2:  190, y2: -172 },
  { x2:  380, y2: -150 },
];
// Dusk rays fan from right-center horizon (x=1460, y=185).
const DUSK_RAYS = [
  { x2: -380, y2: -150 },
  { x2: -190, y2: -172 },
  { x2:    0, y2: -185 },
  { x2:  190, y2: -175 },
  { x2:  380, y2: -155 },
];

// ── Sub-components ─────────────────────────────────────────────────────────

function PineTree({ x, y, h, w }: { x: number; y: number; h: number; w: number }) {
  return (
    <polygon
      points={`${x},${y - h} ${x - w},${y} ${x + w},${y}`}
      fill={c.ridge1}
      opacity="0.9"
    />
  );
}

// ── Inline CSS ─────────────────────────────────────────────────────────────

const SCENE_CSS = `
  @keyframes lfs-bear-breathe {
    0%, 100% { transform: scale(1); }
    50%       { transform: scale(1.03); }
  }
  @keyframes lfs-bear-sit {
    0%, 100% { transform: scaleY(1); }
    50%       { transform: scaleY(1.04); }
  }
  @keyframes lfs-mist-rise {
    0%   { transform: translate(0px, 0px); opacity: 0; }
    12%  { opacity: 0.55; }
    88%  { opacity: 0.2; }
    100% { transform: translate(var(--mx), -100px); opacity: 0; }
  }
  @keyframes lfs-star-twinkle {
    0%, 100% { opacity: 0.25; }
    50%       { opacity: 1; }
  }
  @keyframes lfs-firefly-blink {
    0%, 100% { opacity: 0; }
    40%, 60%  { opacity: 1; }
  }
  @keyframes lfs-moon-float {
    0%, 100% { transform: translateY(0px); }
    50%       { transform: translateY(-3px); }
  }
  @keyframes lfs-ray-pulse {
    0%, 100% { opacity: 0.10; }
    50%       { opacity: 0.22; }
  }
  @keyframes lfs-sun-pulse {
    0%, 100% { opacity: 0.85; }
    50%       { opacity: 1; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .lfs-bear-breathe {
      transform-box: fill-box;
      transform-origin: center;
      animation: lfs-bear-breathe 3s ease-in-out infinite;
    }
    .lfs-bear-sit {
      transform-box: fill-box;
      transform-origin: center bottom;
      animation: lfs-bear-sit 3.5s ease-in-out infinite;
    }
    .lfs-mist {
      animation: lfs-mist-rise var(--md) ease-in-out var(--ml) infinite;
    }
    .lfs-star {
      animation: lfs-star-twinkle var(--sd) ease-in-out var(--sl) infinite;
    }
    .lfs-firefly {
      animation: lfs-firefly-blink var(--fd) ease-in-out var(--fl) infinite;
    }
    .lfs-moon {
      animation: lfs-moon-float 6s ease-in-out infinite;
    }
    .lfs-ray {
      animation: lfs-ray-pulse 4s ease-in-out infinite;
    }
    .lfs-sun {
      animation: lfs-sun-pulse 5s ease-in-out infinite;
    }
  }
`;

// ── Helper ─────────────────────────────────────────────────────────────────

function phaseStyle(visible: boolean, mounted: boolean): React.CSSProperties {
  return {
    opacity: visible ? 1 : 0,
    transition: mounted ? "opacity 4s ease-in-out" : "none",
  };
}

// ── Main component ─────────────────────────────────────────────────────────

export function LivingFooterScene() {
  const { phase, mounted } = useTimeOfDay();

  const isNight = mounted && phase === "night";
  const isDawn  = mounted && phase === "dawn";
  const isDay   = mounted && phase === "day";
  const isDusk  = mounted && phase === "dusk";

  const sleepingBear = isNight || isDusk;
  const sittingBear  = isDawn  || isDay;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-10 h-[260px] w-full"
    >
      <svg
        viewBox="0 0 1920 260"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax slice"
        style={{ display: "block", width: "100%", height: "100%" }}
      >
        <defs>
          <radialGradient id="lfs-moon-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stopColor={MOON_COLOR} stopOpacity="0.35" />
            <stop offset="100%" stopColor={MOON_COLOR} stopOpacity="0"    />
          </radialGradient>
          <radialGradient id="lfs-sun-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stopColor="#FFF0A0" stopOpacity="0.55" />
            <stop offset="50%"  stopColor="#FFD060" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#FFD060" stopOpacity="0"    />
          </radialGradient>
          <radialGradient id="lfs-dawn-orb" cx="50%" cy="70%" r="60%">
            <stop offset="0%"   stopColor="#FFB450" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FFB450" stopOpacity="0"    />
          </radialGradient>
          <radialGradient id="lfs-dusk-orb" cx="50%" cy="70%" r="60%">
            <stop offset="0%"   stopColor="#FF5820" stopOpacity="0.50" />
            <stop offset="100%" stopColor="#FF5820" stopOpacity="0"    />
          </radialGradient>
          <style>{SCENE_CSS}</style>
        </defs>

        {/* ── NIGHT: star field (behind ridges) ── */}
        <g style={phaseStyle(isNight, mounted)}>
          {STAR_FIELD.map((s, i) => (
            <circle
              key={i}
              className="lfs-star"
              cx={s.cx}
              cy={s.cy}
              r={s.r}
              fill="#FAE8B0"
              style={{ "--sd": s.dur, "--sl": s.delay } as React.CSSProperties}
            />
          ))}
        </g>

        {/* ── NIGHT: moon — upper-right sky, prominent ── */}
        <g style={phaseStyle(isNight, mounted)}>
          <g className="lfs-moon" transform="translate(1460 42)">
            <circle r="40"  fill="url(#lfs-moon-glow)" />
            <circle r="13"  fill={MOON_COLOR} opacity="0.92" />
            <circle cx="-4"  cy="-3" r="2.5" fill="#1a2a3a" opacity="0.28" />
            <circle cx="5"   cy="4"  r="1.8" fill="#1a2a3a" opacity="0.22" />
            <circle cx="3"   cy="-6" r="1.2" fill="#1a2a3a" opacity="0.18" />
          </g>
        </g>

        {/* ── DAWN: sunrise rays + horizon orb ── */}
        <g style={phaseStyle(isDawn, mounted)}>
          <ellipse cx="460" cy="190" rx="380" ry="110" fill="url(#lfs-dawn-orb)" />
          {DAWN_RAYS.map((r, i) => (
            <line
              key={i}
              className="lfs-ray"
              x1="460" y1="185"
              x2={460 + r.x2}
              y2={185 + r.y2}
              stroke="#FFB450"
              strokeWidth={22 - i * 2.5}
              strokeLinecap="round"
              opacity="0.14"
            />
          ))}
          <circle cx="460" cy="185" r="13" fill="#FFD060" opacity="0.70" />
        </g>

        {/* ── DAY: sun disc — upper-right sky ── */}
        <g style={phaseStyle(isDay, mounted)}>
          <g transform="translate(1430 48)">
            <circle className="lfs-sun" r="72"  fill="url(#lfs-sun-glow)" />
            <circle className="lfs-sun" r="22"  fill="#FFE040" opacity="0.90" />
          </g>
        </g>

        {/* ── DUSK: sunset rays + horizon orb ── */}
        <g style={phaseStyle(isDusk, mounted)}>
          <ellipse cx="1460" cy="190" rx="380" ry="110" fill="url(#lfs-dusk-orb)" />
          {DUSK_RAYS.map((r, i) => (
            <line
              key={i}
              className="lfs-ray"
              x1="1460" y1="185"
              x2={1460 + r.x2}
              y2={185   + r.y2}
              stroke="#FF6020"
              strokeWidth={22 - i * 2.5}
              strokeLinecap="round"
              opacity="0.14"
            />
          ))}
          <circle cx="1460" cy="185" r="13" fill="#FF8030" opacity="0.65" />
        </g>

        {/* ── Distant ridge ── */}
        <path
          d="M 0 130 Q 240 110 480 120 Q 720 135 960 95 Q 1200 60 1440 118 Q 1680 178 1920 135 L 1920 260 L 0 260 Z"
          fill={c.ridge3}
          opacity="0.45"
        />
        {/* Mid ridge */}
        <path
          d="M 0 168 Q 200 148 400 158 Q 600 170 800 150 Q 1040 128 1240 162 Q 1480 202 1680 170 L 1920 172 L 1920 260 L 0 260 Z"
          fill={c.ridge2}
          opacity="0.65"
        />
        {/* Pine trees */}
        {PINE_POSITIONS.map((p, i) => (
          <PineTree key={i} {...p} />
        ))}
        {/* Near ridge */}
        <path
          d="M 0 210 Q 240 198 480 206 Q 720 218 960 200 Q 1200 185 1440 205 Q 1680 228 1920 210 L 1920 260 L 0 260 Z"
          fill={c.ridge1}
        />

        {/* ── Valley mist ── */}
        {MIST_PARTICLES.map((p, i) => (
          <circle
            key={i}
            className="lfs-mist"
            cx={p.cx}
            cy={p.cy}
            r={p.r}
            fill={MIST_FILL}
            style={
              {
                "--mx": `${p.mx}px`,
                "--md": p.dur,
                "--ml": p.delay,
              } as React.CSSProperties
            }
          />
        ))}

        {/* ── Bear: sleeping (night + dusk) ── */}
        <g style={phaseStyle(sleepingBear, mounted)} transform="translate(960 210)">
          <g className="lfs-bear-breathe">
            <Bear pose="sleeping" scale={1.0} />
          </g>
        </g>

        {/* ── Bear: sitting (dawn + day) ── */}
        <g style={phaseStyle(sittingBear, mounted)} transform="translate(960 205)">
          <g className="lfs-bear-sit">
            <Bear pose="sitting" scale={0.70} />
          </g>
        </g>

        {/* ── NIGHT: fireflies (front layer) ── */}
        <g style={phaseStyle(isNight, mounted)}>
          {FIREFLY_POSITIONS.map((f, i) => (
            <g
              key={i}
              className="lfs-firefly"
              style={{ "--fd": f.dur, "--fl": f.delay } as React.CSSProperties}
            >
              <circle cx={f.cx} cy={f.cy} r="8"   fill={FIREFLY_COLOR} opacity="0.18" />
              <circle cx={f.cx} cy={f.cy} r="2.8" fill={FIREFLY_COLOR} opacity="0.88" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
