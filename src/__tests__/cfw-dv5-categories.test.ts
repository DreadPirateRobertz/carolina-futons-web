// cfw-dv5: sub-category pills — SHOP_CATEGORIES manifest tests.
// No mocks: exercises the real categories.ts so any edit to that file
// is immediately reflected here.

import { describe, it, expect } from "vitest";
import { SHOP_CATEGORIES, type Subcategory } from "@/lib/shop/categories";

describe("SHOP_CATEGORIES futon-frames subcategories (cfw-dv5)", () => {
  const ff = SHOP_CATEGORIES.find((c) => c.slug === "futon-frames");

  it("futon-frames entry exists", () => {
    expect(ff).toBeDefined();
  });

  it("futon-frames has a subcategories array", () => {
    expect(Array.isArray(ff?.subcategories)).toBe(true);
  });

  it("futon-frames has exactly 4 subcategories", () => {
    expect(ff?.subcategories).toHaveLength(4);
  });

  it("each subcategory has slug, name, nameContains fields", () => {
    for (const sub of ff?.subcategories ?? []) {
      expect(typeof sub.slug).toBe("string");
      expect(typeof sub.name).toBe("string");
      expect(sub.slug.length).toBeGreaterThan(0);
      expect(sub.name.length).toBeGreaterThan(0);
      const nc = sub.nameContains;
      if (Array.isArray(nc)) {
        expect(nc.length).toBeGreaterThan(0);
        for (const p of nc) expect(p.length).toBeGreaterThan(0);
      } else {
        expect(typeof nc).toBe("string");
        expect(nc.length).toBeGreaterThan(0);
      }
    }
  });

  it("subcategory slugs are kebab-case (lowercase + hyphens only)", () => {
    for (const sub of ff?.subcategories ?? []) {
      expect(sub.slug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("subcategory slugs are unique within futon-frames", () => {
    const slugs = (ff?.subcategories ?? []).map((s: Subcategory) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("includes the wall-huggers subcategory", () => {
    const slugs = (ff?.subcategories ?? []).map((s: Subcategory) => s.slug);
    expect(slugs).toContain("wall-huggers");
  });

  it("includes the rustic-log subcategory", () => {
    const slugs = (ff?.subcategories ?? []).map((s: Subcategory) => s.slug);
    expect(slugs).toContain("rustic-log");
  });

  it("categories without subcategories have none defined", () => {
    const noSubsSlugs = ["mattresses", "sofa-beds"];
    for (const slug of noSubsSlugs) {
      const cat = SHOP_CATEGORIES.find((c) => c.slug === slug);
      const subs = cat?.subcategories;
      expect(subs == null || (Array.isArray(subs) && subs.length === 0)).toBe(true);
    }
  });
});

describe("SHOP_CATEGORIES murphy-cabinet-beds subcategories (cf-lrm9)", () => {
  const murphy = SHOP_CATEGORIES.find((c) => c.slug === "murphy-cabinet-beds");

  it("murphy-cabinet-beds has exactly 3 subcategories", () => {
    expect(murphy?.subcategories).toHaveLength(3);
  });

  it("subcategory slugs are kebab-case and unique", () => {
    const slugs = (murphy?.subcategories ?? []).map((s) => s.slug);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9-]+$/);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("cabinet-beds chip matches Cabinet Bed products, not Bed Cabinet products", () => {
    // cfw-y94q: `expect().toBeDefined() + if-narrow` replaces the prior
    // `?.find(...)!` non-null assertion that tripped the
    // `@typescript-eslint/no-non-null-asserted-optional-chain` rule.
    // The two-step gives a better failure message ("expected sub to be
    // defined") than the bang did (`Cannot read .nameContains of undefined`).
    const sub = murphy?.subcategories?.find((s) => s.slug === "cabinet-beds");
    expect(sub).toBeDefined();
    if (!sub) return;
    const patterns = Array.isArray(sub.nameContains) ? sub.nameContains : [sub.nameContains];
    const match = (n: string) => patterns.some((p) => n.toLowerCase().includes(p.toLowerCase()));
    expect(match("Ranchero Murphy Cabinet Bed")).toBe(true);
    expect(match("Sagebrush Murphy Cabinet Bed")).toBe(true);
    expect(match("Murphy Cube Cabinet Bed")).toBe(true);
    expect(match("Clover Murphy Bed Cabinet")).toBe(false);
    expect(match("Murphy Cabinet Express")).toBe(false);
  });

  it("murphy-beds chip matches Bed Cabinet products only", () => {
    const sub = murphy?.subcategories?.find((s) => s.slug === "murphy-beds");
    expect(sub).toBeDefined();
    if (!sub) return;
    const patterns = Array.isArray(sub.nameContains) ? sub.nameContains : [sub.nameContains];
    const match = (n: string) => patterns.some((p) => n.toLowerCase().includes(p.toLowerCase()));
    expect(match("Clover Murphy Bed Cabinet")).toBe(true);
    expect(match("Daisy Murphy Bed Cabinet")).toBe(true);
    expect(match("Poppy Murphy Bed Cabinet")).toBe(true);
    expect(match("Ranchero Murphy Cabinet Bed")).toBe(false);
  });

  it("express chip matches Murphy Cabinet Express only", () => {
    const sub = murphy?.subcategories?.find((s) => s.slug === "express");
    expect(sub).toBeDefined();
    if (!sub) return;
    const patterns = Array.isArray(sub.nameContains) ? sub.nameContains : [sub.nameContains];
    const match = (n: string) => patterns.some((p) => n.toLowerCase().includes(p.toLowerCase()));
    expect(match("Murphy Cabinet Express")).toBe(true);
    expect(match("Murphy Cube Cabinet Bed")).toBe(false);
  });
});

describe("SHOP_CATEGORIES platform-beds subcategories (cf-lrm9)", () => {
  const platform = SHOP_CATEGORIES.find((c) => c.slug === "platform-beds");

  it("platform-beds has exactly 3 subcategories", () => {
    expect(platform?.subcategories).toHaveLength(3);
  });

  it("subcategory slugs are kebab-case and unique", () => {
    const slugs = (platform?.subcategories ?? []).map((s) => s.slug);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9-]+$/);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("modern chip matches Nomad and Ekko, not others", () => {
    const sub = platform?.subcategories?.find((s) => s.slug === "modern");
    expect(sub).toBeDefined();
    if (!sub) return;
    const patterns = Array.isArray(sub.nameContains) ? sub.nameContains : [sub.nameContains];
    const match = (n: string) => patterns.some((p) => n.toLowerCase().includes(p.toLowerCase()));
    expect(match("Nomad Platform Bed")).toBe(true);
    expect(match("Ekko Platform Bed")).toBe(true);
    expect(match("Charleston Platform Bed")).toBe(false);
    expect(match("Tarragon Platform Bed")).toBe(false);
    expect(match("Nutmeg Platform Bed")).toBe(false);
  });

  it("traditional chip matches Charleston, Lexington, Tarragon, not others", () => {
    const sub = platform?.subcategories?.find((s) => s.slug === "traditional");
    expect(sub).toBeDefined();
    if (!sub) return;
    const patterns = Array.isArray(sub.nameContains) ? sub.nameContains : [sub.nameContains];
    const match = (n: string) => patterns.some((p) => n.toLowerCase().includes(p.toLowerCase()));
    expect(match("Charleston Platform Bed")).toBe(true);
    expect(match("Lexington Platform Bed")).toBe(true);
    expect(match("Tarragon Platform Bed")).toBe(true);
    expect(match("Nomad Platform Bed")).toBe(false);
    expect(match("Nutmeg Platform Bed")).toBe(false);
  });

  it("solid-wood chip matches Nutmeg, Thyme, Basic, Paprika, not others", () => {
    const sub = platform?.subcategories?.find((s) => s.slug === "solid-wood");
    expect(sub).toBeDefined();
    if (!sub) return;
    const patterns = Array.isArray(sub.nameContains) ? sub.nameContains : [sub.nameContains];
    const match = (n: string) => patterns.some((p) => n.toLowerCase().includes(p.toLowerCase()));
    expect(match("Nutmeg Platform Bed")).toBe(true);
    expect(match("Thyme Platform Bed")).toBe(true);
    expect(match("Basic Platform Bed")).toBe(true);
    expect(match("Paprika Platform Bed")).toBe(true);
    expect(match("Nomad Platform Bed")).toBe(false);
    expect(match("Charleston Platform Bed")).toBe(false);
  });
});
