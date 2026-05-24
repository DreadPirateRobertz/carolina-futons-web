"use client";

import { useSyncExternalStore } from "react";
import { Sun, Moon } from "lucide-react";
import { STORAGE_KEY } from "@/lib/themeInitScript";

// cfw-0enn — subscribe to <html class="dark"> as an external store via
// `useSyncExternalStore`. That hook is purpose-built for "React reads
// from a non-React data source" and has zero `setState`-in-effect
// surface. The prior cf-t78j shape (`useState` + `useEffect` that called
// `setDark` from the effect body and from a MutationObserver callback)
// tripped the `react-hooks/set-state-in-effect` lint rule on every PR's
// lint-typecheck-test job — every open PR's lint was failing and the
// merge queue stalled for the whole crew. Same observable behavior,
// fewer LOC, no rule violation.

// Subscribe to attribute changes on <html>. The callback is what
// useSyncExternalStore hands us — calling it tells React "the snapshot
// may have changed, re-read it." The MutationObserver fires
// asynchronously on the next microtask after a class mutation, which
// is fine: React batches the re-render off the snapshot read.
function subscribe(onStoreChange: () => void): () => void {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getSnapshot(): boolean {
  return document.documentElement.classList.contains("dark");
}

// SSR snapshot — light. Matches the pre-cf-t78j `useState(false)` seed
// so first-paint aria-label is "Switch to dark mode" deterministically
// on the server. The inline THEME_INIT_SCRIPT still applies the .dark
// class before hydration when needed, and `useSyncExternalStore` picks
// up the correct value on its first client subscribe.
function getServerSnapshot(): boolean {
  return false;
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    // The MutationObserver above picks up the class flip and triggers
    // the re-render — no explicit setState call here.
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
