"use client";

// LivingFooterScene — the footer's one living zone.
// viewBox: 0 0 1920 400 (bumped to 400 per Stilgar — show moon + bear fully).
// Four time-of-day phases, all CSS-driven (no RAF):
//   night  → star field + moon + fireflies + sleeping bear
//   dawn   → sunrise rays + horizon glow + sitting bear (waking)
//   day    → sun disc + sitting bear (active)
//   dusk   → sunset glow + sleeping bear (settling in)
// Phase elements cross-fade over 4s matching LivingFooterBg transitions.

import type React from "react";
import { Bear } from "@/components/mascot/MascotCharacters";
import { useTimeOfDay } from "@/lib/hooks/useTimeOfDay";

// ── Static data ────────────────────────────────────────────────────────────

// Night star field — 40 stars across the expanded sky (y=5-260).
const STAR_FIELD: ReadonlyArray<{
  cx: number; cy: number; r: number; dur: string; delay: string;
}> = Array.from({ length: 40 }, (_, i) => ({
  cx:    20 + ((i * 47) % 1880),
  cy:     5 + ((i * 37) % 255),
  r:    0.6 + (i % 5) * 0.26,
  dur:  `${2.0 + (i % 6) * 0.45}s`,
  delay: `${((i * 0.41) % 3.6).toFixed(2)}s`,
}));

// cf-aqk3: xMidYMax slice + viewBox 1920×400 → 375px mobile shows x=[772.5,
// 1147.5]. Storytelling elements (moon, sun, fireflies) must sit inside that
// window. Dawn/dusk horizon orbs at x=460/1460 are atmospheric edge-bleeds
// (the glow gradient extends inward) — acceptable as "sun below the horizon."
//
// Night fireflies — 5 inside [772.5, 1147.5] for mobile; 3 wing fill for
// desktop richness. Same distribution strategy as MascotFooterDivider stars.
const FIREFLY_COLOR = "#F5E89A";
const FIREFLY_POSITIONS: ReadonlyArray<{
  cx: number; cy: number; dur: string; delay: string;
}> = [
  { cx: 800,  cy: 315, dur: "2.5s", delay: "0.5s" },  // inside [772.5–1147.5]
  { cx: 880,  cy: 325, dur: "3.2s", delay: "1.1s" },  // inside
  { cx: 960,  cy: 320, dur: "2.8s", delay: "0.0s" },  // inside (centre)
  { cx: 1040, cy: 330, dur: "3.0s", delay: "1.8s" },  // inside
  { cx: 1100, cy: 318, dur: "2.7s", delay: "0.3s" },  // inside
  { cx: 340,  cy: 328, dur: "3.4s", delay: "1.4s" },  // outside — desktop left wing [320,1600]
  { cx: 520,  cy: 322, dur: "2.9s", delay: "2.1s" },  // outside — desktop left wing
  { cx: 1600, cy: 332, dur: "3.1s", delay: "0.8s" },  // outside — desktop right wing
];

const MOON_COLOR = "#FAF2DE";

// cfw-fs7g: dawn lingering stars — the 10 brightest stars carry over from
// night at low opacity, giving the dawn scene the "morning hangover" feel
// Stilgar's 2026-05-25 07:11 directive asked for. Indices chosen from
// STAR_FIELD: largest-radius stars in the upper half of the sky (y < 130).
const DAWN_LINGER_STAR_INDICES: ReadonlyArray<number> = [
  4, 9, 14, 19, 24, 29, 34, 39, 8, 13,
];

// cfw-fs7g: 2 lingering fireflies that hold position from night during dawn
// at low opacity — "the night's last sparks." Indices into FIREFLY_POSITIONS.
const DAWN_LINGER_FIREFLY_INDICES: ReadonlyArray<number> = [2, 4];

