// Pipeline integration tests: wixCartToLines mapping + cartReducer hydrate action.
import { describe, it, expect } from "vitest";

import { cartReducer, EMPTY_CART, type CartState } from "@/lib/cart/cart-state";
import { resolveWixMediaUrl } from "@/lib/wix/media";

// ── wixCartToLines ──────────────────────────────────────────────────────────

// Inline minimal WixCart shape without importing the server-only module.
// cf-csxt: `image` is a string per @wix/ecom current-cart typings — the
// inline replica used to model it as `{ url?: string }` which matched the
// buggy production cast but NOT real Wix payloads. Updated to the real
// shape so this replica stays a faithful spec of the production mapper.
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
};

type FakeCart = { lineItems?: FakeLineItem[] };

// Import only the pure mapping function via dynamic import shimming.
// wixCartToLines is exported from cart.ts which is server-only — we need to
// test it without the server-only guard. The test relies on the pure logic,
// not the Wix SDK import, so we replicate the mapping inline to keep this
// file framework-free.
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
    // cf-csxt + cart-image-scheme: mirror src/lib/wix/cart.ts exactly —
    // extract the raw string then normalise via resolveWixMediaUrl so
    // wix:image:// URIs become static.wixstatic.com CDN URLs.
    const rawImage = typeof li.image === "string" && li.image.length > 0 ? li.image : null;
    const imageUrl = resolveWixMediaUrl(rawImage) ?? undefined;
    const id = variantId ? `${productId}:${variantId}` : productId;
    lines.push({
      id,
      productId,
      productName,
      variantId,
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
          image: "https://static.wixstatic.com/media/daisy~mv2.jpg",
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
      imageUrl: "https://static.wixstatic.com/media/daisy~mv2.jpg",
    });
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

  // cf-csxt + cart-image-scheme regression-pin: a Wix LineItem with `image`
  // as a wix:image:// URI must reach CartLineItem.imageUrl as a usable
  // browser URL. cf-csxt fixed the upstream `(li.image as { url?: string })?.url`
  // cast that returned undefined; cart-image-scheme then pipes through
  // resolveWixMediaUrl so the URI normalises to a static.wixstatic.com CDN
  // URL instead of a raw wix:image://… scheme the browser can't render
  // (net::ERR_UNKNOWN_URL_SCHEME). Sister assertion to
  // e2e/cf-csxt-cart-line-fields.spec.ts which checks the rendered <img src>.
  it("normalises a wix:image:// URI to a CDN URL (cf-csxt + cart-image-scheme)", () => {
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
    expect(lines[0].imageUrl).toBe(
      "https://static.wixstatic.com/media/abc123~mv2.jpg/v1/fill/w_1920,h_1080/solstice.jpg",
    );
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
