import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import ReviewsPage, { metadata } from "@/app/reviews/page";
import { ReviewFilter } from "@/app/reviews/ReviewFilter";
import { REVIEWS } from "@/lib/discovery/reviews";
import { loadReviews } from "@/lib/discovery/google-reviews";

// cf-3qt.8.D / cfw-49h: smoke test pinning /reviews — metadata export, h1,
// chip filter wiring, and the all-category default listing. After the GBP
// migration the page is an async server component that awaits loadReviews();
// we mock that to return the fixture pool deterministically.

vi.mock("@/lib/discovery/google-reviews", () => ({
  loadReviews: vi.fn(async () => ({
    reviews: REVIEWS,
    averageRating: 4.8,
    totalReviewCount: REVIEWS.length,
    source: "fixture",
    ok: true,
  })),
}));

async function renderReviewsPage() {
  const ui = await ReviewsPage();
  return render(ui);
}

describe("ReviewsPage", () => {
  it("exports metadata with a customer-reviews title", () => {
    expect(metadata.title).toMatch(/Customer Reviews.*Carolina Futons/);
    expect(typeof metadata.description).toBe("string");
  });

  it("renders the hero h1", async () => {
    await renderReviewsPage();
    expect(
      screen.getByRole("heading", { level: 1, name: /what customers say/i }),
    ).toBeTruthy();
  });

  it("renders every loaded review by default via ReviewFilter", () => {
    render(<ReviewFilter reviews={REVIEWS} />);
    for (const review of REVIEWS) {
      expect(
        screen.getByRole("heading", { level: 3, name: review.title }),
      ).toBeTruthy();
    }
  });

  it("filters reviews down to a single category when a chip is selected", () => {
    render(<ReviewFilter reviews={REVIEWS} />);
    const framesChip = screen.getByRole("tab", { name: /frames/i });
    fireEvent.click(framesChip);
    for (const review of REVIEWS) {
      const heading = screen.queryByRole("heading", {
        level: 3,
        name: review.title,
      });
      if (review.category === "frames") {
        expect(heading).not.toBeNull();
      } else {
        expect(heading).toBeNull();
      }
    }
  });
});

// Convoy E polish — /reviews empty-state. The page used to ship a bare
// paragraph for both empty + error states; polish wraps them in a card
// frame with explicit CTAs to recoverable surfaces (/visit and /contact)
// so the page never reads as a dead end.
describe("ReviewsPage — empty / error state (Convoy E polish)", () => {
  const mockedLoad = loadReviews as unknown as ReturnType<typeof vi.fn>;

  it("renders the empty-state card with CTAs when loadReviews returns ok + zero reviews", async () => {
    mockedLoad.mockResolvedValueOnce({
      reviews: [],
      averageRating: null,
      totalReviewCount: 0,
      source: "fixture",
      ok: true,
    });
    await renderReviewsPage();

    const card = document.querySelector(
      '[data-slot="reviews-empty-state"]',
    ) as HTMLElement | null;
    expect(card).not.toBeNull();
    // The "ok + empty" path reads as "we don't have any yet" — the
    // heading copy distinguishes from the "we tried and failed" path.
    expect(card!.textContent ?? "").toMatch(/more reviews coming/i);
    // Both CTAs land on real pre-existing routes; the polish must not
    // invent new URLs.
    const visit = screen.getByRole("link", { name: /visit the showroom/i });
    expect(visit).toHaveAttribute("href", "/visit");
    const contact = screen.getByRole("link", { name: /send us a note/i });
    expect(contact).toHaveAttribute("href", "/contact");
  });

  it("renders the error-state card with CTAs when loadReviews returns ok=false", async () => {
    mockedLoad.mockResolvedValueOnce({
      reviews: [],
      averageRating: null,
      totalReviewCount: 0,
      source: "empty",
      ok: false,
    });
    await renderReviewsPage();

    const card = document.querySelector(
      '[data-slot="reviews-empty-state"]',
    ) as HTMLElement | null;
    expect(card).not.toBeNull();
    // The "!ok" path's heading distinguishes from the "ok + empty"
    // path — they mean different things and the copy reflects that.
    expect(card!.textContent ?? "").toMatch(/can't reach our reviews/i);
    expect(
      screen.getByRole("link", { name: /visit the showroom/i }),
    ).toHaveAttribute("href", "/visit");
    expect(
      screen.getByRole("link", { name: /send us a note/i }),
    ).toHaveAttribute("href", "/contact");
  });

  it("does NOT render the empty-state card when reviews ARE present", async () => {
    mockedLoad.mockResolvedValueOnce({
      reviews: REVIEWS,
      averageRating: 4.8,
      totalReviewCount: REVIEWS.length,
      source: "fixture",
      ok: true,
    });
    await renderReviewsPage();
    expect(
      document.querySelector('[data-slot="reviews-empty-state"]'),
    ).toBeNull();
  });
});
