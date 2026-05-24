import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

// VariantPicker now calls useRouter/useSearchParams/usePathname for URL hydration.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/products/test-frame",
}));

vi.mock("@/components/cart/CartProvider", () => ({
  useCart: () => ({
    addLine: vi.fn(),
    removeLine: vi.fn(),
    openCart: vi.fn(),
    beginCartWrite: vi.fn(),
    endCartWrite: vi.fn(),
  }),
}));

vi.mock("@/app/actions/cart", () => ({
  addItemAction: vi.fn().mockResolvedValue({ ok: true, cart: null }),
}));

import { PdpInteractive } from "@/components/product/PdpInteractive";
import type {
  ProductOptionInput,
  VariantInput,
} from "@/lib/product/variant-selection";

const productOptions: ProductOptionInput[] = [
  {
    name: "Size",
    choices: [
      { value: "Full", description: "Full" },
      { value: "Queen", description: "Queen" },
    ],
  },
];

const variants: VariantInput[] = [
  {
    _id: "v-full",
    choices: { Size: "Full" },
    variant: { priceData: { formatted: { price: "$799" } } },
    stock: { inStock: true },
    media: { mainMedia: { image: { url: "https://img/full.jpg" } } },
  },
  {
    _id: "v-queen",
    choices: { Size: "Queen" },
    variant: { priceData: { formatted: { price: "$999" } } },
    stock: { inStock: true },
    media: { mainMedia: { image: { url: "https://img/queen.jpg" } } },
  },
];

const baseProps = {
  productId: "prod-1",
  productSlug: "carolina-classic",
  fallbackPriceCents: 79900,
};

