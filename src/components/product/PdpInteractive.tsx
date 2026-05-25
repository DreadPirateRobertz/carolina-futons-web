"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";

import {
  AddToCartButton,
  type AddToCartButtonProps,
} from "@/components/cart/AddToCartButton";
import { AddToCompareButton } from "@/components/compare/AddToCompareButton";
import { PdpGallery, type GalleryImage } from "@/components/product/PdpGallery";
import { PdpShippingEstimate } from "@/components/product/PdpShippingEstimate";
import { PdpStickyCta } from "@/components/product/PdpStickyCta";
import { PdpStockBadge } from "@/components/product/PdpStockBadge";
import { ProductInventoryBadge } from "@/components/product/ProductInventoryBadge";
import { QuantityStepper } from "@/components/product/QuantityStepper";
import { PdpProductBadges } from "@/components/product/PdpProductBadges";
import type { ProductBadgeType } from "@/lib/wix/product-badges";
import { PdpFabricSwatches } from "@/components/product/PdpFabricSwatches";
import { PdpInStoreOnlyCta } from "@/components/product/PdpInStoreOnlyCta";
import { PdpWhiteGlove } from "@/components/product/PdpWhiteGlove";
import { PdpWishlistButton } from "@/components/product/PdpWishlistButton";
import { PdpTrustSignals } from "@/components/product/PdpTrustSignals";
import { VariantPicker } from "@/components/product/VariantPicker";

// cf-u67q: pull below-the-fold PDP affordances behind next/dynamic so they
// stay in the SSR HTML (no SEO/UX regression) but get split out of the
// initial client chunk. Cuts the main-thread script-evaluation cost on PDP
// load, which dominated TBT in the pre-cutover Lighthouse audit.
//
// Components asserted on directly by PdpInteractive.test.tsx (PdpStickyCta,
// PdpFabricSwatches, PdpWhiteGlove) intentionally stay as static imports —
// the existing test harness asserts their rendered subtree synchronously,
// and rewiring those tests to await dynamic resolution is out of scope for
// this perf fix. The remaining four still ship in their own chunks, which
// is where the long-tail cost lives.
const BnplWidget = dynamic(() =>
  import("@/components/product/BnplWidget").then((m) => ({
    default: m.BnplWidget,
  })),
);
const PdpNotifyMe = dynamic(() =>
  import("@/components/product/PdpNotifyMe").then((m) => ({
    default: m.PdpNotifyMe,
  })),
);
const PriceLockGuarantee = dynamic(() =>
  import("@/components/product/PriceLockGuarantee").then((m) => ({
    default: m.PriceLockGuarantee,
  })),
);
import type { StockBadgeInput } from "@/lib/product/stock-badge-state";
import type { SwatchItem } from "@/lib/swatch-request/swatch-request-schema";
import {
  findMatchingVariant,
  getSelectedImageUrl,
  getSelectedPrice,
  getSelectedPriceCents,
  hydrateFromSearch,
  initialSelection,
  isSelectionComplete,
  isVariantInStock,
  type ChoiceSelection,
  type GalleryMediaItem,
  type ProductOptionInput,
  type VariantInput,
} from "@/lib/product/variant-selection";
import {
  CALL_FOR_PRICE_TEXT,
  isCallForPriceCents,
  isInStoreOnly,
  isInStoreOnlySlug,
} from "@/lib/product/call-for-price";
import { wixImageUrl } from "@/lib/wix/wix-image";

function resolveInStock(
  selectedVariant: ReturnType<typeof findMatchingVariant>,
  productOptions: ReadonlyArray<ProductOptionInput>,
  stock: StockBadgeInput | null | undefined,
): boolean {
  if (selectedVariant) return isVariantInStock(selectedVariant);
  // Simple product (no options) — fall back to product-level stock.
  if (productOptions.length === 0) return stock?.inStock !== false;
  // Variant product with incomplete selection — disabled independently via
  // !selectionComplete so this value is never used to block a purchase.
  return false;
}

