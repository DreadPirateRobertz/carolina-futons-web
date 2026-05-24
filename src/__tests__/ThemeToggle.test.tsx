import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import {
  STORAGE_KEY,
  THEME_INIT_SCRIPT,
  applyInitialTheme,
} from "@/lib/themeInitScript";

// ── matchMedia stub ───────────────────────────────────────────────────────────
function stubMatchMedia(prefersDark: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-color-scheme: dark)" ? prefersDark : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

// ── localStorage stub ─────────────────────────────────────────────────────────
function stubStorage(stored: string | null) {
  vi.spyOn(Storage.prototype, "getItem").mockReturnValue(stored);
  vi.spyOn(Storage.prototype, "setItem");
}

beforeEach(() => {
  document.documentElement.classList.remove("dark");
  stubMatchMedia(false);
  vi.spyOn(Storage.prototype, "setItem");
});

afterEach(() => {
  document.documentElement.classList.remove("dark");
  vi.restoreAllMocks();
});

// ── ThemeToggle component ─────────────────────────────────────────────────────

describe("ThemeToggle", () => {
  it("renders a button with a non-empty accessible label", () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");
    expect(btn).toBeInTheDocument();
    expect(btn.getAttribute("aria-label")).toBeTruthy();
    expect(btn.getAttribute("aria-label")).toMatch(/switch to (dark|light) mode/i);
  });

  it("clicking from light mode adds .dark class to <html>", () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button"));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("clicking from dark mode removes .dark class from <html>", () => {
    document.documentElement.classList.add("dark");
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button"));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("persists 'dark' to localStorage on switch-to-dark", () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button"));
    expect(localStorage.setItem).toHaveBeenCalledWith(STORAGE_KEY, "dark");
  });

  it("persists 'light' to localStorage on switch-to-light", () => {
    document.documentElement.classList.add("dark");
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button"));
    expect(localStorage.setItem).toHaveBeenCalledWith(STORAGE_KEY, "light");
  });

  it("still toggles .dark class when localStorage.setItem throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("QuotaExceededError");
    });
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button"));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("renders without error before and after interaction (pre-mount stable)", () => {
    render(<ThemeToggle />);
    expect(screen.getByRole("button")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toBeInTheDocument();
  });

  // -------------------------------------------------------------------
  // cfw-0enn — regression lock against the cf-t78j setState-in-effect
  // pattern that stalled the merge queue. Belt-and-suspenders for the
  // `react-hooks/set-state-in-effect` lint rule: a structural source
  // scan plus a behavior test for useSyncExternalStore.
  // -------------------------------------------------------------------
  describe("source integrity (cfw-0enn — no setState-in-effect)", () => {
    function readToggleSource(): string {
      return readFileSync(
        resolve(process.cwd(), "src/components/site/ThemeToggle.tsx"),
        "utf-8",
      );
    }

    // Strip line-comments + block-comments so prose mentions of the old
    // hook in code comments don't trip the structural locks below.
    function readToggleCode(): string {
      const raw = readToggleSource();
      return raw
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
    }

    it("does not call useEffect (no setState-in-effect surface)", () => {
      // cf-t78j (26ecf9d2) introduced useEffect+setState that triggers
      // react-hooks/set-state-in-effect on every PR's lint job. Pin
      // the file off the call site so the rule can never fire here.
      const code = readToggleCode();
      expect(code).not.toMatch(/\buseEffect\s*\(/);
    });

    it("does not import useEffect or useState from react", () => {
      // Belt-and-suspenders for the call-site check above. The file's
      // react import should be just useSyncExternalStore now.
      const code = readToggleCode();
      const importLine = code.match(
        /import\s*\{[^}]*\}\s*from\s*['"]react['"]/,
      )?.[0];
      expect(importLine).toBeTruthy();
      expect(importLine).not.toMatch(/\buseEffect\b/);
      expect(importLine).not.toMatch(/\buseState\b/);
    });

    it("does not call setDark or similar in-effect setters", () => {
      // Even if useEffect sneaks back via alias, the prior call shape
      // is blocked.
      const code = readToggleCode();
      expect(code).not.toMatch(/setDark\s*\(/);
    });

    it("uses useSyncExternalStore — the purpose-built hook for this shape", () => {
      const source = readToggleSource();
      expect(source).toMatch(/\buseSyncExternalStore\b/);
    });
  });

  it("aria-label tracks external .dark class changes (useSyncExternalStore)", async () => {
    // Header surface, OS-theme-change listener, themeInitScript — any of
    // these can mutate <html> outside of the button click path. The hook
    // has to observe that change so the aria-label stays accurate.
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");
    expect(btn.getAttribute("aria-label")).toBe("Switch to dark mode");

    document.documentElement.classList.add("dark");
    await waitFor(() => {
      expect(btn.getAttribute("aria-label")).toBe("Switch to light mode");
    });
  });
});

// ── Theme init script logic ───────────────────────────────────────────────────

describe("theme init script behaviour", () => {
  it("THEME_INIT_SCRIPT embeds the correct storage key", () => {
    // Guards against STORAGE_KEY and the inline script drifting apart.
    expect(THEME_INIT_SCRIPT).toContain(`'${STORAGE_KEY}'`);
  });

  it("sets .dark when localStorage is 'dark'", () => {
    stubMatchMedia(false);
    stubStorage("dark");
    applyInitialTheme();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("does not set .dark when localStorage is 'light' (overrides OS preference)", () => {
    stubMatchMedia(true);
    stubStorage("light");
    applyInitialTheme();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("falls back to prefers-color-scheme: dark when no stored preference", () => {
    stubMatchMedia(true);
    stubStorage(null);
    applyInitialTheme();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("falls back to light when OS is light and no stored preference", () => {
    stubMatchMedia(false);
    stubStorage(null);
    applyInitialTheme();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