describe("PdpInteractive (cf-3qt.2.1 + 2.2 integration)", () => {
  it("renders product name, picker, and the fallback image", () => {
    render(
      <PdpInteractive
        {...baseProps}
        productName="Carolina Classic Futon"
        productOptions={productOptions}
        variants={variants}
        fallbackImageUrl="https://img/fallback.jpg"
        fallbackPrice="from $799"
      />,
    );
    // cf-qzin: product name renders as <p> in PdpInteractive; the <h1> lives
    // in layout.tsx (outside Suspense) for SSR crawlers. Check text, not role.
    expect(
      screen.getByText(/carolina classic futon/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: /size/i })).toBeInTheDocument();
    expect(screen.getByTestId("pdp-main-image")).toHaveAttribute(
      "src",
      "https://img/full.jpg",
    );
  });

  it("swaps the main image when the selected variant changes", () => {
    render(
      <PdpInteractive
        {...baseProps}
        productName="Carolina Classic Futon"
        productOptions={productOptions}
        variants={variants}
        fallbackImageUrl="https://img/fallback.jpg"
        fallbackPrice="from $799"
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: /size: queen/i }));
    expect(screen.getByTestId("pdp-main-image")).toHaveAttribute(
      "src",
      "https://img/queen.jpg",
    );
  });

  it("renders the AddToCart button", () => {
    render(
      <PdpInteractive
        {...baseProps}
        productName="x"
        productOptions={[]}
        variants={[]}
        fallbackImageUrl={undefined}
        fallbackPrice="$0"
      />,
    );
    expect(
      screen.getByRole("button", { name: /add .+ to cart/i }),
    ).toBeInTheDocument();
  });

  it("primary CTA slot contains both AddToCart and wishlist buttons (P1 alignment fix)", () => {
    const { container } = render(
      <PdpInteractive
        {...baseProps}
        productName="x"
        productOptions={[]}
        variants={[]}
        fallbackImageUrl={undefined}
        fallbackPrice="$0"
      />,
    );
    const slot = container.querySelector('[data-slot="pdp-primary-cta"]');
    expect(slot).not.toBeNull();
    // flex-1 makes the wrapper a flex participant; min-w-0 allows it to shrink
    // below content width so the wishlist button shares the row on narrow viewports.
    const atcWrapper = slot!.querySelector('div.flex-1.min-w-0');
    expect(atcWrapper).not.toBeNull();
    // Wishlist button must live inside the same slot (not pushed outside by a block div)
    const wishlistSlot = slot!.querySelector('[data-slot="pdp-wishlist"]');
    expect(wishlistSlot).not.toBeNull();
  });

  it("renders the sand placeholder when no image is available", () => {
    const { container } = render(
      <PdpInteractive
        {...baseProps}
        productName="x"
        productOptions={[]}
        variants={[]}
        fallbackImageUrl={undefined}
        fallbackPrice="$0"
      />,
    );
    expect(container.querySelector('[data-slot="pdp-media"] .bg-cf-sand')).not.toBeNull();
    expect(screen.queryByTestId("pdp-main-image")).toBeNull();
  });

  describe("sticky CTA (cf-3qt.6.F.3)", () => {
    function stubIntersectionObserver() {
      const callbacks: IntersectionObserverCallback[] = [];
      const instances: Array<{ disconnect: ReturnType<typeof vi.fn> }> = [];
      const ObserverStub = vi.fn().mockImplementation(function (
        this: IntersectionObserver,
        cb: IntersectionObserverCallback,
      ) {
        callbacks.push(cb);
        const disconnect = vi.fn();
        this.observe = vi.fn();
        this.disconnect = disconnect;
        this.unobserve = vi.fn();
        this.takeRecords = vi.fn(() => []);
        instances.push({ disconnect });
        return this;
      });
      vi.stubGlobal("IntersectionObserver", ObserverStub);
      return {
        fire(intersecting: boolean) {
          for (const cb of callbacks) {
            cb(
              [{ isIntersecting: intersecting } as IntersectionObserverEntry],
              {} as IntersectionObserver,
            );
          }
        },
        instances,
      };
    }

    it("hides the sticky bar on initial paint (primary CTA visible)", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$899"
        />,
      );
      expect(
        screen.queryByRole("region", { name: /quick add to cart/i }),
      ).toBeNull();
    });

    it("shows the sticky bar after the primary CTA scrolls out of view", () => {
      const observer = stubIntersectionObserver();
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$899"
        />,
      );
      act(() => observer.fire(false));
      const region = screen.getByRole("region", { name: /quick add to cart/i });
      expect(region).toBeInTheDocument();
      // Both the primary and sticky bar render an AddToCartButton — the sticky
      // uses the same prop bundle so the cart action is identical.
      expect(screen.getAllByRole("button", { name: /add .+ to cart/i })).toHaveLength(2);
    });

    it("hides the sticky bar again when the primary CTA scrolls back into view", () => {
      const observer = stubIntersectionObserver();
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$899"
        />,
      );
      act(() => observer.fire(false));
      expect(
        screen.getByRole("region", { name: /quick add to cart/i }),
      ).toBeInTheDocument();
      act(() => observer.fire(true));
      expect(
        screen.queryByRole("region", { name: /quick add to cart/i }),
      ).toBeNull();
    });

    it("renders without crashing when IntersectionObserver is unavailable (SSR / old browsers)", () => {
      vi.stubGlobal("IntersectionObserver", undefined);
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$899"
        />,
      );
      // Primary CTA renders, sticky stays hidden (primaryInView seeds true).
      expect(screen.getByRole("button", { name: /add .+ to cart/i })).toBeInTheDocument();
      expect(
        screen.queryByRole("region", { name: /quick add to cart/i }),
      ).toBeNull();
      vi.unstubAllGlobals();
    });

    it("disconnects the observer on unmount", () => {
      const observer = stubIntersectionObserver();
      const { unmount } = render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$899"
        />,
      );
      expect(observer.instances).toHaveLength(1);
      unmount();
      expect(observer.instances[0].disconnect).toHaveBeenCalledTimes(1);
    });

    it("sticky CTA click invokes the same cart action as the primary CTA (shared props)", async () => {
      const { addItemAction } = await import("@/app/actions/cart");
      const observer = stubIntersectionObserver();
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$899"
        />,
      );
      act(() => observer.fire(false));
      const buttons = screen.getAllByRole("button", { name: /add .+ to cart/i });
      expect(buttons).toHaveLength(2);
      // Second button is the one inside the sticky region.
      const stickyButton = buttons[1];
      fireEvent.click(stickyButton);
      // The click fires the same server action the primary CTA uses.
      expect(addItemAction).toHaveBeenCalled();
    });
  });

  describe("cf-pdp-g1 — quantity stepper", () => {
    it("renders the quantity stepper alongside the primary CTA with default value 1", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$899"
        />,
      );
      expect(screen.getByTestId("qty-stepper")).toBeInTheDocument();
      expect(screen.getByTestId("qty-stepper-input")).toHaveValue(1);
    });

    it("threads stepped-up quantity to the cart action", async () => {
      const { addItemAction } = await import("@/app/actions/cart");
      (addItemAction as unknown as ReturnType<typeof vi.fn>).mockClear();
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$899"
        />,
      );
      // Increment twice → qty=3.
      fireEvent.click(screen.getByTestId("qty-stepper-plus"));
      fireEvent.click(screen.getByTestId("qty-stepper-plus"));
      expect(screen.getByTestId("qty-stepper-input")).toHaveValue(3);

      // Primary CTA click should forward quantity=3 to the server action.
      const buttons = screen.getAllByRole("button", { name: /add .+ to cart/i });
      fireEvent.click(buttons[0]);
      // Wait a tick for the addLine optimistic path to fire the action.
      await Promise.resolve();
      expect(addItemAction).toHaveBeenCalled();
      const call = (addItemAction as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
      // addItemAction is invoked with the cart-line object — line.quantity is what we threaded.
      expect(call[0].quantity).toBe(3);
    });
  });

  describe("cf-pdp-g4 — call-for-price guard", () => {
    it("disables Add to Cart on a $0 placeholder SKU (catalogPriceFix scenario)", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Callable Frame"
          productOptions={[]}
          // cf-qyaf + cf-gq2l: keep PdpInteractive on the cf-pdp-g4
          // call-for-price branch (ATC disabled + label). After cf-gq2l
          // widened isInStoreOnly to inspect every variant's priceData,
          // a positive-priced variant is required to NOT fall into the
          // in-store-only branch (which hides ATC entirely). With $0 base
          // + 1 priced variant + empty productOptions, getSelectedPriceCents
          // still returns fallbackPriceCents=0 (findMatchingVariant returns
          // null when selection is empty), so isCallForPriceCents fires
          // and the ATC stays disabled.
          variants={[{ _id: "v-stub-priced", variant: { priceData: { price: 799 } } }]}
          fallbackImageUrl={undefined}
          fallbackPrice=""
          fallbackPriceCents={0}
        />,
      );
      const button = screen.getByRole("button", { name: /add .+ to cart/i });
      expect(button).toBeDisabled();
    });

    it("displays the call-for-price label instead of the empty fallback string", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Callable Frame"
          productOptions={[]}
          // cf-qyaf + cf-gq2l: priced variant keeps the branch on cf-pdp-g4.
          variants={[{ _id: "v-stub-priced", variant: { priceData: { price: 799 } } }]}
          fallbackImageUrl={undefined}
          fallbackPrice=""
          fallbackPriceCents={0}
        />,
      );
      expect(
        screen.getByText(/call for current pricing/i),
      ).toBeInTheDocument();
    });

    it("does NOT trigger the guard for a normal $799 SKU", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Normal Frame"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$799"
          fallbackPriceCents={79900}
        />,
      );
      const button = screen.getByRole("button", { name: /add .+ to cart/i });
      expect(button).not.toBeDisabled();
      expect(screen.queryByText(/call for current pricing/i)).toBeNull();
    });

    it("treats the $1 boundary as call-for-price (matches Wix Velo isCallForPrice)", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Boundary Frame"
          productOptions={[]}
          // cf-qyaf + cf-gq2l: priced variant stays on cf-pdp-g4 call-for-price.
          variants={[{ _id: "v-stub-priced", variant: { priceData: { price: 799 } } }]}
          fallbackImageUrl={undefined}
          fallbackPrice="$1"
          fallbackPriceCents={100}
        />,
      );
      expect(screen.getByRole("button", { name: /add .+ to cart/i })).toBeDisabled();
      expect(screen.getByText(/call for current pricing/i)).toBeInTheDocument();
    });
  });

  describe("fabricSwatches prop", () => {
    it("renders fabric swatches section when swatches are provided", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Classic Futon"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$799"
          fabricSwatches={[
            { _id: "s1", swatchName: "Ivory", colorFamily: "Neutral" },
            { _id: "s2", swatchName: "Navy", colorFamily: "Blue" },
          ]}
        />,
      );
      expect(screen.getByRole("heading", { name: /available fabrics/i })).toBeInTheDocument();
    });

    it("does not render fabric swatches section when prop is omitted", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Classic Futon"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$799"
        />,
      );
      expect(screen.queryByRole("heading", { name: /available fabrics/i })).toBeNull();
    });

    it("does not render fabric swatches section when prop is empty array", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Classic Futon"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$799"
          fabricSwatches={[]}
        />,
      );
      expect(screen.queryByRole("heading", { name: /available fabrics/i })).toBeNull();
    });

    it("renders error message when fabricSwatchError=true and no swatches", () => {
      render(
        <PdpInteractive
          {...baseProps}
          productName="Classic Futon"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$799"
          fabricSwatches={[]}
          fabricSwatchError={true}
        />,
      );
      expect(screen.getByText(/temporarily unavailable/i)).toBeInTheDocument();
    });
  });

  // P0 regression: simple products (no productOptions, manageVariants=false) were
  // incorrectly shown as OOS. findMatchingVariant returns null for empty selection,
  // so the old `variants.length === 0` fallback always returned false for any
  // product whose Wix payload includes the implicit single-variant record.
  // Fix: fall back to product-level stock.inStock when productOptions is empty.
  describe("inStock fallback for simple products (P0 cf-q9zi)", () => {
    it("Add to Cart is enabled for a simple in-stock product with no variant options", () => {
      render(
        <PdpInteractive
          productId="prod-simple"
          productSlug="daisy-futon"
          productName="Daisy Futon"
          productOptions={[]}
          variants={[
            {
              _id: "v-implicit",
              choices: {},
              variant: { priceData: { formatted: { price: "$1,299" } } },
              stock: { inStock: true },
            },
          ]}
          fallbackImageUrl={undefined}
          fallbackPrice="$1,299"
          fallbackPriceCents={129900}
          stock={{ inStock: true }}
        />,
      );
      const btn = screen.getByRole("button", { name: /add .+ to cart/i });
      expect(btn).not.toBeDisabled();
      expect(screen.queryByText(/out of stock/i)).toBeNull();
    });

    it("Add to Cart is disabled for a simple OOS product", () => {
      render(
        <PdpInteractive
          productId="prod-oos"
          productSlug="sold-out-frame"
          productName="Sold Out Frame"
          productOptions={[]}
          variants={[
            {
              _id: "v-implicit",
              choices: {},
              variant: { priceData: { formatted: { price: "$799" } } },
              stock: { inStock: false },
            },
          ]}
          fallbackImageUrl={undefined}
          fallbackPrice="$799"
          fallbackPriceCents={79900}
          stock={{ inStock: false }}
        />,
      );
      const btn = screen.getByRole("button", { name: /add .+ to cart/i });
      expect(btn).toBeDisabled();
      expect(screen.getByRole("status")).toHaveTextContent(/out of stock/i);
    });

    it("Add to Cart is enabled when product-level stock is absent (untracked)", () => {
      render(
        <PdpInteractive
          productId="prod-untracked"
          productSlug="made-to-order"
          productName="Made to Order"
          productOptions={[]}
          variants={[{ _id: "v-1", choices: {} }]}
          fallbackImageUrl={undefined}
          fallbackPrice="$2,000"
          fallbackPriceCents={200000}
          stock={null}
        />,
      );
      const btn = screen.getByRole("button", { name: /add .+ to cart/i });
      expect(btn).not.toBeDisabled();
    });
  });

  // cfw-1nm: variant state must drive both gallery image (choice media) and
  // cart unit price (variant priceData) — production saw 5 colors clicked
  // with a single image src, and Full/Queen/King with one stuck price.
  describe("variant→media + variant→price binding (cfw-1nm)", () => {
    it("swaps the gallery image when a different color choice is selected (choice media)", async () => {
      const colorOptions: ProductOptionInput[] = [
        {
          name: "Color",
          choices: [
            {
              value: "Cherry",
              description: "Cherry",
              media: { mainMedia: { image: { url: "https://img/cherry.jpg" } } },
            },
            {
              value: "Walnut",
              description: "Walnut",
              media: { mainMedia: { image: { url: "https://img/walnut.jpg" } } },
            },
          ],
        },
      ];
      const colorVariants: VariantInput[] = [
        { _id: "vc", choices: { Color: "Cherry" }, stock: { inStock: true } },
        { _id: "vw", choices: { Color: "Walnut" }, stock: { inStock: true } },
      ];
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston Futon Frame"
          productOptions={colorOptions}
          variants={colorVariants}
          fallbackImageUrl="https://img/fallback.jpg"
          fallbackPrice="$619"
        />,
      );
      expect(screen.getByTestId("pdp-main-image")).toHaveAttribute(
        "src",
        "https://img/cherry.jpg",
      );
      fireEvent.click(screen.getByRole("radio", { name: /color: walnut/i }));
      expect(screen.getByTestId("pdp-main-image")).toHaveAttribute(
        "src",
        "https://img/walnut.jpg",
      );
    });

    // cfw-dnf: regression guard for the production Kingston catalog shape —
    // Frame Color × Size with per-color media on choices AND distinct per-size
    // prices on variants. Both bindings must update independently when their
    // option changes; the bug report observed image stuck on first color and
    // price stuck at $619 across all three sizes.
    it("Kingston-shape (Color × Size): color swaps image AND size updates price independently", () => {
      const kingstonOptions: ProductOptionInput[] = [
        {
          name: "Frame Color",
          choices: [
            {
              value: "Natural",
              description: "Natural",
              media: { mainMedia: { image: { url: "https://img/k-natural.jpg" } } },
            },
            {
              value: "Espresso",
              description: "Espresso",
              media: { mainMedia: { image: { url: "https://img/k-espresso.jpg" } } },
            },
          ],
        },
        {
          name: "Size",
          choices: [
            { value: "Full", description: "Full" },
            { value: "Queen", description: "Queen" },
            { value: "King", description: "King" },
          ],
        },
      ];
      const kingstonVariants: VariantInput[] = [
        {
          _id: "k-natural-full",
          choices: { "Frame Color": "Natural", Size: "Full" },
          variant: { priceData: { price: 619, currency: "USD" } },
          stock: { inStock: true },
        },
        {
          _id: "k-natural-queen",
          choices: { "Frame Color": "Natural", Size: "Queen" },
          variant: { priceData: { price: 719, currency: "USD" } },
          stock: { inStock: true },
        },
        {
          _id: "k-natural-king",
          choices: { "Frame Color": "Natural", Size: "King" },
          variant: { priceData: { price: 819, currency: "USD" } },
          stock: { inStock: true },
        },
        {
          _id: "k-espresso-full",
          choices: { "Frame Color": "Espresso", Size: "Full" },
          variant: { priceData: { price: 619, currency: "USD" } },
          stock: { inStock: true },
        },
        {
          _id: "k-espresso-queen",
          choices: { "Frame Color": "Espresso", Size: "Queen" },
          variant: { priceData: { price: 719, currency: "USD" } },
          stock: { inStock: true },
        },
        {
          _id: "k-espresso-king",
          choices: { "Frame Color": "Espresso", Size: "King" },
          variant: { priceData: { price: 819, currency: "USD" } },
          stock: { inStock: true },
        },
      ];
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston Futon Frame"
          productOptions={kingstonOptions}
          variants={kingstonVariants}
          fallbackImageUrl="https://img/fallback.jpg"
          fallbackPrice="$619"
          fallbackPriceCents={61_900}
        />,
      );
      // Initial: Natural + Full → $619 image and price.
      expect(screen.getByTestId("pdp-main-image")).toHaveAttribute(
        "src",
        "https://img/k-natural.jpg",
      );
      expect(screen.getByTestId("variant-price")).toHaveTextContent("$619");

      // Bug 1 acceptance: changing color swaps the image (price unchanged).
      fireEvent.click(screen.getByRole("radio", { name: /frame color: espresso/i }));
      expect(screen.getByTestId("pdp-main-image")).toHaveAttribute(
        "src",
        "https://img/k-espresso.jpg",
      );
      expect(screen.getByTestId("variant-price")).toHaveTextContent("$619");

      // Bug 2 acceptance: changing size updates the price (image unchanged).
      fireEvent.click(screen.getByRole("radio", { name: /size: queen/i }));
      expect(screen.getByTestId("variant-price")).toHaveTextContent("$719");
      expect(screen.getByTestId("pdp-main-image")).toHaveAttribute(
        "src",
        "https://img/k-espresso.jpg",
      );

      fireEvent.click(screen.getByRole("radio", { name: /size: king/i }));
      expect(screen.getByTestId("variant-price")).toHaveTextContent("$819");
    });

    it("PDP price reflects the selected variant's price (formatted from raw priceData.price)", () => {
      const sizeOptions: ProductOptionInput[] = [
        {
          name: "Size",
          choices: [
            { value: "Full", description: "Full" },
            { value: "King", description: "King" },
          ],
        },
      ];
      const sizeVariants: VariantInput[] = [
        {
          _id: "vfull",
          choices: { Size: "Full" },
          variant: { priceData: { price: 619, currency: "USD" } },
          stock: { inStock: true },
        },
        {
          _id: "vking",
          choices: { Size: "King" },
          variant: { priceData: { price: 899, currency: "USD" } },
          stock: { inStock: true },
        },
      ];
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston Futon Frame"
          productOptions={sizeOptions}
          variants={sizeVariants}
          fallbackImageUrl="https://img/fallback.jpg"
          fallbackPrice="$619"
          fallbackPriceCents={61_900}
        />,
      );
      expect(screen.getByTestId("variant-price")).toHaveTextContent("$619");
      fireEvent.click(screen.getByRole("radio", { name: /size: king/i }));
      expect(screen.getByTestId("variant-price")).toHaveTextContent("$899");
    });
  });

  describe("white-glove widget visibility", () => {
    it("hides white-glove widget when fallbackPriceCents below threshold", () => {
      const { container } = render(
        <PdpInteractive
          {...baseProps}
          fallbackPriceCents={79900}
          productName="Budget Futon"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$799"
        />,
      );
      expect(
        container.querySelector("[data-slot='pdp-white-glove']"),
      ).toBeNull();
    });

    it("shows white-glove widget when whiteGlovePriceCents overrides a zero fallbackPriceCents", () => {
      render(
        <PdpInteractive
          {...baseProps}
          fallbackPriceCents={0}
          whiteGlovePriceCents={297_800}
          productName="Ranchero Murphy Cabinet Bed"
          productOptions={[]}
          // cf-qyaf + cf-gq2l: the whiteGlovePriceCents override path is
          // only meaningful for variant-priced products where the base
          // priceData.price is $0 but priceRange.maxValue is a real number.
          // A priced variant keeps PdpInteractive on the normal-PDP branch
          // where the white-glove widget renders. The all-$0 (or no-variants)
          // case routes to the in-store-only CTA and intentionally hides
          // white-glove.
          variants={[{ _id: "v-stub-priced", variant: { priceData: { price: 2978 } } }]}
          fallbackImageUrl={undefined}
          fallbackPrice="$2,978"
        />,
      );
      expect(
        screen.getByRole("region", { name: /free white-glove delivery/i }),
      ).toBeInTheDocument();
    });

    it("shows white-glove widget when fallbackPriceCents alone meets threshold", () => {
      render(
        <PdpInteractive
          {...baseProps}
          fallbackPriceCents={279_800}
          productName="Daisy Premium Futon"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$2,798"
        />,
      );
      expect(
        screen.getByRole("region", { name: /free white-glove delivery/i }),
      ).toBeInTheDocument();
    });
  });

  describe("media-area branch coverage (cfw-l0m)", () => {
    it("falls back to a gray placeholder when neither galleryImages, variant media, nor fallbackImageUrl yield a URL", () => {
      // Hits the third media-area branch: no gallery + no resolvable image
      // URL → bg-cf-sand placeholder div. Existing tests cover the gallery
      // path (galleryImages provided) and the fallback-img path
      // (fallbackImageUrl provided); this completes the branch coverage on
      // the cfw-l0m diff.
      const { container } = render(
        <PdpInteractive
          {...baseProps}
          productName="Carolina Classic Futon"
          productOptions={[]}
          variants={[]}
          fallbackPrice="from $799"
          // Branch under test is "no resolvable image URL" — pass undefined
          // explicitly (the prop is required-but-nullable in the contract).
          fallbackImageUrl={undefined}
        />,
      );
      expect(screen.queryByTestId("pdp-main-image")).toBeNull();
      const mediaSlot = container.querySelector('[data-slot="pdp-media"]');
      const placeholder = mediaSlot?.querySelector("div.bg-cf-sand");
      expect(placeholder).not.toBeNull();
      expect(placeholder?.className).toContain("aspect-square");
    });

    it("renders the no-gallery <img> with object-contain when only fallbackImageUrl is provided", () => {
      // Pins the cfw-l0m className contract: object-contain (not object-cover)
      // on the no-gallery <img> path so a future revert to cover trips this
      // assertion alongside the source-grep pin in cfw-l0m-gallery-fit.test.ts.
      render(
        <PdpInteractive
          {...baseProps}
          productName="Carolina Classic Futon"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl="https://img/only-fallback.jpg"
          fallbackPrice="$799"
        />,
      );
      const img = screen.getByTestId("pdp-main-image");
      expect(img.className).toContain("object-contain");
      expect(img.className).not.toContain("object-cover");
    });
  });

  // cf-rrhj: gallery-path image swap — pins the two data bugs that survived the
  // cf-6qqa merge. All previous variant-swap tests use the no-gallery <img> path;
  // production uses PdpGallery. This block exercises the gallery path so a
  // regression in activeUrl propagation trips a test instead of Playwright audit.
  describe("cf-rrhj: gallery-path image swap on swatch click", () => {
    it("updates hero when a finish swatch is clicked — variant-level media, gallery path", () => {
      const finishOptions: ProductOptionInput[] = [
        {
          name: "Finish",
          choices: [
            { value: "Cherry", description: "Cherry" }, // no choice media
            { value: "Walnut", description: "Walnut" }, // no choice media
          ],
        },
      ];
      const finishVariants: VariantInput[] = [
        {
          _id: "v-cherry",
          choices: { Finish: "Cherry" },
          variant: { priceData: { formatted: { price: "$619" } } },
          stock: { inStock: true },
          media: { mainMedia: { image: { url: "https://img/cherry-frame.jpg" } } },
        },
        {
          _id: "v-walnut",
          choices: { Finish: "Walnut" },
          variant: { priceData: { formatted: { price: "$619" } } },
          stock: { inStock: true },
          media: { mainMedia: { image: { url: "https://img/walnut-frame.jpg" } } },
        },
      ];
      const galleryImages = [
        { url: "https://img/gallery-front.jpg", alt: "Front view" },
        { url: "https://img/gallery-side.jpg", alt: "Side view" },
      ];
      render(
        <PdpInteractive
          {...baseProps}
          productName="Kingston Futon Frame"
          productOptions={finishOptions}
          variants={finishVariants}
          galleryImages={galleryImages}
          fallbackImageUrl="https://img/fallback.jpg"
          fallbackPrice="$619"
        />,
      );
      expect(
        screen.getByTestId("pdp-main-image").getAttribute("src"),
      ).toContain("cherry-frame");
      fireEvent.click(screen.getByRole("radio", { name: /finish: walnut/i }));
      expect(
        screen.getByTestId("pdp-main-image").getAttribute("src"),
      ).toContain("walnut-frame");
    });

    it("updates hero via mediaItems alt-text match when no choice or variant media exists", () => {
      const finishOptions: ProductOptionInput[] = [
        {
          name: "Finish",
          choices: [
            { value: "Cherry", description: "Cherry" },
            { value: "Walnut", description: "Walnut" },
          ],
        },
      ];
      const finishVariants: VariantInput[] = [
        { _id: "v-cherry", choices: { Finish: "Cherry" }, stock: { inStock: true } },
        { _id: "v-walnut", choices: { Finish: "Walnut" }, stock: { inStock: true } },
      ];
      const galleryImages = [{ url: "https://img/gallery-front.jpg", alt: "Front" }];
      const mediaItems = [
        {
          image: { url: "https://img/walnut-photo.jpg", altText: "walnut finish" },
          title: "",
          mediaType: "image" as const,
        },
        {
          image: { url: "https://img/cherry-photo.jpg", altText: "cherry finish" },
          title: "",
          mediaType: "image" as const,
        },
      ];
      render(
        <PdpInteractive
          {...baseProps}
          productName="Rennala Futon Frame"
          productOptions={finishOptions}
          variants={finishVariants}
          galleryImages={galleryImages}
          mediaItems={mediaItems}
          fallbackImageUrl="https://img/fallback.jpg"
          fallbackPrice="$619"
        />,
      );
      fireEvent.click(screen.getByRole("radio", { name: /finish: walnut/i }));
      expect(
        screen.getByTestId("pdp-main-image").getAttribute("src"),
      ).toContain("walnut-photo");
    });
  });
});

