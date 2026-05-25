"use client";

import { useEffect, useRef, useState } from "react";

export type Phase = "night" | "dawn" | "day" | "dusk";

export function getPhase(h: number): Phase {
  if (h < 5 || h >= 20) return "night";
  if (h < 7) return "dawn";
  if (h < 17) return "day";
  return "dusk";
}

// cfw-yz7j: dev/qa hatch — when a page is opened with ?debug_hour=N
// the hook treats the hour as N instead of new Date().getHours(). Lets
// Stilgar QA the dawn scene (h<7) outside the 7-8am window without
// waiting for wall-clock or fiddling with the system clock.
//
// Production is unaffected: absent / malformed / out-of-range params
// fall back to the real clock. The regex anchors on `\b` so similar
// names (debug_hours, xdebug_hour) don't pin the hook to whatever the
// last query carried.
export function parseDebugHour(
  search: string | null | undefined,
): number | null {
  if (typeof search !== "string" || search.length === 0) return null;
  const m = search.match(/[?&]debug_hour=(\d+)\b/);
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  if (!Number.isInteger(n) || n < 0 || n > 23) return null;
  return n;
}

// Resolve the hour the hook should use right now — debug override wins,
// otherwise real time. Kept out of the React closure so both the mount
// read and the 60s interval tick share one source of truth and a future
// path-changing override (e.g. via history.replaceState) is picked up
// on the next tick without a remount.
function readCurrentHour(): number {
  if (typeof window !== "undefined") {
    const override = parseDebugHour(window.location.search);
    if (override !== null) return override;
  }
  return new Date().getHours();
}

export type TimeOfDayState = {
  phase: Phase;
  time: number;
  reduceMotion: boolean;
  mounted: boolean;
};

// trackTime: enable the ~60Hz RAF loop that increments `time`.
// Only components that drive sub-second animations (VintageSunRays, StargazingHero)
// need it. Pass false (the default) to skip the RAF entirely and save ~60 setState
// calls per second.
export function useTimeOfDay({ trackTime = false }: { trackTime?: boolean } = {}): TimeOfDayState {
  const [phase, setPhase] = useState<Phase>("day");
  const [mounted, setMounted] = useState(false);
  const [time, setTime] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot client seed
    setPhase(getPhase(readCurrentHour()));
    setMounted(true);

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduceMotion(mq.matches);

    const startRaf = (startTime: number) => {
      const tick = (now: number) => {
        setTime((now - startTime) / 1000);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    };

    if (trackTime && !mq.matches) startRaf(performance.now());

    const onMotion = () => {
      setReduceMotion(mq.matches);
      if (!trackTime) return;
      if (mq.matches) {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      } else if (!rafRef.current) {
        startRaf(performance.now());
      }
    };
    mq.addEventListener("change", onMotion);

    const id = setInterval(() => {
      setPhase(getPhase(readCurrentHour()));
    }, 60_000);

    return () => {
      clearInterval(id);
      mq.removeEventListener("change", onMotion);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [trackTime]);

  return { phase, time, reduceMotion, mounted };
}
