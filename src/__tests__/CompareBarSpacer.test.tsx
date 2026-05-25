// cf-6vj1: CompareBar (fixed bottom-0) covers product card descriptions at the
// bottom of the viewport on mobile when compare items are active. CompareBarSpacer
// inserts a h-16 spacer inside <main> to push content up when the bar is visible.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { CompareBarSpacer } from "@/components/compare/CompareBarSpacer";
import * as compareState from "@/lib/product/compare-state";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe("CompareBarSpacer", () => {
  it("renders nothing when compare list is empty", () => {
    const { container } = render(<CompareBarSpacer />);
    expect(container.firstChild).toBeNull();
  });

  it("renders spacer when at least 1 slug is in compare list", () => {
    compareState.setCompareSlugs(["kingston-futon-frame"]);
    render(<CompareBarSpacer />);
    expect(screen.getByTestId("compare-bar-spacer")).toBeInTheDocument();
  });

  it("spacer is aria-hidden (decorative layout element)", () => {
    compareState.setCompareSlugs(["kingston-futon-frame"]);
    render(<CompareBarSpacer />);
    expect(screen.getByTestId("compare-bar-spacer")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("spacer has h-16 class to clear the CompareBar height (~56px)", () => {
    compareState.setCompareSlugs(["kingston-futon-frame"]);
    render(<CompareBarSpacer />);
    expect(screen.getByTestId("compare-bar-spacer")).toHaveClass("h-16");
  });

  it("disappears when all items are cleared", () => {
    compareState.setCompareSlugs(["kingston-futon-frame"]);
    render(<CompareBarSpacer />);
    expect(screen.getByTestId("compare-bar-spacer")).toBeInTheDocument();
    act(() => {
      compareState.setCompareSlugs([]);
    });
    expect(screen.queryByTestId("compare-bar-spacer")).toBeNull();
  });

  it("reacts to cf-compare-change events — appears when items added externally", () => {
    render(<CompareBarSpacer />);
    expect(screen.queryByTestId("compare-bar-spacer")).toBeNull();
    act(() => {
      compareState.setCompareSlugs(["kingston-futon-frame"]);
    });
    expect(screen.getByTestId("compare-bar-spacer")).toBeInTheDocument();
  });
});
