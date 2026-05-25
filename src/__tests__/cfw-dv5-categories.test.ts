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

  it("each subcategory has slug, name, nameContains string fields", () => {
    for (const sub of ff?.subcategories ?? []) {
      expect(typeof sub.slug).toBe("string");
      expect(typeof sub.name).toBe("string");
      expect(typeof sub.nameContains).toBe("string");
      expect(sub.slug.length).toBeGreaterThan(0);
      expect(sub.name.length).toBeGreaterThan(0);
      expect(sub.nameContains.length).toBeGreaterThan(0);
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

  it("sale/mattresses/mattresses-sale/sofa-beds entries do not have subcategories", () => {
    const noSubcategorySlugs = ["sale", "mattresses", "mattresses-sale", "sofa-beds"];
    const targets = SHOP_CATEGORIES.filter((c) => noSubcategorySlugs.includes(c.slug));
    for (const cat of targets) {
      const subs = cat.subcategories;
      expect(subs == null || (Array.isArray(subs) && subs.length === 0)).toBe(true);
    }
  });
});

describe("SHOP_CATEGORIES murphy-cabinet-beds subcategories (cf-lrm9)", () => {
  const mc = SHOP_CATEGORIES.find((c) => c.slug === "murphy-cabinet-beds");

  it("murphy-cabinet-beds entry exists", () => {
    expect(mc).toBeDefined();
  });

  it("murphy-cabinet-beds has exactly 2 subcategories", () => {
    expect(mc?.subcategories).toHaveLength(2);
  });

  it("includes cube-style and ranchero subcategories", () => {
    const slugs = (mc?.subcategories ?? []).map((s: Subcategory) => s.slug);
    expect(slugs).toContain("cube-style");
    expect(slugs).toContain("ranchero");
  });

  it("subcategory slugs are unique within murphy-cabinet-beds", () => {
    const slugs = (mc?.subcategories ?? []).map((s: Subcategory) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("each subcategory has non-empty slug, name, nameContains", () => {
    for (const sub of mc?.subcategories ?? []) {
      expect(sub.slug).toMatch(/^[a-z0-9-]+$/);
      expect(sub.name.length).toBeGreaterThan(0);
      expect(sub.nameContains.length).toBeGreaterThan(0);
    }
  });
});

describe("SHOP_CATEGORIES platform-beds subcategories (cf-lrm9)", () => {
  const pb = SHOP_CATEGORIES.find((c) => c.slug === "platform-beds");

  it("platform-beds entry exists", () => {
    expect(pb).toBeDefined();
  });

  it("platform-beds has exactly 2 subcategories", () => {
    expect(pb?.subcategories).toHaveLength(2);
  });

  it("includes low-profile and monterey subcategories", () => {
    const slugs = (pb?.subcategories ?? []).map((s: Subcategory) => s.slug);
    expect(slugs).toContain("low-profile");
    expect(slugs).toContain("monterey");
  });

  it("subcategory slugs are unique within platform-beds", () => {
    const slugs = (pb?.subcategories ?? []).map((s: Subcategory) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("each subcategory has non-empty slug, name, nameContains", () => {
    for (const sub of pb?.subcategories ?? []) {
      expect(sub.slug).toMatch(/^[a-z0-9-]+$/);
      expect(sub.name.length).toBeGreaterThan(0);
      expect(sub.nameContains.length).toBeGreaterThan(0);
    }
  });
});