export type PdpInteractiveProps = {
  productId: string;
  productSlug: string;
  productName: string;
  productOptions: ReadonlyArray<ProductOptionInput>;
  variants: ReadonlyArray<VariantInput>;
  fallbackImageUrl: string | undefined;
  fallbackPrice: string;
  fallbackPriceCents: number;
  // For manageVariants products priceData.price = 0; pass priceRange.maxValue here
  // so the white-glove widget shows for high-end variant products (cf-kcnu GAP-2).
  whiteGlovePriceCents?: number;
  galleryImages?: ReadonlyArray<GalleryImage>;
  // cfw-88r: raw Wix media.items[] passed through so getSelectedImageUrl can
  // fall back to title/altText matching when per-choice media is missing.
  mediaItems?: ReadonlyArray<GalleryMediaItem>;
  // cfw-x3w: 360° spin frames (sorted by index) extracted upstream from
  // mediaItems via extractSpinFrames. Empty/undefined disables the toggle.
  spinImages?: ReadonlyArray<string>;
  stock?: StockBadgeInput | null;
  badges?: readonly ProductBadgeType[];
  fabricSwatches?: SwatchItem[];
  fabricSwatchError?: boolean;
  weightLbs?: number;
  palletized?: boolean;
};

export function PdpInteractive({
  productId,
  productSlug,
  productName,
  productOptions,
  variants,
  fallbackImageUrl,
  fallbackPrice,
  fallbackPriceCents,
  whiteGlovePriceCents,
  galleryImages,
  mediaItems,
  spinImages,
  stock,
  badges,
  fabricSwatches,
  fabricSwatchError,
  weightLbs,
  palletized,
}: PdpInteractiveProps) {
  const searchParams = useSearchParams();
  // cf-rrhj: hydrate from URL params so the hero image matches VariantPicker's
  // initial selection on first paint. Without this, PdpInteractive starts at the
  // catalog default while VariantPicker seeds from ?finish=walnut — the hero
  // showed the wrong variant image until the first swatch click.
  //
  // Intentional duplication: VariantPicker holds its own selection for
  // price/stock display and URL sync. The two stay in sync via onSelectionChange.
  const [selection, setSelection] = useState<ChoiceSelection>(() =>
    hydrateFromSearch(
      initialSelection(productOptions, variants),
      productOptions,
      new URLSearchParams(searchParams?.toString() ?? ""),
    ),
  );
  // cf-pdp-g1 (cf-lc1c G-1): per-PDP quantity. Wix Velo PDP had +/− buttons
  // with clampQuantity(MIN_QUANTITY=1, MAX_QUANTITY=99); cfw was passing
  // qty=1 unconditionally so multi-unit orders required N round-trips.
  const [quantity, setQuantity] = useState<number>(1);
  const primaryCtaRef = useRef<HTMLDivElement>(null);
  // Seed `true` (primary visible) for two reasons: (1) avoids a first-paint
  // flash of the sticky bar before the observer's first callback fires on the
  // client; (2) keeps the sticky bar absent during SSR and any environment
  // without IntersectionObserver (old browsers, jsdom without the polyfill) —
  // since the effect below bails, `primaryInView` stays `true` and the bar
  // stays hidden. An accidental seed of `false` here would render a hard-coded
  // sticky bar for every SSR + no-IO user, which is worse than no bar at all.
  const [primaryInView, setPrimaryInView] = useState(true);

  useEffect(() => {
    const el = primaryCtaRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setPrimaryInView(entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const imageUrl = getSelectedImageUrl(
    variants,
    selection,
    fallbackImageUrl,
    productOptions,
    mediaItems,
  );
  const selectedPrice = getSelectedPrice(variants, selection, fallbackPrice);
  const selectedPriceCents = getSelectedPriceCents(variants, selection, fallbackPriceCents);
  const selectedVariant = findMatchingVariant(variants, selection);
  // cf-pdp-g4 (cf-lc1c G-4): mirrors Wix Velo isCallForPrice — products
  // with priceData.price <= $1 (catalogPriceFix placeholder per cf-3pwy F1)
  // are call-for-price. We swap the displayed price + suppress the cart
  // action so the customer can't add a $0 line item.
  const callForPrice = isCallForPriceCents(selectedPriceCents);
  // cf-qyaf / cf-gq2l: in-store-only short-circuit. Originally Mesa
  // 1000/3000/5000 had $0 base + zero variants; godfrey (cf-gq2l) showed
  // Mesa 5000 picked up cosmetic fabric-color variants whose priceData is
  // still all-$0. The widened isInStoreOnly(cents, variants) inspects
  // every variant's priceData.price — if none exceeds $1, the product is
  // still in-store-only and we swap the buy-box CTA. Compute from
  // SSR-time fallbackPriceCents so the first paint is correct without a
  // flash of the cart UX while VariantPicker hydrates.
  const inStoreOnly = isInStoreOnly(fallbackPriceCents, variants) || isInStoreOnlySlug(productSlug);
  const selectionComplete =
    productOptions.length === 0 || isSelectionComplete(productOptions, selection);
  const inStock = resolveInStock(selectedVariant, productOptions, stock);
  // cfw-6bp: low-stock urgency cue. Prefers the selected variant's
  // stockStatus.quantity; falls back to product-level when the product has no
  // variants. Stays null when nothing tracked, which makes the badge a no-op.
  const lowStockQuantity =
    selectedVariant?.stock?.quantity ??
    (productOptions.length === 0 ? stock?.quantity ?? null : null);
  const variantLabel = Object.entries(selection)
    .map(([k, v]) => `${k}: ${v}`)
    .join(", ");

  const disabledReason = callForPrice
    ? CALL_FOR_PRICE_TEXT
    : !selectionComplete
      ? "Select options to continue"
      : !inStock
        ? "Out of stock"
        : undefined;

  // Shared by the primary CTA and the sticky bar so both invoke the same
  // cart action with identical props. Typed against AddToCartButton's own
  // prop type to catch drift if the button contract changes.
  const addToCartProps: AddToCartButtonProps = {
    productId,
    productName,
    variantId: selectedVariant?._id ?? undefined,
    variantLabel: variantLabel || undefined,
    options: selection,
    imageUrl,
    productUrl: `/products/${productSlug}`,
    unitPriceCents: selectedPriceCents,
    // cf-pdp-g4: swap the display label so the sticky-CTA + cart line
    // both surface "Call for current pricing" instead of "$0.00".
    formattedUnitPrice: callForPrice ? CALL_FOR_PRICE_TEXT : selectedPrice,
    // cf-pdp-g1: thread the per-PDP qty through to the cart action.
    quantity,
    disabled: callForPrice || !selectionComplete || !inStock,
    disabledReason,
  };

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
      <div data-slot="pdp-media" className="lg:col-span-7">
        {galleryImages && galleryImages.length > 0 ? (
          <PdpGallery
            images={galleryImages}
            productName={productName}
            activeUrl={imageUrl}
            // cf-pdp-g2.fu2: pass a variant-specific alt so screen readers
            // hear "Kingston Futon — Color: Bryan Charcoal" instead of the
            // generic productName when activeUrl synthesizes a main image
            // outside the gallery thumb strip. Falls back to productName
            // inside PdpGallery if undefined.
            activeAlt={
              variantLabel ? `${productName} — ${variantLabel}` : undefined
            }
            spinImages={spinImages}
          />
        ) : imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={wixImageUrl(imageUrl, 600, 600)}
            alt={productName}
            data-testid="pdp-main-image"
            // cfw-vxb: PDP LCP candidate (no-gallery fallback path). Mirrors
            // the priority hints on PdpGallery's main image so single-image
            // products get the same LCP boost.
            fetchPriority="high"
            loading="eager"
            decoding="async"
            // cfw-l0m: contain not cover — match PdpGallery main image and
            // show the whole product at the no-gallery fallback path too.
            className="aspect-square w-full max-h-[80vw] sm:max-h-none rounded-lg object-contain"
          />
        ) : (
          <div className="aspect-square w-full max-h-[80vw] sm:max-h-none rounded-lg bg-cf-sand" />
        )}
      </div>
      <div data-slot="pdp-details" className="lg:col-span-5 space-y-6">
        {/* cf-qzin: sr-only h1 lives in layout.tsx (outside Suspense boundary)
            for crawlers. This <p> is the visible product name — it renders as
            body text in the AT so screen readers encounter the sr-only h1 as
            the primary heading without the name being announced twice as h1. */}
        <p className="font-heading text-3xl font-semibold tracking-tight text-cf-espresso">
          {productName}
        </p>
        {badges && badges.length > 0 && <PdpProductBadges badges={badges} />}
        <PdpStockBadge stock={stock} />
        {inStock ? <ProductInventoryBadge quantity={lowStockQuantity} /> : null}
        {inStoreOnly ? (
          // cf-qyaf: render the showroom CTA in place of the entire cart
          // stack. We keep wishlist + fabric swatches (informational) but
          // hide ATC, qty stepper, BnplWidget, PriceLockGuarantee,
          // AddToCompareButton, white-glove + shipping widgets (all of
          // which need a real price to be meaningful) and the sticky CTA.
          <>
            <PdpInStoreOnlyCta />
            {(fabricSwatches && fabricSwatches.length > 0) ||
            fabricSwatchError ? (
              <PdpFabricSwatches
                swatches={fabricSwatches ?? []}
                productSlug={productSlug}
                error={fabricSwatchError}
              />
            ) : null}
            <PdpWishlistButton
              productId={productId}
              productName={productName}
              price={fallbackPriceCents / 100}
              productSlug={productSlug}
              imageUrl={fallbackImageUrl}
            />
          </>
        ) : (
          <>
            <VariantPicker
              productOptions={productOptions}
              variants={variants}
              fallbackPrice={fallbackPrice}
              onSelectionChange={(next) => setSelection(next)}
            />
            <BnplWidget unitPriceCents={selectedPriceCents} />
            <PriceLockGuarantee productSlug={productSlug} />
            {(fabricSwatches && fabricSwatches.length > 0) ||
            fabricSwatchError ? (
              <PdpFabricSwatches
                swatches={fabricSwatches ?? []}
                productSlug={productSlug}
                error={fabricSwatchError}
              />
            ) : null}
            {selectionComplete && !inStock && (
              <PdpNotifyMe productId={productId} />
            )}
            <div
              ref={primaryCtaRef}
              data-slot="pdp-primary-cta"
              className="flex flex-wrap items-center gap-3"
            >
              {/* cf-pdp-g1: qty stepper renders alongside the primary CTA so
                  the customer can pick quantity without opening the cart. The
                  stepper is disabled when the add-to-cart button is disabled
                  (out-of-stock or incomplete variant selection) so it can't
                  suggest a state the cart action would reject. */}
              <QuantityStepper
                value={quantity}
                onChange={setQuantity}
                productName={productName}
                disabled={!selectionComplete || !inStock}
              />
              <AddToCartButton {...addToCartProps} className="flex-1 min-w-0" />
              <PdpWishlistButton
                productId={productId}
                productName={productName}
                price={fallbackPriceCents / 100}
                productSlug={productSlug}
                imageUrl={fallbackImageUrl}
              />
            </div>
            <AddToCompareButton slug={productSlug} />
            <PdpTrustSignals />
            <PdpWhiteGlove
              unitPriceCents={whiteGlovePriceCents ?? fallbackPriceCents}
            />
            <PdpShippingEstimate weightLbs={weightLbs} palletized={palletized} />
          </>
        )}
      </div>
      {inStoreOnly ? null : (
        <PdpStickyCta
          visible={!primaryInView}
          productName={productName}
          formattedPrice={selectedPrice}
        >
          {(quantity, dismiss) => (
            <AddToCartButton
              {...addToCartProps}
              quantity={quantity}
              onAdded={dismiss}
            />
          )}
        </PdpStickyCta>
      )}
    </div>
  );
}
