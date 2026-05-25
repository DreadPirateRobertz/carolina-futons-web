// Pipeline integration tests: wixCartToLines mapping + cartReducer hydrate action.
import { describe, it, expect, vi } from "vitest";

import { cartReducer, EMPTY_CART, type CartState } from "@/lib/cart/cart-state";
import { resolveWixMediaUrl } from "@/lib/wix/media";

// cfw-j064 coverage: the inline replica describes the contract but doesn't
// touch the real `src/lib/wix/cart.ts` — so its new resolveWixMediaUrl +
// extractVariantLabel branches landed at 53% line coverage and tripped the
// 84% threshold. The two mocks below neutralise the file's server-only
// guard + Wix visitor client so we can import the real `wixCartToLines`
// and hit the production branches directly (see the "production module"
// describe block at the bottom).
vi.mock("server-only", () => ({}));
vi.mock("@/lib/wix/wix-visitor-client", () => ({
  getExistingVisitorCartClient: vi.fn(),
  getVisitorCartClient: vi.fn(),
}));

// ── wixCartToLines ──────────────────────────────────────────────────────────

// Inline minimal WixCart shape without importing the server-only module.
// cf-csxt: `image` is a string per @wix/ecom current-cart typings — the
// inline replica used to model it as `{ url?: string }` which matched the
// buggy production cast but NOT real Wix payloads. Updated to the real
// shape so this replica stays a faithful spec of the production mapper.
// cfw-j064: added optional descriptionLines so variantLabel extraction
// can be specced here too. plainText.original is the human-readable
// option value Wix surfaces for hydrated cart rows.
type FakeLineItem = {
  _id?: string;
  catalogReference?: {
    catalogItemId?: string;
    options?: Record<string, unknown>;
  };
  productName?: string | { original?: string };
  quantity?: number;
  price?: { amount?: string; formattedAmount?: string };
  image?: string;
  descriptionLines?: Array<{
    name?: { original?: string };
    plainText?: { original?: string };
  }>;
};

type FakeCart = { lineItems?: FakeLineItem[] };

// Import only the pure mapping function via dynamic import shimming.
// wixCartToLines is exported from cart.ts which is server-only — we need to
// test it without the server-only guard. The test relies on the pure logic,
// not the Wix SDK import, so we replicate the mapping inline to keep this
// file framework-free. The replica MUST mirror the production mapper —
// when production diverges, update this side too so the test stays a fair
// spec.
function wixCartToLines(cart: FakeCart) {
  const lines = [];
  for (const li of cart.lineItems ?? []) {
    const productId = li.catalogReference?.catalogItemId;
    if (!productId) continue;
    const variantId = li.catalogReference?.options?.variantId as
      | string
      | undefined;
    const quantity = typeof li.quantity === "number" ? li.quantity : 0;
    if (quantity <= 0) continue;
    const priceRaw = li.price?.amount;
    const priceNum =
      typeof priceRaw === "string" ? Math.round(Number(priceRaw) * 100) : 0;
    const productName =
      typeof li.productName === "string"
        ? li.productName
        : (li.productName as { original?: string } | undefined)?.original ?? "";
    // cfw-j064: mirror src/lib/wix/cart.ts — raw wix:image:// references
    // collapse to a CDN URL via the shared resolver. The browser can't
    // render wix:image:// directly, so the previous pass-through (cf-csxt)
    // re-broke /cart for every hydrated line whose image was still in
    // the raw scheme.
    const imageUrl =
      typeof li.image === "string" && li.image.length > 0
        ? (resolveWixMediaUrl(li.image) ?? undefined)
        : undefined;
    // cfw-j064: variant label sourced from descriptionLines[].plainText.original.
    const dlines = Array.isArray(li.descriptionLines) ? li.descriptionLines : [];
    const variantLabelParts: string[] = [];
    for (const entry of dlines) {
      const v = entry?.plainText?.original;
      if (typeof v === "string" && v.trim().length > 0) {
        variantLabelParts.push(v.trim());
      }
    }
    const variantLabel =
      variantLabelParts.length > 0 ? variantLabelParts.join(" · ") : undefined;
    const id = variantId ? `${productId}:${variantId}` : productId;
    lines.push({
      id,
      productId,
      productName,
      variantId,
      variantLabel,
      quantity,
      unitPriceCents: priceNum,
      formattedUnitPrice: li.price?.formattedAmount ?? "",
      imageUrl,
    });
  }
  return lines;
}