// cfw-o1g: PDP gallery hero enlarged to 7/12 cols, thumbnails below hero.
describe("PdpInteractive — gallery layout (cfw-o1g)", () => {
  it("outer grid uses 12 columns at lg+ so gallery can take 7/12", () => {
    const { container } = render(
      <PdpInteractive
        {...baseProps}
        productName="Kingston"
        productOptions={[]}
        variants={[]}
        fallbackImageUrl="https://img/a.jpg"
        fallbackPrice="$619"
      />,
    );
    const grid = container.firstElementChild as HTMLElement;
    expect(grid.className).toContain("lg:grid-cols-12");
  });

  it("media slot spans 7 of 12 columns at lg+", () => {
    const { container } = render(
      <PdpInteractive
        {...baseProps}
        productName="Kingston"
        productOptions={[]}
        variants={[]}
        fallbackImageUrl="https://img/a.jpg"
        fallbackPrice="$619"
      />,
    );
    const media = container.querySelector('[data-slot="pdp-media"]') as HTMLElement;
    expect(media.className).toContain("lg:col-span-7");
  });

  it("details slot spans 5 of 12 columns at lg+", () => {
    const { container } = render(
      <PdpInteractive
        {...baseProps}
        productName="Kingston"
        productOptions={[]}
        variants={[]}
        fallbackImageUrl="https://img/a.jpg"
        fallbackPrice="$619"
      />,
    );
    const details = container.querySelector('[data-slot="pdp-details"]') as HTMLElement;
    expect(details.className).toContain("lg:col-span-5");
  });

  it("gallery thumbnails appear below the main image in DOM order", () => {
    const galleryImages = [
      { url: "https://img/a.jpg", alt: "Front" },
      { url: "https://img/b.jpg", alt: "Side" },
    ];
    const { container } = render(
      <PdpInteractive
        {...baseProps}
        productName="Kingston"
        productOptions={[]}
        variants={[]}
        fallbackImageUrl="https://img/a.jpg"
        fallbackPrice="$619"
        galleryImages={galleryImages}
      />,
    );
    const gallery = container.querySelector('[data-slot="pdp-gallery"]')!;
    const mainImage = gallery.querySelector('[data-testid="pdp-main-image"]')!;
    const thumblist = gallery.querySelector('[role="tablist"]')!;
    expect(mainImage).not.toBeNull();
    expect(thumblist).not.toBeNull();
    // Thumblist must follow the main image in the DOM (below, not to the left).
    const pos = mainImage.compareDocumentPosition(thumblist);
    expect(pos & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

// cf-devt: slug-based in-store-only guard — Asheville/Sedona frames + Mesa 1000/3000/5000
describe("cf-devt — in-store-only slug override", () => {
  const inStoreOnlySlugs = [
    "asheville-futon-frame",
    "sedona-futon-frame",
    "mesa-1000-mattress",
    "mesa-3000-mattress",
    "mesa-5000-mattress",
  ];

  it.each(inStoreOnlySlugs)(
    "slug=%s: shows showroom CTA and hides ATC button regardless of price",
    (slug) => {
      render(
        <PdpInteractive
          productId="prod-iso"
          productSlug={slug}
          productName="Test Product"
          productOptions={[]}
          variants={[]}
          fallbackImageUrl={undefined}
          fallbackPrice="$799"
          fallbackPriceCents={79900}
        />,
      );
      expect(screen.queryByRole("button", { name: /add .+ to cart/i })).toBeNull();
      expect(screen.getByTestId("pdp-in-store-only")).toBeInTheDocument();
    },
  );

  it("non-in-store-only slug at real price keeps ATC visible", () => {
    render(
      <PdpInteractive
        productId="prod-real"
        productSlug="kingston-futon-frame"
        productName="Kingston Futon Frame"
        productOptions={[]}
        variants={[]}
        fallbackImageUrl={undefined}
        fallbackPrice="$799"
        fallbackPriceCents={79900}
      />,
    );
    expect(screen.getByRole("button", { name: /add .+ to cart/i })).toBeInTheDocument();
    expect(screen.queryByTestId("pdp-in-store-only")).toBeNull();
  });
});
