import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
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

  // cfw-0enn: the dark-class is an external store (driven by THEME_INIT_SCRIPT,
  // localStorage, the toggle here, AND potentially other tabs via the storage
  // event). The component must reflect that store via useSyncExternalStore —
  // NOT useState+useEffect — both because (a) it's the correct primitive for
  // subscribing to external state, and (b) the prior useEffect body called
  // setState directly, which fails the cfw `react-hooks/set-state-in-effect`
  // lint rule and blocked every PR's CI lint job.
  it("aria-label reflects an external class change (e.g. another tab) without a click", async () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");
    expect(btn.getAttribute("aria-label")).toMatch(/switch to dark mode/i);

    // Mutate the DOM outside the component (simulates THEME_INIT_SCRIPT,
    // another tab via storage event, or a stylesheet-driven flip). The
    // store subscription must fire and the label must update without
    // the user clicking the toggle button.
    await act(async () => {
      document.documentElement.classList.add("dark");
      // MutationObserver delivers asynchronously; let the microtask flush.
      await Promise.resolve();
    });

    expect(btn.getAttribute("aria-label")).toMatch(/switch to light mode/i);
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