describe("wixCartToLines", () => {
  it("maps a simple line item correctly", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-1" },
          productName: "Daisy Futon",
          quantity: 2,
          price: { amount: "799.00", formattedAmount: "$799.00" },
          // cfw-j064: use a real static.wixstatic.com URL — the resolver
          // intentionally drops non-Wix hosts (see resolveWixMediaUrl)
          // to prevent stray SiteContent values from sneaking in.
          image: "https://static.wixstatic.com/media/daisy.jpg",
        },
      ],
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      id: "prod-1",
      productId: "prod-1",
      productName: "Daisy Futon",
      quantity: 2,
      unitPriceCents: 79900,
      formattedUnitPrice: "$799.00",
      imageUrl: "https://static.wixstatic.com/media/daisy.jpg",
    });
  });

  // cfw-j064 defense-in-depth: anything that's not a Wix CDN URL or a
  // wix:image:// scheme drops to undefined rather than passing through.
  // Prevents a stray non-Wix string in the payload from rendering a
  // broken <img>.
  it("drops non-Wix image URLs (e.g. example.com) to undefined", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-x" },
          productName: "Stray host",
          quantity: 1,
          price: { amount: "10.00", formattedAmount: "$10.00" },
          image: "https://example.com/img/x.jpg",
        },
      ],
    });
    expect(lines[0].imageUrl).toBeUndefined();
  });

  it("includes variantId in the line id when present", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: {
            catalogItemId: "prod-2",
            options: { variantId: "var-queen" },
          },
          productName: "Kingston Frame",
          quantity: 1,
          price: { amount: "1299.00", formattedAmount: "$1,299.00" },
        },
      ],
    });
    expect(lines[0].id).toBe("prod-2:var-queen");
    expect(lines[0].variantId).toBe("var-queen");
  });

  it("skips lines with no catalogItemId", () => {
    const lines = wixCartToLines({
      lineItems: [
        { productName: "Ghost Item", quantity: 1 },
        {
          catalogReference: { catalogItemId: "prod-3" },
          productName: "Real Item",
          quantity: 1,
          price: { amount: "500.00", formattedAmount: "$500.00" },
        },
      ],
    });
    expect(lines).toHaveLength(1);
    expect(lines[0].productId).toBe("prod-3");
  });

  it("skips zero-quantity lines", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-4" },
          productName: "Zero Item",
          quantity: 0,
          price: { amount: "100.00", formattedAmount: "$100.00" },
        },
      ],
    });
    expect(lines).toHaveLength(0);
  });

  it("handles productName as object with original field", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-5" },
          productName: { original: "Ranchero Murphy Bed" },
          quantity: 1,
          price: { amount: "2978.00", formattedAmount: "$2,978.00" },
        },
      ],
    });
    expect(lines[0].productName).toBe("Ranchero Murphy Bed");
  });

  it("converts decimal price to cents correctly (avoids float drift)", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-6" },
          productName: "X",
          quantity: 1,
          price: { amount: "14.99", formattedAmount: "$14.99" },
        },
      ],
    });
    expect(lines[0].unitPriceCents).toBe(1499);
  });

  it("returns empty array for a cart with no lineItems", () => {
    expect(wixCartToLines({})).toHaveLength(0);
    expect(wixCartToLines({ lineItems: [] })).toHaveLength(0);
  });

  // cfw-j064 (cf-csxt follow-up): a raw wix:image:// URI must be resolved
  // to a static.wixstatic.com CDN URL before reaching the browser — pre-
  // cfw-j064 the cf-csxt fix only read it as a string and passed it
  // through verbatim, breaking every hydrated /cart line whose image
  // hadn't already been resolved on the Wix side.
  it("resolves a raw wix:image:// URI to a CDN URL (cfw-j064 regression)", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-solstice" },
          productName: { original: "Solstice Futon Frame" },
          quantity: 1,
          price: { amount: "420.00", formattedAmount: "$420.00" },
          image:
            "wix:image://v1/abc123~mv2.jpg/solstice.jpg#originWidth=1920&originHeight=1080",
        },
      ],
    });
    // The resolver builds a /v1/fill/w_<W>,h_<H>/<filename> CDN URL when
    // dimensions are present in the wix:image:// fragment.
    expect(lines[0].imageUrl).toBe(
      "https://static.wixstatic.com/media/abc123~mv2.jpg/v1/fill/w_1920,h_1080/solstice.jpg",
    );
    // Defense-in-depth: the raw wix:image:// scheme must never leak to
    // the browser. A failing assertion here is a hard signal that the
    // resolver was bypassed.
    expect(lines[0].imageUrl?.startsWith("wix:image://")).toBe(false);
  });

  it("extracts imageUrl from an already-resolved static.wixstatic.com CDN URL string", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-c" },
          productName: "X",
          quantity: 1,
          price: { amount: "100.00", formattedAmount: "$100.00" },
          image: "https://static.wixstatic.com/media/abc/v1/fill/w_800,h_600/file.jpg",
        },
      ],
    });
    expect(lines[0].imageUrl).toBe(
      "https://static.wixstatic.com/media/abc/v1/fill/w_800,h_600/file.jpg",
    );
  });

  // cfw-j064: variantLabel must be populated on hydrated lines so the
  // /cart row + drawer surface the size/color the customer actually
  // picked. Pre-cfw-j064 only the client-side AddToCart path set it,
  // so a refresh stripped the label.
  it("extracts variantLabel from descriptionLines plainText (cfw-j064)", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-kingston" },
          productName: "Kingston Frame",
          quantity: 1,
          price: { amount: "1299.00", formattedAmount: "$1,299.00" },
          descriptionLines: [
            { name: { original: "Size" }, plainText: { original: "Queen" } },
          ],
        },
      ],
    });
    expect(lines[0].variantLabel).toBe("Queen");
  });

  it("joins multiple descriptionLines with a middle-dot separator (cfw-j064)", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-kingston" },
          productName: "Kingston Frame",
          quantity: 1,
          price: { amount: "1299.00", formattedAmount: "$1,299.00" },
          descriptionLines: [
            { name: { original: "Size" }, plainText: { original: "Queen" } },
            { name: { original: "Color" }, plainText: { original: "Walnut" } },
          ],
        },
      ],
    });
    expect(lines[0].variantLabel).toBe("Queen · Walnut");
  });

  it("returns variantLabel: undefined when descriptionLines is missing, empty, or contains only blank values (cfw-j064)", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "p-a" },
          productName: "Plain",
          quantity: 1,
          price: { amount: "10.00", formattedAmount: "$10.00" },
          // no descriptionLines
        },
        {
          catalogReference: { catalogItemId: "p-b" },
          productName: "Empty arr",
          quantity: 1,
          price: { amount: "10.00", formattedAmount: "$10.00" },
          descriptionLines: [],
        },
        {
          catalogReference: { catalogItemId: "p-c" },
          productName: "Blank values",
          quantity: 1,
          price: { amount: "10.00", formattedAmount: "$10.00" },
          descriptionLines: [
            { plainText: { original: "" } },
            { plainText: { original: "   " } },
          ],
        },
      ],
    });
    expect(lines[0].variantLabel).toBeUndefined();
    expect(lines[1].variantLabel).toBeUndefined();
    expect(lines[2].variantLabel).toBeUndefined();
  });

  it("returns imageUrl: undefined when Wix omits image or returns an empty string", () => {
    const lines = wixCartToLines({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-d" },
          productName: "X",
          quantity: 1,
          price: { amount: "100.00", formattedAmount: "$100.00" },
          // image omitted entirely
        },
        {
          catalogReference: { catalogItemId: "prod-e" },
          productName: "Y",
          quantity: 1,
          price: { amount: "100.00", formattedAmount: "$100.00" },
          image: "",
        },
      ],
    });
    expect(lines[0].imageUrl).toBeUndefined();
    expect(lines[1].imageUrl).toBeUndefined();
  });
});

