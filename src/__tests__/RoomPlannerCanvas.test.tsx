import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { RoomPlannerCanvas } from "@/components/design-a-room/RoomPlannerCanvas";
import { DEFAULT_FUTON_IDX, FUTON_OPTIONS } from "@/lib/design-a-room/steps";
import { encodeLayout } from "@/lib/design-a-room/planner-logic";

describe("RoomPlannerCanvas", () => {
  it("renders dimension inputs with numeric defaults", () => {
    render(<RoomPlannerCanvas />);
    const w = screen.getByLabelText(/room width/i) as HTMLInputElement;
    const d = screen.getByLabelText(/room depth/i) as HTMLInputElement;
    expect(Number(w.value)).toBeGreaterThan(0);
    expect(Number(d.value)).toBeGreaterThan(0);
  });

  it("renders all FUTON_OPTIONS as draggable palette items", () => {
    render(<RoomPlannerCanvas />);
    for (const opt of FUTON_OPTIONS) {
      expect(screen.getByText(opt.shortLabel)).toBeInTheDocument();
    }
  });

  it("renders the canvas drop area with application role and accessible label", () => {
    render(<RoomPlannerCanvas />);
    expect(
      screen.getByRole("application", { name: /drag furniture pieces into the room/i }),
    ).toBeInTheDocument();
  });

  it("shows sleeping/open footprint hint text", () => {
    render(<RoomPlannerCanvas />);
    expect(screen.getByText(/sleeping \/ open footprint/i)).toBeInTheDocument();
  });

  it("Share layout button is disabled when no items are placed", () => {
    render(<RoomPlannerCanvas />);
    const btn = screen.getByRole("button", { name: /share layout/i });
    expect(btn).toBeDisabled();
  });

  it("uses sleeping/open dimensions (depthIn matches label depth)", () => {
    const twin = FUTON_OPTIONS[0]!;
    // Labels say 75" — depthIn should reflect sleeping length not sofa depth
    expect(twin.depthIn).toBeGreaterThanOrEqual(70);
    expect(twin.shortLabel).toBe("Twin futon");
  });

  it("renders the shortLabel of DEFAULT_FUTON_IDX option in the palette", () => {
    render(<RoomPlannerCanvas />);
    const defaultOpt = FUTON_OPTIONS[DEFAULT_FUTON_IDX]!;
    expect(screen.getByText(defaultOpt.shortLabel)).toBeInTheDocument();
  });

  it("clamps room width to min on blur when value is below minimum", () => {
    render(<RoomPlannerCanvas />);
    const w = screen.getByLabelText(/room width/i) as HTMLInputElement;
    fireEvent.change(w, { target: { value: "2" } });
    fireEvent.blur(w);
    expect(Number(w.value)).toBeGreaterThanOrEqual(6);
  });

  it("falls back to default when non-numeric value is entered and blurred", () => {
    render(<RoomPlannerCanvas />);
    const w = screen.getByLabelText(/room width/i) as HTMLInputElement;
    fireEvent.change(w, { target: { value: "abc" } });
    fireEvent.blur(w);
    expect(Number.isFinite(Number(w.value))).toBe(true);
  });

  describe("cf-f5e5: Share layout feedback (visible, aria-live)", () => {
    // Seed URL with a layout that has 1 item so the Share button is enabled.
    const seededLayout = encodeLayout({
      roomWFt: 12,
      roomDFt: 10,
      items: [{ id: "seed-1", futonIdx: 0, xIn: 24, yIn: 24, rotated: false }],
    });

    beforeEach(() => {
      Object.defineProperty(window, "location", {
        value: { ...window.location, search: `?layout=${seededLayout}`, href: `http://localhost/?layout=${seededLayout}` },
        configurable: true,
        writable: true,
      });
    });

    afterEach(() => {
      Object.defineProperty(window, "location", {
        value: { ...window.location, search: "", href: "http://localhost/" },
        configurable: true,
        writable: true,
      });
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it("shows 'Link copied!' with role=status after clipboard success", async () => {
      vi.stubGlobal("navigator", {
        ...window.navigator,
        clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      });
      render(<RoomPlannerCanvas />);
      const btn = screen.getByRole("button", { name: /share layout/i });
      expect(btn).not.toBeDisabled();
      fireEvent.click(btn);
      await waitFor(() => {
        const feedback = screen.getByTestId("share-feedback");
        expect(feedback).toHaveTextContent("Link copied!");
        expect(feedback.getAttribute("role")).toBe("status");
      });
    });

    it("success feedback has visible (non-muted) styling", async () => {
      vi.stubGlobal("navigator", {
        ...window.navigator,
        clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      });
      render(<RoomPlannerCanvas />);
      fireEvent.click(screen.getByRole("button", { name: /share layout/i }));
      await waitFor(() => {
        const feedback = screen.getByTestId("share-feedback");
        expect(feedback.className).toContain("emerald");
      });
    });

    it("shows fallback URL when clipboard write is denied", async () => {
      vi.stubGlobal("navigator", {
        ...window.navigator,
        clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      });
      render(<RoomPlannerCanvas />);
      fireEvent.click(screen.getByRole("button", { name: /share layout/i }));
      await waitFor(() => {
        const feedback = screen.getByTestId("share-feedback");
        expect(feedback.textContent).toMatch(/layout=/);
      });
    });

    it("no share-feedback visible before button is clicked", () => {
      render(<RoomPlannerCanvas />);
      expect(screen.queryByTestId("share-feedback")).toBeNull();
    });
  });
});
