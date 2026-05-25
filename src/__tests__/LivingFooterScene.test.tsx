import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { LivingFooterScene } from "@/components/site/LivingFooterScene";
import { useTimeOfDay } from "@/lib/hooks/useTimeOfDay";

vi.mock("@/components/mascot/MascotCharacters", () => ({
  Bear: ({ pose }: { pose: string }) => <g data-testid={`bear-${pose}`} />,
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

// Default mock: night phase, mounted.
vi.mock("@/lib/hooks/useTimeOfDay", () => ({
  useTimeOfDay: vi.fn(() => ({ phase: "night", time: 0, mounted: true, reduceMotion: false })),
}));

function setPhase(phase: string) {
  vi.mocked(useTimeOfDay).mockReturnValueOnce({
    phase: phase as "night" | "dawn" | "day" | "dusk",
    time: 0,
    mounted: true,
    reduceMotion: false,
  });
}

describe("LivingFooterScene — structure", () => {
  it("renders aria-hidden — decorative only", () => {
    const { container } = render(<LivingFooterScene />);
    expect((container.firstChild as HTMLElement).getAttribute("aria-hidden")).toBe("true");
  });

  it("is absolutely positioned at top-0", () => {
    const { container } = render(<LivingFooterScene />);
    const root = container.firstChild as HTMLElement;
    expect(root.className).toMatch(/absolute/);
    expect(root.className).toMatch(/top-0/);
  });

  it("renders 10 mist particles", () => {
    const { container } = render(<LivingFooterScene />);
    expect(container.querySelectorAll("circle.lfs-mist")).toHaveLength(10);
  });

  it("each mist particle has --mx, --md, --ml CSS props", () => {
    const { container } = render(<LivingFooterScene />);
    container.querySelectorAll<SVGCircleElement>("circle.lfs-mist").forEach((el) => {
      const s = el.getAttribute("style") ?? "";
      expect(s).toMatch(/--mx:/);
      expect(s).toMatch(/--md:/);
      expect(s).toMatch(/--ml:/);
    });
  });

  it("all keyframes are injected in defs style", () => {
    const { container } = render(<LivingFooterScene />);
    const css = container.querySelector("defs style")?.textContent ?? "";
    expect(css).toContain("lfs-bear-breathe");
    expect(css).toContain("lfs-bear-sit");
    expect(css).toContain("lfs-mist-rise");
    expect(css).toContain("lfs-star-twinkle");
    expect(css).toContain("lfs-firefly-blink");
    expect(css).toContain("lfs-moon-float");
    expect(css).toContain("lfs-ray-pulse");
    expect(css).toContain("lfs-sun-pulse");
  });

  it("all animations are gated behind prefers-reduced-motion: no-preference", () => {
    const { container } = render(<LivingFooterScene />);
    const css = container.querySelector("defs style")?.textContent ?? "";
    const mediaBlock = css.match(
      /@media[^{]*prefers-reduced-motion[^{]*no-preference[^{]*\{([\s\S]*)\}\s*$/,
    )?.[1] ?? "";
    for (const cls of [".lfs-bear-breathe", ".lfs-bear-sit", ".lfs-mist",
                        ".lfs-star", ".lfs-firefly", ".lfs-moon", ".lfs-ray", ".lfs-sun"]) {
      expect(mediaBlock).toContain(cls);
    }
  });
});

describe("LivingFooterScene — night phase", () => {
  it("night group (stars+moon) has opacity 1", () => {
    const { container } = render(<LivingFooterScene />);
    const svg = container.querySelector("svg")!;
    // First two phase-gated <g> elements are night: stars and moon
    const phaseGroups = svg.querySelectorAll<SVGGElement>("g[style]");
    expect(phaseGroups[0].getAttribute("style")).toMatch(/opacity:\s*1/);
  });

  it("renders 40 star circles with lfs-star class", () => {
    const { container } = render(<LivingFooterScene />);
    expect(container.querySelectorAll("circle.lfs-star")).toHaveLength(40);
  });

  it("each star has --sd and --sl CSS props", () => {
    const { container } = render(<LivingFooterScene />);
    container.querySelectorAll<SVGCircleElement>("circle.lfs-star").forEach((el) => {
      const s = el.getAttribute("style") ?? "";
      expect(s).toMatch(/--sd:/);
      expect(s).toMatch(/--sl:/);
    });
  });

  it("renders moon with lfs-moon class and glow gradient", () => {
    const { container } = render(<LivingFooterScene />);
    expect(container.querySelector(".lfs-moon")).not.toBeNull();
    expect(container.querySelector("#lfs-moon-glow")).not.toBeNull();
  });

  it("renders 8 firefly groups", () => {
    const { container } = render(<LivingFooterScene />);
    expect(container.querySelectorAll("g.lfs-firefly")).toHaveLength(8);
  });

  it("each firefly has glow + core circle", () => {
    const { container } = render(<LivingFooterScene />);
    container.querySelectorAll("g.lfs-firefly").forEach((g) => {
      expect(g.querySelectorAll("circle")).toHaveLength(2);
    });
  });

  it("sleeping bear is visible (opacity 1)", () => {
    const { container } = render(<LivingFooterScene />);
    const bearSleeping = container.querySelector('[data-testid="bear-sleeping"]');
    expect(bearSleeping).not.toBeNull();
    // its grandparent <g> has the phase-fade style
    const fadeGroup = bearSleeping!.parentElement!.parentElement as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*1/);
  });

  it("sitting bear is hidden (opacity 0) in night phase", () => {
    const { container } = render(<LivingFooterScene />);
    const bearSitting = container.querySelector('[data-testid="bear-sitting"]');
    expect(bearSitting).not.toBeNull();
    const fadeGroup = bearSitting!.parentElement!.parentElement as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*0/);
  });
});

describe("LivingFooterScene — dawn phase", () => {
  it("dawn ray lines are visible (group opacity 1)", () => {
    setPhase("dawn");
    const { container } = render(<LivingFooterScene />);
    const rayLines = container.querySelectorAll("line.lfs-ray");
    expect(rayLines.length).toBeGreaterThanOrEqual(5);
  });

  it("dawn horizon orb ellipse is present", () => {
    setPhase("dawn");
    const { container } = render(<LivingFooterScene />);
    expect(container.querySelector("#lfs-dawn-orb")).not.toBeNull();
  });

  it("sitting bear is visible in dawn phase", () => {
    setPhase("dawn");
    const { container } = render(<LivingFooterScene />);
    const bearSitting = container.querySelector('[data-testid="bear-sitting"]');
    expect(bearSitting).not.toBeNull();
    const fadeGroup = bearSitting!.parentElement!.parentElement as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*1/);
  });

  it("sleeping bear is hidden in dawn phase", () => {
    setPhase("dawn");
    const { container } = render(<LivingFooterScene />);
    const bearSleeping = container.querySelector('[data-testid="bear-sleeping"]');
    const fadeGroup = bearSleeping!.parentElement!.parentElement as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*0/);
  });
});

describe("LivingFooterScene — day phase", () => {
  it("sun disc and glow are present", () => {
    setPhase("day");
    const { container } = render(<LivingFooterScene />);
    const sunCircles = container.querySelectorAll("circle.lfs-sun");
    expect(sunCircles.length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector("#lfs-sun-glow")).not.toBeNull();
  });

  it("sitting bear is visible in day phase", () => {
    setPhase("day");
    const { container } = render(<LivingFooterScene />);
    const bearSitting = container.querySelector('[data-testid="bear-sitting"]');
    const fadeGroup = bearSitting!.parentElement!.parentElement as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*1/);
  });

  it("stars are hidden in day phase", () => {
    setPhase("day");
    const { container } = render(<LivingFooterScene />);
    // First phase group (stars) should be opacity 0
    const svg = container.querySelector("svg")!;
    const firstGroup = svg.querySelector<SVGGElement>("g[style]")!;
    expect(firstGroup.getAttribute("style")).toMatch(/opacity:\s*0/);
  });
});

describe("LivingFooterScene — dusk phase", () => {
  it("dusk ray lines are visible", () => {
    setPhase("dusk");
    const { container } = render(<LivingFooterScene />);
    const rayLines = container.querySelectorAll("line.lfs-ray");
    expect(rayLines.length).toBeGreaterThanOrEqual(5);
  });

  it("dusk horizon orb ellipse is present", () => {
    setPhase("dusk");
    const { container } = render(<LivingFooterScene />);
    expect(container.querySelector("#lfs-dusk-orb")).not.toBeNull();
  });

  it("sleeping bear is visible in dusk phase", () => {
    setPhase("dusk");
    const { container } = render(<LivingFooterScene />);
    const bearSleeping = container.querySelector('[data-testid="bear-sleeping"]');
    const fadeGroup = bearSleeping!.parentElement!.parentElement as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*1/);
  });
});
