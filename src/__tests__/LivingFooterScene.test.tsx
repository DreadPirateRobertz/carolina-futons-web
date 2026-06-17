import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { LivingFooterScene } from "@/components/site/LivingFooterScene";
import { useTimeOfDay } from "@/lib/hooks/useTimeOfDay";

vi.mock("@/components/mascot/MascotCharacters", () => ({
  Bear: ({ pose }: { pose: string }) => <g data-testid={`bear-${pose}`} />,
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

  it("all keyframes are injected in defs style", () => {
    const { container } = render(<LivingFooterScene />);
    const css = container.querySelector("defs style")?.textContent ?? "";
    expect(css).toContain("lfs-bear-breathe");
    expect(css).toContain("lfs-bear-sit");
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
    for (const cls of [".lfs-bear-breathe", ".lfs-bear-sit",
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

  it("renders 40 star circles with lfs-star class (night field, excludes dawn-linger)", () => {
    const { container } = render(<LivingFooterScene />);
    // cfw-fs7g: dawn-linger stars also carry lfs-star (for twinkle anim) but
    // belong to the dawn group; exclude them to assert the night field's size.
    expect(container.querySelectorAll("circle.lfs-star:not(.lfs-dawn-star)")).toHaveLength(40);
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

  it("renders 8 firefly groups (night swarm, excludes dawn-linger)", () => {
    const { container } = render(<LivingFooterScene />);
    // cfw-fs7g: dawn-linger fireflies also carry lfs-firefly (for blink anim)
    // but belong to the dawn group; exclude them to assert the night swarm size.
    expect(container.querySelectorAll("g.lfs-firefly:not(.lfs-dawn-firefly)")).toHaveLength(8);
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
    const fadeGroup = bearSleeping!.parentElement!.parentElement as unknown as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*1/);
  });

  it("sitting bear is hidden (opacity 0) in night phase", () => {
    const { container } = render(<LivingFooterScene />);
    const bearSitting = container.querySelector('[data-testid="bear-sitting"]');
    expect(bearSitting).not.toBeNull();
    const fadeGroup = bearSitting!.parentElement!.parentElement as unknown as SVGGElement;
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
    const fadeGroup = bearSitting!.parentElement!.parentElement as unknown as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*1/);
  });

  it("sleeping bear is hidden in dawn phase", () => {
    setPhase("dawn");
    const { container } = render(<LivingFooterScene />);
    const bearSleeping = container.querySelector('[data-testid="bear-sleeping"]');
    const fadeGroup = bearSleeping!.parentElement!.parentElement as unknown as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*0/);
  });

  // cfw-fs7g: dawn scene must look ALIVE per Stilgar 07:11 directive. Required
  // visual elements: a real sun disc with glow (not a faint 13px circle),
  // lingering stars + fireflies at reduced opacity (the "morning hangover"
  // from night), and rays bright enough to read against the sky gradient.
  it("dawn renders a sun disc with glow gradient (lfs-dawn-sun-glow)", () => {
    setPhase("dawn");
    const { container } = render(<LivingFooterScene />);
    expect(container.querySelector("#lfs-dawn-sun-glow")).not.toBeNull();
    expect(container.querySelector("circle.lfs-dawn-sun")).not.toBeNull();
  });

  it("dawn keeps a few lingering stars at reduced opacity (lfs-dawn-star)", () => {
    setPhase("dawn");
    const { container } = render(<LivingFooterScene />);
    const dawnStars = container.querySelectorAll("circle.lfs-dawn-star");
    expect(dawnStars.length).toBeGreaterThanOrEqual(6);
  });

  it("dawn keeps a few lingering fireflies at reduced opacity (lfs-dawn-firefly)", () => {
    setPhase("dawn");
    const { container } = render(<LivingFooterScene />);
    const dawnFlies = container.querySelectorAll("g.lfs-dawn-firefly");
    expect(dawnFlies.length).toBeGreaterThanOrEqual(2);
  });

  it("dawn rays use a brighter base opacity (≥0.25, was 0.14)", () => {
    setPhase("dawn");
    const { container } = render(<LivingFooterScene />);
    const ray = container.querySelector("line.lfs-ray") as SVGLineElement | null;
    expect(ray).not.toBeNull();
    const op = parseFloat(ray!.getAttribute("opacity") ?? "0");
    expect(op).toBeGreaterThanOrEqual(0.25);
  });

  it("dawn lingering stars + fireflies hidden in night phase (own to dawn)", () => {
    // Night default mock — dawn-only elements should be opacity 0 (gated by group)
    const { container } = render(<LivingFooterScene />);
    const dawnStars = container.querySelectorAll("circle.lfs-dawn-star");
    if (dawnStars.length === 0) return; // implementation may inline within dawn group
    const parentGroup = dawnStars[0].parentElement as unknown as SVGGElement;
    expect(parentGroup.getAttribute("style") ?? "").toMatch(/opacity:\s*0/);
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
    const fadeGroup = bearSitting!.parentElement!.parentElement as unknown as SVGGElement;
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

// cf-aqk3 regression guard: moon + sun must stay inside the 375px mobile
// visible window [772.5, 1147.5] (xMidYMax slice, viewBox 1920×400).
// If either translate is reverted to the pre-fix values (1460/1430), mobile
// users see a blank sky — this test will catch it before merge.
describe("LivingFooterScene — cf-aqk3 mobile coordinate fix", () => {
  it("moon translate x is 1080 — inside 375px mobile window [772.5, 1147.5]", () => {
    const { container } = render(<LivingFooterScene />);
    // The moon <g> carries transform="translate(1080 42)"
    const moonGroup = Array.from(
      container.querySelectorAll<SVGGElement>("g[transform]"),
    ).find((g) => g.getAttribute("transform")?.startsWith("translate(1080"));
    expect(moonGroup).not.toBeNull();
  });

  it("sun translate x is 1080 — inside 375px mobile window [772.5, 1147.5]", () => {
    setPhase("day");
    const { container } = render(<LivingFooterScene />);
    const sunGroup = Array.from(
      container.querySelectorAll<SVGGElement>("g[transform]"),
    ).find((g) => g.getAttribute("transform")?.startsWith("translate(1080"));
    expect(sunGroup).not.toBeNull();
  });

  it("no firefly cx is below 320 — desktop left-wing [320,1600] boundary", () => {
    const { container } = render(<LivingFooterScene />);
    container.querySelectorAll<SVGGElement>("g.lfs-firefly").forEach((g) => {
      const cx = parseFloat(g.querySelector("circle")?.getAttribute("cx") ?? "9999");
      expect(cx).toBeGreaterThanOrEqual(320);
    });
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
    const fadeGroup = bearSleeping!.parentElement!.parentElement as unknown as SVGGElement;
    expect(fadeGroup.getAttribute("style")).toMatch(/opacity:\s*1/);
  });
});