// ── wixCartToLines: production-module coverage (cfw-j064) ───────────────────
//
// Imports the real `wixCartToLines` from `@/lib/wix/cart` (not the inline
// replica) so the new resolveWixMediaUrl + extractVariantLabel branches
// register as covered. The inline replica describes the contract; this
// block proves the production implementation matches it. Cast the cart
// fixture to `WixCart` so we don't have to satisfy the full SDK type.
describe("wixCartToLines (production module, cfw-j064 coverage)", () => {
  it("resolves a wix:image:// URI to a static.wixstatic.com CDN URL", async () => {
    const { wixCartToLines: real } = await import("@/lib/wix/cart");
    type WixCart = Parameters<typeof real>[0];
    const lines = real({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-solstice" },
          productName: { original: "Solstice Futon Frame" },
          quantity: 1,
          price: { amount: "420.00", formattedAmount: "$420.00" },
          image:
            "wix:image://v1/abc123~mv2.jpg/solstice.jpg#originWidth=1920&originHeight=1080",
        },
      ],
    } as unknown as WixCart);
    expect(lines[0].imageUrl).toBe(
      "https://static.wixstatic.com/media/abc123~mv2.jpg/v1/fill/w_1920,h_1080/solstice.jpg",
    );
  });

  it("drops a non-Wix image URL to undefined", async () => {
    const { wixCartToLines: real } = await import("@/lib/wix/cart");
    type WixCart = Parameters<typeof real>[0];
    const lines = real({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-x" },
          productName: "Stray host",
          quantity: 1,
          price: { amount: "10.00", formattedAmount: "$10.00" },
          image: "https://example.com/img/x.jpg",
        },
      ],
    } as unknown as WixCart);
    expect(lines[0].imageUrl).toBeUndefined();
  });

  it("builds variantLabel from descriptionLines plainText (joining with ' · ')", async () => {
    const { wixCartToLines: real } = await import("@/lib/wix/cart");
    type WixCart = Parameters<typeof real>[0];
    const lines = real({
      lineItems: [
        {
          catalogReference: { catalogItemId: "prod-kingston" },
          productName: "Kingston Frame",
          quantity: 1,
          price: { amount: "1299.00", formattedAmount: "$1,299.00" },
          descriptionLines: [
            { name: { original: "Size" }, plainText: { original: "Queen" } },
            { name: { original: "Color" }, plainText: { original: "Walnut" } },
          ],
        },
      ],
    } as unknown as WixCart);
    expect(lines[0].variantLabel).toBe("Queen · Walnut");
  });

  it("returns variantLabel: undefined when descriptionLines is missing OR an empty array", async () => {
    const { wixCartToLines: real } = await import("@/lib/wix/cart");
    type WixCart = Parameters<typeof real>[0];
    const lines = real({
      lineItems: [
        {
          catalogReference: { catalogItemId: "p-no-dlines" },
          productName: "No descriptionLines",
          quantity: 1,
          price: { amount: "10.00", formattedAmount: "$10.00" },
        },
        {
          catalogReference: { catalogItemId: "p-empty-dlines" },
          productName: "Empty descriptionLines array",
          quantity: 1,
          price: { amount: "10.00", formattedAmount: "$10.00" },
          descriptionLines: [],
        },
        {
          catalogReference: { catalogItemId: "p-blank-dlines" },
          productName: "Blank plainText values",
          quantity: 1,
          price: { amount: "10.00", formattedAmount: "$10.00" },
          descriptionLines: [
            { plainText: { original: "" } },
            { plainText: { original: "   " } },
          ],
        },
      ],
    } as unknown as WixCart);
    expect(lines[0].variantLabel).toBeUndefined();
    expect(lines[1].variantLabel).toBeUndefined();
    expect(lines[2].variantLabel).toBeUndefined();
  });
});

