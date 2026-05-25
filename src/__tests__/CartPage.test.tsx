import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("@/lib/analytics/ga4-events", () => ({
  trackBeginCheckout: vi.fn(),
}));
vi.mock("@/components/cart/CartProvider", () => ({
  useCart: vi.fn(),
}));
// next/navigation provides useSearchParams in client components — the cart
// page reads ?checkout_error=1 to surface a CheckoutErrorBanner when
// /checkout (src/app/checkout/route.ts) redirected back here on
// initCheckout failure. Default mock returns an empty params object;
// individual tests override via mockReturnValue.
vi.mock("next/navigation", () => ({
  useSearchParams: vi.fn(() => new URLSearchParams()),
}));
// Sentinel so tests can distinguish next/link from a plain <a>
vi.mock("next/link", () => ({
  default: ({ children, href, onClick, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: React.ReactNode }) => (
    <a href={href} onClick={onClick} {...rest} data-nextlink="true">{children}</a>
  ),
}));

import { useSearchParams } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { trackBeginCheckout } from "@/lib/analytics/ga4-events";
import CartPage from "@/app/cart/page";
import type { CartLineItem } from "@/lib/cart/cart-state";

beforeEach(() => {
  vi.mocked(trackBeginCheckout).mockReset();
});

const removeLine = vi.fn();
// cf-ei7c: /cart page calls the persisting variant so server removes
// survive a reload. Mock returns ok so unit tests don't have to await.
const removeLineAndPersist = vi
  .fn()
  .mockResolvedValue({ ok: true });
const setQuantity = vi.fn();
// cfw-447e: /cart page steppers call the persisting variant so qty
// changes survive a reload. Same mock-resolve-ok pattern.
const setQuantityAndPersist = vi.fn().mockResolvedValue({ ok: true });

beforeEach(() => {
  vi.mocked(trackBeginCheckout).mockReset();
});

const LINE: CartLineItem = {
  id: "line-1",
  productId: "prod-1",
  productName: "Kingston Futon Frame",
  unitPriceCents: 79900,
  formattedUnitPrice: "$799.00",
  quantity: 2,
  imageUrl: "https://img/kingston.jpg",
  productUrl: "/products/kingston",
  variantLabel: "Size: Full",
};

function mockCart(lines: CartLineItem[]) {
  const subtotalCents = lines.reduce(
    (acc, l) => acc + l.unitPriceCents * l.quantity,
    0,
  );
  (useCart as ReturnType<typeof vi.fn>).mockReturnValue({
    state: { lines },
    itemCount: lines.reduce((a, l) => a + l.quantity, 0),
    subtotalCents,
    removeLine,
    removeLineAndPersist,
    setQuantity,
    setQuantityAndPersist,
  });
}

