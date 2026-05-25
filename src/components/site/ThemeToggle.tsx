"use client";

import { useSyncExternalStore } from "react";
import { Sun, Moon } from "lucide-react";
import { STORAGE_KEY } from "@/lib/themeInitScript";

// cfw-0enn: Refactored off `useState + useEffect` to `useSyncExternalStore`.
// The DOM's `<html class="dark">` toggle is an external store — driven by
// THEME_INIT_SCRIPT (pre-hydration), localStorage, this button, and
// potentially other tabs. `useSyncExternalStore` is React's purpose-built
// primitive for exactly this. The previous implementation seeded local
// state with `setDark(...)` inside a `useEffect` body, which fails the
// cfw `react-hooks/set-state-in-effect` lint rule and blocked every PR's
// `lint-typecheck-test` CI job until this landed.

// Subscribe to <html class> changes via MutationObserver. Returns a
// teardown function React calls on unmount.
function subscribeDarkClass(onStoreChange: () => void): () => void {
  // SSR-safe no-op. useSyncExternalStore only calls subscribe in the
  // browser, but guarding here keeps the file import-safe from any
  // server-side caller.
  if (typeof document === "undefined") return () => {};
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getDarkSnapshot(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

// SSR default: light. THEME_INIT_SCRIPT runs blocking pre-hydration and
// flips `<html class="dark">` to the user's true preference before paint;
// the first client-side `getDarkSnapshot()` read picks that up without
// any setState round-trip.
function getServerDarkSnapshot(): boolean {
  return false;
}

const DEFAULT_CLASS =
  "inline-flex h-11 w-11 items-center justify-center rounded-md text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

export function ThemeToggle({ className = DEFAULT_CLASS }: { className?: string }) {
  const dark = useSyncExternalStore(
    subscribeDarkClass,
    getDarkSnapshot,
    getServerDarkSnapshot,
  );

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch (err) {
      // localStorage unavailable (private browsing / quota) — DOM state still updated
      console.warn("[ThemeToggle] localStorage write failed — preference will not persist", err);
    }
  }

  return (
    <button
      type="button"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
      className={className}
    >
      {/* Crossfade: Sun visible in dark mode, Moon visible in light mode */}
      <span className="relative size-5">
        <Sun className="absolute inset-0 size-5 opacity-0 transition-opacity duration-200 dark:opacity-100" aria-hidden="true" />
        <Moon className="absolute inset-0 size-5 opacity-100 transition-opacity duration-200 dark:opacity-0" aria-hidden="true" />
      </span>
    </button>
  );
}
