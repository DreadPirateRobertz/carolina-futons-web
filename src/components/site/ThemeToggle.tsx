"use client";

import { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";
import { STORAGE_KEY } from "@/lib/themeInitScript";

export function ThemeToggle() {
  // cf-3u3w — lazy `useState` initializer reads DOM truth at mount time
  // when `document` is defined, so we don't need a synchronous
  // `setDark(...)` at the top of the effect body (which tripped
  // `react-hooks/set-state-in-effect` on every PR's lint job — the
  // cf-t78j regression that blocked the whole merge queue). The
  // MutationObserver callback below still calls `setDark` later, but
  // that's an async-deferred invocation (fired by the observer on
  // subsequent class mutations), not a synchronous in-effect cascade
  // — the lint rule only flags the top-level sync case.
  // SSR-safe: `typeof document` guard returns `false` (light) on the
  // server, matching the pre-fix seed; the inline THEME_INIT_SCRIPT
  // still applies `.dark` before hydration when needed.
  const [dark, setDark] = useState(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : false,
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // localStorage unavailable (private browsing / quota) — DOM state still updated
    }
  }

  return (
    <button
      type="button"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
      className="inline-flex h-11 w-11 items-center justify-center rounded-md text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
    >
      {/* Crossfade: Sun visible in dark mode, Moon visible in light mode */}
      <span className="relative size-5">
        <Sun className="absolute inset-0 size-5 opacity-0 transition-opacity duration-200 dark:opacity-100" aria-hidden="true" />
        <Moon className="absolute inset-0 size-5 opacity-100 transition-opacity duration-200 dark:opacity-0" aria-hidden="true" />
      </span>
    </button>
  );
}