// Dawn rays fan from left-center horizon (x=460, y=310).
const DAWN_RAYS = [
  { x2: -380, y2: -250 },
  { x2: -190, y2: -275 },
  { x2:    0, y2: -290 },
  { x2:  190, y2: -272 },
  { x2:  380, y2: -245 },
];
// Dusk rays fan from right-center horizon (x=1460, y=310).
const DUSK_RAYS = [
  { x2: -380, y2: -245 },
  { x2: -190, y2: -272 },
  { x2:    0, y2: -290 },
  { x2:  190, y2: -275 },
  { x2:  380, y2: -250 },
];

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
      className="pointer-events-none absolute top-0 left-0 z-10 h-[400px] w-full"
    >
      <svg
        viewBox="0 0 1920 400"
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
          {/* cfw-fs7g: dedicated dawn-sun glow — pink-into-amber radial,
              hotter centre than the day-sun glow to read "rising" not "high". */}
          <radialGradient id="lfs-dawn-sun-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stopColor="#FFE4B5" stopOpacity="0.65" />
            <stop offset="45%"  stopColor="#FFB87A" stopOpacity="0.30" />
            <stop offset="100%" stopColor="#FF9050" stopOpacity="0"    />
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

        {/* ── NIGHT: moon — upper-right-of-centre sky (cf-aqk3: x=1080 keeps
             glow edge at 1120, inside the 375px mobile window) ── */}
        <g style={phaseStyle(isNight, mounted)}>
          <g className="lfs-moon" transform="translate(1080 42)">
            <circle r="40"  fill="url(#lfs-moon-glow)" />
            <circle r="13"  fill={MOON_COLOR} opacity="0.92" />
            <circle cx="-4"  cy="-3" r="2.5" fill="#1a2a3a" opacity="0.28" />
            <circle cx="5"   cy="4"  r="1.8" fill="#1a2a3a" opacity="0.22" />
            <circle cx="3"   cy="-6" r="1.2" fill="#1a2a3a" opacity="0.18" />
          </g>
        </g>

        {/* ── DAWN: lingering stars (night's last sparks, behind the rays) ── */}
        {/* cfw-fs7g: keep ~10 of the brightest upper-sky stars visible at
            reduced opacity through dawn — gives the sky storytelling depth
            instead of a hard cut from night → day. */}
        <g style={phaseStyle(isDawn, mounted)}>
          {DAWN_LINGER_STAR_INDICES.map((idx) => {
            const s = STAR_FIELD[idx];
            return (
              <circle
                key={`dawn-star-${idx}`}
                className="lfs-dawn-star lfs-star"
                cx={s.cx}
                cy={s.cy}
                r={s.r}
                fill="#FAE8B0"
                opacity="0.35"
                style={{ "--sd": s.dur, "--sl": s.delay } as React.CSSProperties}
              />
            );
          })}
        </g>

        {/* ── DAWN: sunrise rays + horizon orb + sun disc + glow ── */}
        <g style={phaseStyle(isDawn, mounted)}>
          {/* cfw-fs7g: doubled orb layers — outer atmospheric wash + inner
              hotter core — for richer horizon glow than the original single
              ellipse at opacity 0.55. */}
          <ellipse cx="460" cy="315" rx="380" ry="120" fill="url(#lfs-dawn-orb)" />
          <ellipse cx="460" cy="312" rx="240" ry="80" fill="url(#lfs-dawn-orb)" opacity="0.7" />
          {DAWN_RAYS.map((r, i) => (
            <line
              key={i}
              className="lfs-ray"
              x1="460" y1="310"
              x2={460 + r.x2}
              y2={310 + r.y2}
              stroke="#FFB450"
              strokeWidth={22 - i * 2.5}
              strokeLinecap="round"
              opacity="0.28"
            />
          ))}
          {/* cfw-fs7g: real sun disc with glow — was a flat 13px #FFD060
              circle. Now a 64px glow + 18px hot core, sized between the
              tiny pre-fix dot and the full day-sun (so it reads as "rising,
              not noon"). */}
          <g className="lfs-sun" transform="translate(460 310)">
            <circle r="64" className="lfs-dawn-sun" fill="url(#lfs-dawn-sun-glow)" />
            <circle r="18" className="lfs-dawn-sun" fill="#FFD68A" opacity="0.95" />
          </g>
        </g>

        {/* ── DAWN: lingering fireflies (front layer) ── */}
        <g style={phaseStyle(isDawn, mounted)}>
          {DAWN_LINGER_FIREFLY_INDICES.map((idx) => {
            const f = FIREFLY_POSITIONS[idx];
            return (
              <g
                key={`dawn-firefly-${idx}`}
                className="lfs-dawn-firefly lfs-firefly"
                style={{ "--fd": f.dur, "--fl": f.delay } as React.CSSProperties}
                opacity="0.45"
              >
                <circle cx={f.cx} cy={f.cy} r="7"   fill={FIREFLY_COLOR} opacity="0.15" />
                <circle cx={f.cx} cy={f.cy} r="2.4" fill={FIREFLY_COLOR} opacity="0.75" />
              </g>
            );
          })}
        </g>

        {/* ── DAY: sun disc — upper-right-of-centre sky (cf-aqk3: x=1080; glow
             zero-opacity terminus at 1152 — 4.5px past the 1147.5 clip edge,
             no visible pixels bleed outside the 375px mobile window) ── */}
        <g style={phaseStyle(isDay, mounted)}>
          <g transform="translate(1080 48)">
            <circle className="lfs-sun" r="72"  fill="url(#lfs-sun-glow)" />
            <circle className="lfs-sun" r="22"  fill="#FFE040" opacity="0.90" />
          </g>
        </g>

        {/* ── DUSK: sunset rays + horizon orb ── */}
        <g style={phaseStyle(isDusk, mounted)}>
          <ellipse cx="1460" cy="315" rx="380" ry="120" fill="url(#lfs-dusk-orb)" />
          {DUSK_RAYS.map((r, i) => (
            <line
              key={i}
              className="lfs-ray"
              x1="1460" y1="310"
              x2={1460 + r.x2}
              y2={310   + r.y2}
              stroke="#FF6020"
              strokeWidth={22 - i * 2.5}
              strokeLinecap="round"
              opacity="0.14"
            />
          ))}
          <circle cx="1460" cy="310" r="13" fill="#FF8030" opacity="0.65" />
        </g>

        {/* ── Bear: sleeping (night + dusk) ── */}
        <g style={phaseStyle(sleepingBear, mounted)} transform="translate(960 345)">
          <g className="lfs-bear-breathe">
            <Bear pose="sleeping" scale={1.0} />
          </g>
        </g>

        {/* ── Bear: sitting (dawn + day) ── */}
        <g style={phaseStyle(sittingBear, mounted)} transform="translate(960 340)">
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