describe("CartPage", () => {
  it("shows empty state when cart has no lines", () => {
    mockCart([]);
    render(<CartPage />);
    expect(screen.getByText(/your cart is empty/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /continue shopping/i })).toHaveAttribute("href", "/shop");
  });

  it("renders the V3 EmptyCartIllustration in the empty state (cfw-pm3)", () => {
    mockCart([]);
    const { container } = render(<CartPage />);
    expect(
      container.querySelector("[data-slot='empty-cart-illustration']"),
    ).not.toBeNull();
  });

  it("does not render the empty illustration when the cart has items", () => {
    mockCart([LINE]);
    const { container } = render(<CartPage />);
    expect(
      container.querySelector("[data-slot='empty-cart-illustration']"),
    ).toBeNull();
  });

  it("renders the PackingBearIllustration when cart is populated (cfw-pm3)", () => {
    mockCart([LINE]);
    const { container } = render(<CartPage />);
    expect(
      container.querySelector("[data-slot='packing-bear-illustration']"),
    ).not.toBeNull();
  });

  it("does not render the packing illustration on the empty cart", () => {
    mockCart([]);
    const { container } = render(<CartPage />);
    expect(
      container.querySelector("[data-slot='packing-bear-illustration']"),
    ).toBeNull();
  });

  it("renders line items and subtotal when cart has items", () => {
    mockCart([LINE]);
    render(<CartPage />);
    expect(screen.getByText("Kingston Futon Frame")).toBeInTheDocument();
    expect(screen.getByText("Size: Full")).toBeInTheDocument();
    // 2 × $799 = $1,598
    expect(screen.getByTestId("cart-subtotal")).toHaveTextContent("$1,598");
  });

  it("shows item count in heading", () => {
    mockCart([LINE]);
    render(<CartPage />);
    expect(screen.getByRole("heading", { name: /your cart/i })).toBeInTheDocument();
    expect(screen.getByText(/2 items/i)).toBeInTheDocument();
  });

  it("calls removeLineAndPersist when trash button is clicked (cf-ei7c)", () => {
    // cf-ei7c: trash MUST call the persisting variant — the plain
    // removeLine() mutates local state only and the Wix server cart
    // resurrects the line on the next reload via CartHydrator.
    mockCart([LINE]);
    render(<CartPage />);
    fireEvent.click(screen.getByRole("button", { name: /remove kingston/i }));
    expect(removeLineAndPersist).toHaveBeenCalledWith("line-1");
    expect(removeLine).not.toHaveBeenCalled();
  });

  it("calls setQuantityAndPersist with decremented value on minus click (cfw-447e)", () => {
    // cfw-447e: stepper MUST call the persisting variant — the plain
    // setQuantity() mutates local state only and the Wix server cart
    // snaps qty back to the previous value on reload via CartHydrator.
    mockCart([LINE]);
    render(<CartPage />);
    fireEvent.click(screen.getByRole("button", { name: /decrease quantity/i }));
    expect(setQuantityAndPersist).toHaveBeenCalledWith("line-1", 1);
    expect(setQuantity).not.toHaveBeenCalled();
  });

  it("disables minus button at quantity 1", () => {
    mockCart([{ ...LINE, quantity: 1 }]);
    render(<CartPage />);
    expect(screen.getByRole("button", { name: /decrease quantity/i })).toBeDisabled();
  });

  it("proceed-to-checkout link points to /checkout", () => {
    mockCart([LINE]);
    render(<CartPage />);
    expect(screen.getByTestId("proceed-to-checkout")).toHaveAttribute("href", "/checkout");
  });

  it("proceed-to-checkout is a plain <a> not next/link — required for external 307 redirect", () => {
    // /checkout route handler issues a 307 to a Wix-hosted URL. Next.js <Link>
    // does SPA-fetch navigation and silently drops cross-origin redirects, so
    // the button MUST use a plain <a> tag (same fix as CartDrawer).
    mockCart([LINE]);
    render(<CartPage />);
    const btn = screen.getByTestId("proceed-to-checkout");
    expect(btn.getAttribute("data-nextlink")).toBeNull();
  });

  it("fires GA4 begin_checkout with cart lines + subtotal on checkout click", () => {
    // cf-o3bv.2: CartPage.tsx calls trackBeginCheckout in the checkout Link's
    // onClick. Verify the call shape mirrors CartDrawer's GA4 path.
    mockCart([LINE]);
    render(<CartPage />);
    fireEvent.click(screen.getByTestId("proceed-to-checkout"));
    expect(vi.mocked(trackBeginCheckout)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(trackBeginCheckout)).toHaveBeenCalledWith(
      [
        {
          item_id: "prod-1",
          item_name: "Kingston Futon Frame",
          item_variant: "Size: Full",
          price: 799,        // 79900 cents / 100
          quantity: 2,
        },
      ],
      1598,                  // 79900 * 2 cents / 100 = $1,598
    );
  });

  it("product name is a link when productUrl is set", () => {
    mockCart([LINE]);
    render(<CartPage />);
    expect(screen.getByRole("link", { name: "Kingston Futon Frame" })).toHaveAttribute(
      "href",
      "/products/kingston",
    );
  });

  it("fires trackBeginCheckout with correct item shape on proceed-to-checkout click", () => {
    mockCart([LINE]);
    render(<CartPage />);
    fireEvent.click(screen.getByTestId("proceed-to-checkout"));
    expect(vi.mocked(trackBeginCheckout)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(trackBeginCheckout)).toHaveBeenCalledWith(
      [
        {
          item_id: "prod-1",
          item_name: "Kingston Futon Frame",
          item_variant: "Size: Full",
          price: 799,
          quantity: 2,
        },
      ],
      // 79900 × 2 = 159800 cents → 1598 dollars
      1598,
    );
  });

  // Defect surfaced during 2026-05-22 onyx /cart + /checkout tour:
  // /checkout (src/app/checkout/route.ts) redirects to /cart?checkout_error=1
  // when initCheckout throws. Previously no code read this param, so the user
  // bounced back to a normal-looking cart with zero feedback. These tests
  // pin the now-visible CheckoutErrorBanner on both cart states.
  describe("CheckoutErrorBanner — ?checkout_error=1 surfacing", () => {
    it("renders the banner on the populated cart when checkout_error=1", () => {
      vi.mocked(useSearchParams).mockReturnValue(
        new URLSearchParams("checkout_error=1") as ReturnType<typeof useSearchParams>,
      );
      mockCart([LINE]);
      render(<CartPage />);
      const banner = screen.getByTestId("cart-checkout-error");
      expect(banner).not.toBeNull();
      expect(banner.getAttribute("role")).toBe("alert");
    });

    it("renders the banner on the empty cart when checkout_error=1", () => {
      vi.mocked(useSearchParams).mockReturnValue(
        new URLSearchParams("checkout_error=1") as ReturnType<typeof useSearchParams>,
      );
      mockCart([]);
      render(<CartPage />);
      expect(screen.getByTestId("cart-checkout-error")).not.toBeNull();
    });

    it("does NOT render the banner when the param is absent", () => {
      vi.mocked(useSearchParams).mockReturnValue(
        new URLSearchParams() as ReturnType<typeof useSearchParams>,
      );
      mockCart([LINE]);
      render(<CartPage />);
      expect(screen.queryByTestId("cart-checkout-error")).toBeNull();
    });

    it("does NOT render the banner when the param is present but not '1'", () => {
      // Guard against future query-param drift (e.g. ?checkout_error=true)
      // silently activating the banner. Only the exact contract from
      // src/app/checkout/route.ts (=1) should trigger it.
      vi.mocked(useSearchParams).mockReturnValue(
        new URLSearchParams("checkout_error=true") as ReturnType<typeof useSearchParams>,
      );
      mockCart([LINE]);
      render(<CartPage />);
      expect(screen.queryByTestId("cart-checkout-error")).toBeNull();
    });
  });
});
