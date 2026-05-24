"use client";

import { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";
import { STORAGE_KEY } from "@/lib/themeInitScript";

export function ThemeToggle() {
  // Track dark state in JS so aria-label reflects current mode.
  // Seeds false (light) on SSR; useEffect corrects to DOM truth after hydration.
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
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
