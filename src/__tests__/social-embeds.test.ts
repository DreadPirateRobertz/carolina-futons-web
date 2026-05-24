// cfw-qsg: structural invariants for src/lib/social-embeds.ts. The
// SocialPlatform union (TS) enforces value-level correctness on each
// Record entry, but does NOT prevent: (a) duplicate platform entries
// in SOCIAL_EMBEDS, (b) a profileUrl pointing at the wrong domain
// after a copy-paste error, (c) an embed URL whose shape doesn't
// match the platform's documented embed contract.

import { describe, it, expect } from "vitest";

import {
  PLATFORM_COLORS,
  PLATFORM_NAMES,
  SOCIAL_EMBEDS,
  type SocialPlatform,
} from "@/lib/social-embeds";

const PLATFORMS: ReadonlyArray<SocialPlatform> = [
  "instagram",
  "tiktok",
  "pinterest",
];

describe("SOCIAL_EMBEDS — home-page social feed config", () => {
  it("has one entry per SocialPlatform key (instagram/tiktok/pinterest)", () => {
    expect(SOCIAL_EMBEDS).toHaveLength(PLATFORMS.length);
    const seen = new Set(SOCIAL_EMBEDS.map((e) => e.platform));
    for (const p of PLATFORMS) expect(seen).toContain(p);
  });

  it("platform values are unique (no duplicate Instagram entry silently rendering twice)", () => {
    const platforms = SOCIAL_EMBEDS.map((e) => e.platform);
    expect(new Set(platforms).size).toBe(platforms.length);
  });

  it.each(SOCIAL_EMBEDS)(
    "$platform — label is non-empty and mentions Carolina Futons",
    (entry) => {
      expect(entry.label.trim().length).toBeGreaterThan(0);
      // The label is a screen-reader hint — pin that the brand name is
      // surfaced, not just "Instagram embed" generic text.
      expect(entry.label).toMatch(/Carolina Futons/i);
    },
  );

  it.each(SOCIAL_EMBEDS)("$platform — profileUrl + embedUrl are HTTPS", (entry) => {
    expect(entry.profileUrl).toMatch(/^https:\/\//);
    expect(entry.embedUrl).toMatch(/^https:\/\//);
  });

  it.each(SOCIAL_EMBEDS)(
    "$platform — height is a positive integer (CLS reservation requires layout space)",
    (entry) => {
      expect(Number.isInteger(entry.height)).toBe(true);
      expect(entry.height).toBeGreaterThan(0);
    },
  );

  it("profileUrl domain matches the platform (no copy-paste cross-domain)", () => {
    const expected: Record<SocialPlatform, RegExp> = {
      instagram: /instagram\.com/,
      tiktok: /tiktok\.com/,
      pinterest: /pinterest\.com/,
    };
    for (const entry of SOCIAL_EMBEDS) {
      expect(
        entry.profileUrl,
        `${entry.platform} profileUrl points at the wrong domain: ${entry.profileUrl}`,
      ).toMatch(expected[entry.platform]);
    }
  });

  it("embedUrl shape matches the platform's documented embed contract", () => {
    // Per the file's own comments + each platform's official embed docs.
    const igEntry = SOCIAL_EMBEDS.find((e) => e.platform === "instagram");
    expect(igEntry?.embedUrl).toMatch(/instagram\.com\/p\/[^/]+\/embed/);

    const ttEntry = SOCIAL_EMBEDS.find((e) => e.platform === "tiktok");
    expect(ttEntry?.embedUrl).toMatch(/tiktok\.com\/embed\/v2\/\d+/);

    const ptEntry = SOCIAL_EMBEDS.find((e) => e.platform === "pinterest");
    // Pinterest uses the script widget, not an iframe — pinit.js is the
    // canonical asset.
    expect(ptEntry?.embedUrl).toContain("assets.pinterest.com");
    expect(ptEntry?.embedUrl).toContain("pinit.js");
  });
});

describe("PLATFORM_NAMES — UI display labels", () => {
  it("has exactly the 3 SocialPlatform keys", () => {
    expect(Object.keys(PLATFORM_NAMES).sort()).toEqual([...PLATFORMS].sort());
  });

  it.each(PLATFORMS)("%s display name is non-empty", (p) => {
    expect(PLATFORM_NAMES[p].trim().length).toBeGreaterThan(0);
  });

  it("display names are unique (no two platforms labelled identically)", () => {
    const names = Object.values(PLATFORM_NAMES);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("PLATFORM_COLORS — placeholder accent hex codes", () => {
  it("has exactly the 3 SocialPlatform keys", () => {
    expect(Object.keys(PLATFORM_COLORS).sort()).toEqual([...PLATFORMS].sort());
  });

  it.each(PLATFORMS)("%s color is a 6-digit #RRGGBB hex", (p) => {
    expect(PLATFORM_COLORS[p]).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });

  // cfw-80gx: each PLATFORM_COLORS value is used as the text color of the
  // "Visit us on <Platform> →" anchor in SocialFeeds.tsx's Placeholder
  // component, which renders on the cream `bg-cf-sand/40` panel. axe
  // surfaced Instagram's brand pink #E1306C at only 4.1:1 — below AA's
  // 4.5:1 threshold for normal text. Pinterest #E60023 and TikTok #010101
  // already cleared AA there. This block locks the AA-compliant
  // replacement in so a future "let's match the official brand pink"
  // edit has to update this assertion in lockstep (and surface a bead
  // about choosing a different bg or text size).
  describe("WCAG AA contrast on bg-cf-sand/40 (cfw-80gx)", () => {
    // sRGB → relative luminance, per WCAG 2.x §1.4.3.
    function luminance(hex: string): number {
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
      if (!m) throw new Error(`bad hex: ${hex}`);
      const channels = [m[1], m[2], m[3]].map((c) => {
        const s = parseInt(c, 16) / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    }
    function contrast(fg: string, bg: string): number {
      const a = luminance(fg);
      const b = luminance(bg);
      const [hi, lo] = a > b ? [a, b] : [b, a];
      return (hi + 0.05) / (lo + 0.05);
    }
    // Computed color reported by axe for cf-sand at 40% opacity over the
    // page's effective white bg. Matches the violation message that
    // surfaced this bead.
    const PLACEHOLDER_BG = "#f8f9f7";

    it.each(PLATFORMS)(
      "%s color clears WCAG AA 4.5:1 against the placeholder bg",
      (p) => {
        const ratio = contrast(PLATFORM_COLORS[p], PLACEHOLDER_BG);
        expect(
          ratio,
          `${p} (${PLATFORM_COLORS[p]}) on ${PLACEHOLDER_BG} = ${ratio.toFixed(2)}:1`,
        ).toBeGreaterThanOrEqual(4.5);
      },
    );

    it("Instagram is locked to the AA-compliant #c01757, not the failing #E1306C", () => {
      // Belt-and-suspenders to the generic AA assertion above: if a future
      // edit picks ANY darker pink that happens to pass the threshold, the
      // generic test passes; this one forces a conscious decision (update
      // the assertion + comment + bead) to move off the chosen value.
      expect(PLATFORM_COLORS.instagram.toLowerCase()).toBe("#c01757");
      expect(PLATFORM_COLORS.instagram.toLowerCase()).not.toBe("#e1306c");
    });
  });
});
