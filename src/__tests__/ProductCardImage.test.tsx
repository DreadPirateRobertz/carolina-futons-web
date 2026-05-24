import { afterEach, describe, it, expect } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { ProductCardImage } from "@/components/product/ProductCardImage";

// cf-k2zm — Wix's openresty CDN returns 403 on a chunk of `e04e89_*`-prefixed
// product image URLs (26/44 broken on /shop/futon-frames as of 2026-05-24).
// Rather than maintain a brittle URL prefix allow/deny list, this component
// catches the onError event at render time and swaps in a branded placeholder.
// The user sees a sensible card instead of the browser's broken-image icon.

afterEach(cleanup);

const REAL_SRC = "https://static.wixstatic.com/media/e04e89_broken.jpg";
const FALLBACK = "/design/animals/bears.jpg";

describe("ProductCardImage — defensive fallback (cf-k2zm)", () => {
  it("renders the upstream src on initial mount (happy path)", () => {
    render(
      <ProductCardImage
        src={REAL_SRC}
        alt="Solstice Futon Frame"
        width={400}
        height={400}
      />,
    );
    const img = screen.getByAltText("Solstice Futon Frame");
    // next/image proxies through /_next/image?url=… so the upstream URL is
    // URL-encoded inside the src attribute, not the literal value.
    expect(decodeURIComponent(img.getAttribute("src") ?? "")).toContain(
      REAL_SRC,
    );
    // No fallback marker on the happy path.
    expect(img).not.toHaveAttribute("data-image-fallback");
  });

  it("swaps to the branded placeholder when the upstream load errors", () => {
    render(
      <ProductCardImage
        src={REAL_SRC}
        alt="Solstice Futon Frame"
        width={400}
        height={400}
      />,
    );
    const img = screen.getByAltText("Solstice Futon Frame");
    fireEvent.error(img);

    const swapped = screen.getByAltText("Solstice Futon Frame");
    const src = decodeURIComponent(swapped.getAttribute("src") ?? "");
    expect(src).toContain(FALLBACK);
    expect(src).not.toContain(REAL_SRC);
    expect(swapped).toHaveAttribute("data-image-fallback", "true");
  });

  it("accepts a fallbackSrc override so callers can customize per surface", () => {
    render(
      <ProductCardImage
        src={REAL_SRC}
        alt="Test"
        width={400}
        height={400}
        fallbackSrc="/design/animals/hawk.jpg"
      />,
    );
    const img = screen.getByAltText("Test");
    fireEvent.error(img);

    expect(
      decodeURIComponent(
        screen.getByAltText("Test").getAttribute("src") ?? "",
      ),
    ).toContain("/design/animals/hawk.jpg");
  });

  it("does NOT loop back to the original src if the fallback itself errors", () => {
    // Guards against a hostile case where the fallback asset is somehow
    // unavailable — the component must not flip-flop between sources
    // infinitely. Once we've swapped to the fallback, we stay there.
    render(
      <ProductCardImage
        src={REAL_SRC}
        alt="Test"
        width={400}
        height={400}
      />,
    );
    const img = screen.getByAltText("Test");
    fireEvent.error(img); // swap to fallback
    fireEvent.error(screen.getByAltText("Test")); // fallback errors too

    const finalSrc = decodeURIComponent(
      screen.getByAltText("Test").getAttribute("src") ?? "",
    );
    expect(finalSrc).toContain(FALLBACK);
    expect(finalSrc).not.toContain(REAL_SRC);
  });

  it("forwards arbitrary next/image props (sizes, className, priority)", () => {
    render(
      <ProductCardImage
        src={REAL_SRC}
        alt="Test"
        fill
        sizes="(min-width: 1024px) 25vw, 50vw"
        className="object-contain"
        priority
      />,
    );
    const img = screen.getByAltText("Test");
    expect(img.className).toContain("object-contain");
    expect(img).toHaveAttribute("sizes");
  });
});
