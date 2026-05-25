import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  getPhase,
  parseDebugHour,
  useTimeOfDay,
} from "@/lib/hooks/useTimeOfDay";

describe("getPhase — boundary conditions", () => {
  it("h=0 → night", () => expect(getPhase(0)).toBe("night"));
  it("h=4 → night", () => expect(getPhase(4)).toBe("night"));
  it("h=5 → dawn", () => expect(getPhase(5)).toBe("dawn"));
  it("h=6 → dawn", () => expect(getPhase(6)).toBe("dawn"));
  it("h=7 → day", () => expect(getPhase(7)).toBe("day"));
  it("h=16 → day", () => expect(getPhase(16)).toBe("day"));
  it("h=17 → dusk", () => expect(getPhase(17)).toBe("dusk"));
  it("h=19 → dusk", () => expect(getPhase(19)).toBe("dusk"));
  it("h=20 → night", () => expect(getPhase(20)).toBe("night"));
  it("h=23 → night", () => expect(getPhase(23)).toBe("night"));
});

// cfw-yz7j: dev/qa hatch so Stilgar can verify the dawn scene (h<7) outside
// the 7-8am window. Adding ?debug_hour=N to the URL pins the hook's hour
// to N for that page load; missing/invalid params fall back to real time
// so production traffic is unaffected.
describe("parseDebugHour (cfw-yz7j) — URL ?debug_hour=N override", () => {
  it("returns N when the query has ?debug_hour=5", () => {
    expect(parseDebugHour("?debug_hour=5")).toBe(5);
  });

  it("returns 0 for ?debug_hour=0 (boundary — falsy value must still apply)", () => {
    // Using `?? new Date()` rather than `||` matters here: 0 is valid but
    // falsy. Guard against a future refactor that drops the nullish-coalesce.
    expect(parseDebugHour("?debug_hour=0")).toBe(0);
  });

  it("returns 23 for ?debug_hour=23 (upper boundary)", () => {
    expect(parseDebugHour("?debug_hour=23")).toBe(23);
  });

  it("returns N when the param is not first (e.g. ?foo=1&debug_hour=12)", () => {
    expect(parseDebugHour("?foo=1&debug_hour=12")).toBe(12);
  });

  it("returns null for an out-of-range value (debug_hour=24)", () => {
    expect(parseDebugHour("?debug_hour=24")).toBeNull();
  });

  it("returns null for a negative value (regex anchors digits-only)", () => {
    // The regex consumes \d+ so '-1' never matches; assert the negative
    // shape stays unhandled (falls back to real time) instead of clamping.
    expect(parseDebugHour("?debug_hour=-1")).toBeNull();
  });

  it("returns null when the param is absent", () => {
    expect(parseDebugHour("?other=1")).toBeNull();
    expect(parseDebugHour("")).toBeNull();
    expect(parseDebugHour(null)).toBeNull();
    expect(parseDebugHour(undefined)).toBeNull();
  });

  it("returns null for non-integer values (debug_hour=abc)", () => {
    expect(parseDebugHour("?debug_hour=abc")).toBeNull();
  });

  it("does NOT match a similarly-named param (debug_hours=5)", () => {
    // \b before the value name guards against substring matches that
    // would otherwise pin every page with a different debug_hours= param
    // to whatever Stilgar last typed.
    expect(parseDebugHour("?debug_hours=5")).toBeNull();
    expect(parseDebugHour("?xdebug_hour=5")).toBeNull();
  });
});

describe("useTimeOfDay (cfw-yz7j) — debug_hour URL override", () => {
  function stubLocationSearch(search: string) {
    // jsdom's window.location is non-writable; replaceState updates the
    // query string in place without triggering a navigation so the hook's
    // mount-time read sees the value we want under test.
    window.history.replaceState({}, "", `/${search}`);
  }

  function stubHours(hour: number) {
    // vi.setSystemTime pins `new Date()` and `Date.now()` so the hook's
    // wall-clock read becomes deterministic. Cheaper + cleaner than
    // subclassing Date and avoids the ConstructorParameters typing
    // mismatch that pattern hits under strict tsc.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 25, hour, 30, 0));
  }

  beforeEach(() => {
    stubLocationSearch("");
  });

  afterEach(() => {
    vi.useRealTimers();
    stubLocationSearch("");
  });

  it("uses ?debug_hour=5 to force the dawn phase even when wall-clock is mid-day", () => {
    stubHours(13); // real clock says day — debug override must win
    stubLocationSearch("?debug_hour=5");

    const { result } = renderHook(() => useTimeOfDay());

    expect(result.current.phase).toBe("dawn");
    expect(result.current.mounted).toBe(true);
  });

  it("uses ?debug_hour=22 to force night when wall-clock is mid-day", () => {
    stubHours(13);
    stubLocationSearch("?debug_hour=22");

    const { result } = renderHook(() => useTimeOfDay());

    expect(result.current.phase).toBe("night");
  });

  it("falls back to real time when debug_hour is absent", () => {
    stubHours(13);

    const { result } = renderHook(() => useTimeOfDay());

    expect(result.current.phase).toBe("day");
  });

  it("falls back to real time when debug_hour is out of range", () => {
    stubHours(2); // real clock says night
    stubLocationSearch("?debug_hour=99");

    const { result } = renderHook(() => useTimeOfDay());

    // 99 is rejected; wall-clock hour 2 → night.
    expect(result.current.phase).toBe("night");
  });

  it("respects the 60s re-read interval (debug_hour stays pinned across ticks)", () => {
    stubHours(13); // also installs fake timers via vi.setSystemTime
    stubLocationSearch("?debug_hour=5");

    const { result } = renderHook(() => useTimeOfDay());
    expect(result.current.phase).toBe("dawn");

    // Even if the underlying clock would change behavior, the debug
    // override re-applies on every interval tick. Stilgar should not
    // see the dawn scene flip to day after 60 seconds of inspection.
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current.phase).toBe("dawn");
  });
});