// ── cartReducer hydrate action ──────────────────────────────────────────────

describe("cartReducer — hydrate action", () => {
  const seedLine = {
    id: "prod-1",
    productId: "prod-1",
    productName: "Daisy Futon",
    quantity: 1,
    unitPriceCents: 79900,
    formattedUnitPrice: "$799.00",
  };

  it("replaces empty cart with server lines", () => {
    const next = cartReducer(EMPTY_CART, { type: "hydrate", lines: [seedLine] });
    expect(next.lines).toHaveLength(1);
    expect(next.lines[0]).toMatchObject(seedLine);
  });

  it("replaces existing client-side lines with server lines", () => {
    const clientState: CartState = {
      lines: [
        {
          id: "stale",
          productId: "stale",
          productName: "Stale",
          quantity: 3,
          unitPriceCents: 100,
          formattedUnitPrice: "$1.00",
        },
      ],
    };
    const next = cartReducer(clientState, {
      type: "hydrate",
      lines: [seedLine],
    });
    expect(next.lines).toHaveLength(1);
    expect(next.lines[0].id).toBe("prod-1");
  });

  it("hydrating with empty lines clears existing client state", () => {
    // CartHydrator always dispatches on first mount — an empty server cart
    // (post-checkout) intentionally replaces client state with an empty array.
    const clientState: CartState = { lines: [seedLine] };
    const next = cartReducer(clientState, { type: "hydrate", lines: [] });
    expect(next.lines).toHaveLength(0);
  });
});
