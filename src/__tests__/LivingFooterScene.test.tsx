import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { LivingFooterScene } from "@/components/site/LivingFooterScene";
import { useTimeOfDay } from "@/lib/hooks/useTimeOfDay";

vi.mock("@/components/mascot/MascotCharacters", () => ({
  Bear: () => <g data-testid="bear" />,
}));

vi.mock("@/components/mascot/MascotPalette", () => ({
  V3_PAL: {
    ridge1: "#1a",
    ridge2: "#2b",
    ridge3: "#3c",
    ridge5: "#e0f0ff",
    ink: "#d",
    cream: "#e",
  },
}));

// Default: night phase, mounted — exercises moon + firefly paths.
vi.mock("@/lib/hooks/useTimeOfDay", () => ({
  useTimeOfDay: vi.fn(() => ({ phase: "night", time: 0, mounted: true, reduceMotion: false })),
}));

describe("LivingFooterScene", () => {
  it("renders aria-hidden — decorative only", () => {
    const { container } = render(<LivingFooterScene />);
    const root = container.firstChild as HTMLElement;
    expect(root.getAttribute("aria-hidden")).toBe("true");
  });

  it("is absolutely positioned at top-0 (no longer in flow)", () => {
    const { container } = render(<LivingFooterScene />);
    const root = container.firstChild as HTMLElement;
    expect(root.className).toMatch(/absolute/);
    expect(root.className).toMatch(/top-0/);
  });

  it("bear group has lfs-bear-breathe animation class and contains the bear", () => {
    const { container } = render(<LivingFooterScene />);
    const animGroup = container.querySelector(".lfs-bear-breathe");
    expect(animGroup).not.toBeNull();
    expect(animGroup?.querySelector('[data-testid="bear"]')).not.toBeNull();
  });

  it("lfs-bear-breathe group is nested inside a positioning translate group", () => {
    const { container } = render(<LivingFooterScene />);
    const animGroup = container.querySelector(".lfs-bear-breathe");
    const parent = animGroup?.parentElement;
    expect(parent?.tagName).toBe("g");
    expect(parent?.getAttribute("transform")).toMatch(/translate/);
  });

  it("bear-breathe keyframe is injected into SVG defs with reduced-motion gate", () => {
    const { container } = render(<LivingFooterScene />);
    const style = container.querySelector("defs style");
    expect(style?.textContent).toContain("scale(1.03)");
    expect(style?.textContent).toMatch(
      /@media[^{]*prefers-reduced-motion[^{]*no-preference[^{]*\{[\s\S]*\.lfs-bear-breathe/,
    );
  });

  // ── Mist particles ────────────────────────────────────────────────────────

  it("renders exactly 10 mist particles", () => {
    const { container } = render(<LivingFooterScene />);
    const particles = container.querySelectorAll("circle.lfs-mist");
    expect(particles).toHaveLength(10);
  });

  it("each mist particle has --mx, --md, --ml CSS custom props set", () => {
    const { container } = render(<LivingFooterScene />);
    const particles = container.querySelectorAll<SVGCircleElement>("circle.lfs-mist");
    particles.forEach((circle) => {
      const style = circle.getAttribute("style") ?? "";
      expect(style).toMatch(/--mx:/);
      expect(style).toMatch(/--md:/);
      expect(style).toMatch(/--ml:/);
    });
  });

  it("lfs-mist-rise keyframe is injected in defs style", () => {
    const { container } = render(<LivingFooterScene />);
    const style = container.querySelector("defs style");
    expect(style?.textContent).toContain("lfs-mist-rise");
    expect(style?.textContent).toContain("translate(var(--mx)");
  });

  it(".lfs-mist animation is gated inside prefers-reduced-motion: no-preference", () => {
    const { container } = render(<LivingFooterScene />);
    const style = container.querySelector("defs style");
    expect(style?.textContent).toMatch(
      /@media[^{]*prefers-reduced-motion[^{]*no-preference[^{]*\{[\s\S]*\.lfs-mist/,
    );
  });

  it("mist particles use ridge5-derived fill (distinct from ridge1/2/3 ridges)", () => {
    const { container } = render(<LivingFooterScene />);
    const firstParticle = container.querySelector("circle.lfs-mist");
    const fill = firstParticle?.getAttribute("fill") ?? "";
    expect(fill.toLowerCase()).toContain("#e0f0ff");
  });

  // ── Night phase: moon + fireflies (cf-qyq1) ───────────────────────────────

  it("night group has opacity 1 when mounted and phase=night", () => {
    const { container } = render(<LivingFooterScene />);
    const svg = container.querySelector("svg")!;
    const nightGroup = svg.querySelector("g[style]") as SVGGElement | null;
    expect(nightGroup).not.toBeNull();
    expect(nightGroup!.getAttribute("style")).toMatch(/opacity:\s*1/);
  });

  it("renders moon with lfs-moon class inside the night group", () => {
    const { container } = render(<LivingFooterScene />);
    const moonGroup = container.querySelector(".lfs-moon");
    expect(moonGroup).not.toBeNull();
    const circles = moonGroup?.querySelectorAll("circle");
    expect(circles?.length).toBeGreaterThanOrEqual(2);
  });

  it("moon glow radialGradient is defined in defs", () => {
    const { container } = render(<LivingFooterScene />);
    const grad = container.querySelector("#lfs-moon-glow");
    expect(grad).not.toBeNull();
    expect(grad?.tagName.toLowerCase()).toBe("radialgradient");
  });

  it("renders 6 firefly groups with lfs-firefly class", () => {
    const { container } = render(<LivingFooterScene />);
    const fireflies = container.querySelectorAll("g.lfs-firefly");
    expect(fireflies).toHaveLength(6);
  });

  it("each firefly group has --fd and --fl CSS custom props", () => {
    const { container } = render(<LivingFooterScene />);
    const fireflies = container.querySelectorAll<SVGGElement>("g.lfs-firefly");
    fireflies.forEach((g) => {
      const style = g.getAttribute("style") ?? "";
      expect(style).toMatch(/--fd:/);
      expect(style).toMatch(/--fl:/);
    });
  });

  it("each firefly group contains a glow halo and a core circle", () => {
    const { container } = render(<LivingFooterScene />);
    const fireflies = container.querySelectorAll("g.lfs-firefly");
    fireflies.forEach((g) => {
      expect(g.querySelectorAll("circle")).toHaveLength(2);
    });
  });

  it("firefly-blink and moon-float keyframes are injected in defs style", () => {
    const { container } = render(<LivingFooterScene />);
    const style = container.querySelector("defs style");
    expect(style?.textContent).toContain("lfs-firefly-blink");
    expect(style?.textContent).toContain("lfs-moon-float");
  });

  it("firefly and moon animations are gated inside prefers-reduced-motion: no-preference", () => {
    const { container } = render(<LivingFooterScene />);
    const css = container.querySelector("defs style")?.textContent ?? "";
    expect(css).toMatch(
      /@media[^{]*prefers-reduced-motion[^{]*no-preference[^{]*\{[\s\S]*\.lfs-firefly/,
    );
    expect(css).toMatch(
      /@media[^{]*prefers-reduced-motion[^{]*no-preference[^{]*\{[\s\S]*\.lfs-moon/,
    );
  });
});

describe("LivingFooterScene — non-night phase", () => {
  it("night group has opacity 0 for day phase", () => {
    vi.mocked(useTimeOfDay).mockReturnValueOnce({ phase: "day", time: 0, mounted: true, reduceMotion: false });

    const { container } = render(<LivingFooterScene />);
    const svg = container.querySelector("svg")!;
    const nightGroup = svg.querySelector("g[style]") as SVGGElement | null;
    expect(nightGroup).not.toBeNull();
    expect(nightGroup!.getAttribute("style")).toMatch(/opacity:\s*0/);
  });
});
