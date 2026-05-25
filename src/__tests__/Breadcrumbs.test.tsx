import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { Breadcrumbs } from "@/components/site/Breadcrumbs";

// cf-breadcrumbs: visual nav only. JSON-LD BreadcrumbList ships separately
// via the JsonLd component fed by buildBreadcrumbSchema (see #110). Assertions
// target semantic structure, link precedence, and aria-current — copy can
// change without churning tests.

// CF brand tokens — mirrored from src/app/globals.css :root. Kept inline (not
// imported) because globals.css isn't a JS module; we don't want a parser
// here. If these drift, the contrast test below catches it the moment a
// breadcrumb link's effective color crosses the 4.5:1 boundary on cf-sand.
const CF_TOKEN_HEX: Record<string, string> = {
  "cf-charcoal": "#1a1a1a",
  "cf-navy": "#1e3a5f",
  "cf-cta": "#3e6b7e",
  "cf-cta-hover": "#325c70",
  "cf-espresso": "#3a2518",
  "cf-ink": "#1E2A3A",
};
const CF_SAND = "#f0f4f8"; // light page background — worst case for dark text

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function relLuminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastOnBg(fgHex: string, alpha: number, bgHex: string): number {
  const [fr, fg, fb] = hexToRgb(fgHex);
  const [br, bgr, bb] = hexToRgb(bgHex);
  // Browsers composite alpha in non-linear sRGB after gamma encoding, so
  // the user-visible pixel is a straight per-channel mix. Match that here.
  const mixed: [number, number, number] = [
    fr * alpha + br * (1 - alpha),
    fg * alpha + bgr * (1 - alpha),
    fb * alpha + bb * (1 - alpha),
  ];
  const l1 = relLuminance(mixed);
  const l2 = relLuminance([br, bgr, bb]);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

function effectiveTextColor(el: Element): { hex: string; alpha: number } | null {
  // Walk up from the element collecting the nearest text-cf-* class. Tailwind
  // applies `text-<token>/<n>` for token + opacity. The first such class wins
  // because Breadcrumbs sets the container default and may override on the
  // child; the override is what affects the rendered element.
  let cur: Element | null = el;
  while (cur) {
    const cls = cur.getAttribute("class") ?? "";
    const m = cls.match(/text-(cf-[a-z-]+)(?:\/(\d+))?(?=\s|$)/);
    if (m) {
      const hex = CF_TOKEN_HEX[m[1]];
      if (!hex) return null;
      return { hex, alpha: m[2] ? Number(m[2]) / 100 : 1 };
    }
    cur = cur.parentElement;
  }
  return null;
}

describe("Breadcrumbs component", () => {
  it("renders a labelled Breadcrumb nav with an ordered list", () => {
    render(
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Shop", href: "/shop" },
          { label: "Futon frames" },
        ]}
      />,
    );
    const nav = screen.getByRole("navigation", { name: /breadcrumb/i });
    expect(nav).toBeTruthy();
    const list = within(nav).getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
  });

  it("renders non-terminal items as links, terminal item as aria-current page", () => {
    render(
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Shop", href: "/shop" },
          { label: "Futon frames" },
        ]}
      />,
    );
    const nav = screen.getByRole("navigation", { name: /breadcrumb/i });
    const links = within(nav).getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute("href")).toBe("/");
    expect(links[1].getAttribute("href")).toBe("/shop");
    const current = within(nav).getByText("Futon frames");
    expect(current.closest("a")).toBeNull();
    expect(current.getAttribute("aria-current")).toBe("page");
  });

  it("returns null for an empty items list", () => {
    const { container } = render(<Breadcrumbs items={[]} />);
    expect(container.firstChild).toBeNull();
  });

  // cf-fuhd — a11y: breadcrumb link contrast must reach WCAG AA 4.5:1 on the
  // default page background (cf-sand). The container's text-cf-charcoal/60
  // measures ≈4.4:1 — links must opt into a darker token/opacity so they
  // don't merely inherit the dimmed parent color.
  it("links meet WCAG AA contrast (≥4.5:1) on cf-sand (cf-fuhd)", () => {
    render(
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Shop", href: "/shop" },
          { label: "Futon frames" },
        ]}
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      const color = effectiveTextColor(link);
      expect(
        color,
        "breadcrumb link must resolve to a known cf-* text color",
      ).not.toBeNull();
      const ratio = contrastOnBg(color!.hex, color!.alpha, CF_SAND);
      expect(
        ratio,
        `link "${link.textContent}" contrast ${ratio.toFixed(2)}:1 < 4.5:1`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
