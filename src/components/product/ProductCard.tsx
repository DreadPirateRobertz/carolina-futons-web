"use client";

import Link from "next/link";
import { m, useReducedMotion } from "framer-motion";

import { formatPlpPrice } from "@/lib/product/plp-price";
import { normalizeWixPrice } from "@/lib/format/price";
import { getPlpCardImages } from "@/lib/product/plp-card-images";
import { AddToCompareButton } from "@/components/compare/AddToCompareButton";
import { PdpProductBadges } from "@/components/product/PdpProductBadges";
import { ProductCardImage } from "@/components/product/ProductCardImage";
import { ProductCardSwatchRow } from "@/components/product/ProductCardSwatchRow";
import { QuickViewButton } from "@/components/product/QuickViewButton";
import type { ColorChoice } from "@/lib/product/color-options";
import type { WixProduct } from "@/lib/wix/products";
import type { ProductBadgeType } from "@/lib/wix/product-badges";

function hasDiscount(product: WixProduct): boolean {
  const price = product.priceData?.price;
  const discounted = product.priceData?.discountedPrice;
  return (
    typeof price === "number" &&
    typeof discounted === "number" &&
    discounted < price
  );
}

function hasRange(product: WixProduct): boolean {
  const min = product.priceRange?.minValue;
  const max = product.priceRange?.maxValue;
  return typeof min === "number" && typeof max === "number" && max > 0;
}

// Phase 7 hover/focus motion budget (pointer or keyboard triggers the same
// branch for a11y parity):
//   - card lift: y 0 → -4px, 200ms ease-out (cf-card-hover-lift)
//   - card shadow-sm → shadow-lg on hover/focus-within (CSS, not framer —
//     shadow is safe under reduced-motion so we keep it even when transforms
//     are suppressed)
//   - primary image zoom 1.00 → 1.03 via group-hover:/group-focus-within:
//     (CSS, suppressed under reduced-motion for vestibular safety)
//   - secondary image cross-fades in at 100% opacity when product has ≥2 images
//   - cf-cta accent strip scales from 0 → 100% width at the card bottom
// Reduced-motion: opacity tint + shadow only (no transform), vestibular-safe.
// Keyboard and pointer both drive the SAME whileHover/whileFocus variant so
// focus-visible ring users get the same affordance.
const MOTION_DURATION_SEC = 0.2;
const MOTION_Y_PX = -4;
const REDUCED_OPACITY = 0.92;

// Default `sizes` matches the PLP /shop/[category] 4-col grid (the LCP-critical
// surface): 25vw on desktop, 33vw on tablet, 50vw on mobile. Featured strip
// (6-col desktop) passes a tighter override.
const DEFAULT_PLP_SIZES =
  "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw";

// `priority` marks above-fold cards so next/image emits fetchpriority="high"
// + loading="eager" (LCP win, especially on PLP grids where the first product
// card image is the LCP element). Cards below the fold default to lazy.
// Callers should pass priority for the first N visible cards (~3 on the
// Featured strip, ~4 on PLP).
export function ProductCard({
  product,
  priority = false,
  sizes = DEFAULT_PLP_SIZES,
  badges,
  colorChoices,
}: {
  product: WixProduct;
  priority?: boolean;
  sizes?: string;
  badges?: readonly ProductBadgeType[];
  /**
   * Optional color choices for the "Available in N colors" badge + dot strip.
   * Server-side enrichment (see lib/product/enrich-colors.ts) populates this
   * for surfaces that want it; PLP grids without enrichment leave it
   * undefined and the badge is omitted.
   */
  colorChoices?: ReadonlyArray<ColorChoice>;
}) {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const href = product.slug ? `/products/${product.slug}` : "#";
  const { primary, secondary } = getPlpCardImages(product);
  const showStrikethrough = hasDiscount(product) && !hasRange(product);
  const hasSecondary = secondary !== null;
  // cf-30d5: product.ribbon is Wix's built-in label field (set in Wix admin).
  // Fall back to "Sale" when discountedPrice < price and no ribbon is set.
  const badgeText = product.ribbon?.trim() || (hasDiscount(product) ? "Sale" : null);
  const badgeIsDiscount = badgeText?.toLowerCase().includes("sale") || badgeText?.toLowerCase() === "clearance";

  const hoverVariant = prefersReducedMotion
    ? { opacity: REDUCED_OPACITY, y: 0 }
    : { opacity: 1, y: MOTION_Y_PX };

  // PLP review badge intentionally absent (cfw-49h, v1): per-product ratings
  // don't exist in Google Business Profile (location-wide only). The location
  // aggregate renders on the PDP via PdpReviews instead.

  return (
    <m.div
      data-slot="product-card"
      data-has-secondary={hasSecondary ? "true" : "false"}
      data-reduced-motion={prefersReducedMotion ? "true" : "false"}
      // cf-id20: namespaced `group/card` so the corner buttons (compare,
      // quick-view) can reveal on hover/focus of the entire card surface,
      // not just the inner Link.
      className="group/card relative overflow-hidden rounded-lg border border-zinc-200 shadow-sm transition-shadow duration-200 hover:border-zinc-400 hover:shadow-lg focus-within:border-zinc-400 focus-within:shadow-lg dark:border-zinc-700 dark:bg-zinc-800 dark:hover:border-zinc-500 dark:focus-within:border-zinc-500"
      initial={{ opacity: 1, y: 0 }}
      whileHover={hoverVariant}
      whileFocus={hoverVariant}
      transition={{ duration: MOTION_DURATION_SEC, ease: "easeOut" }}
    >
      <Link
        href={href}
        className="group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-cta focus-visible:ring-offset-2"
      >
        <div className="relative aspect-square w-full overflow-hidden rounded-t-lg bg-zinc-100 dark:bg-zinc-700">
          {badgeText ? (
            <span
              data-testid="product-badge"
              aria-label={badgeText}
              className={`absolute left-2 top-2 z-10 rounded-full px-2 py-0.5 text-xs font-semibold text-white ${badgeIsDiscount ? "bg-red-600" : "bg-cf-cta"}`}
            >
              {badgeText}
            </span>
          ) : null}
          {primary ? (
            <>
              <ProductCardImage
                src={primary}
                alt={product.name ?? ""}
                data-slot="product-card-primary-image"
                fill
                sizes={sizes}
                priority={priority}
                // cf-3b6j: contain (not cover) so the whole product is visible
                // on PLP cards. Cover combined with the hover scale-1.03 was
                // double-cropping non-square product photos — Stilgar's "over-
                // zoomed" complaint. The aspect-square wrapper's bg-zinc-100
                // handles letterbox bars when product photos aren't square.
                //
                // cf-k2zm: wrapped in ProductCardImage so a Wix-CDN 403 swaps
                // to a branded placeholder instead of the broken-image icon.
                className={
                  prefersReducedMotion
                    ? "object-contain"
                    : "object-contain transition-transform duration-200 ease-out group-hover:scale-[1.03] group-focus-within:scale-[1.03]"
                }
              />
              {hasSecondary && secondary && !prefersReducedMotion ? (
                <ProductCardImage
                  src={secondary}
                  alt=""
                  aria-hidden="true"
                  data-slot="product-card-secondary-image"
                  fill
                  sizes={sizes}
                  loading="lazy"
                  // cf-3b6j: match primary above — contain not cover.
                  // cf-k2zm: same defensive fallback as the primary.
                  className="object-contain opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100"
                />
              ) : null}
            </>
          ) : null}
        </div>
        <div className="p-4">
          <h2 className="text-base font-medium dark:text-zinc-100">{product.name}</h2>
          {badges && badges.length > 0 && (
            <div className="mt-1">
              <PdpProductBadges badges={badges} />
            </div>
          )}
          {showStrikethrough ? (
            // cf-6zba: cf-gm5d (2b348907) routed getSelectedPrice +
            // formatPlpPrice through normalizeWixPrice ("$619.00" → "$619")
            // but missed the strikethrough branch here. ProductCard sale
            // cards still leaked "$619.00" while every other surface said
            // "$619" — that's the inconsistency the mayor's cf-6zba diag
            // surfaced.
            <div className="mt-1 flex items-center gap-2 text-sm">
              <span className="line-through text-zinc-400 dark:text-zinc-400">
                {normalizeWixPrice(product.priceData?.formatted?.price ?? "")}
              </span>
              <span className="font-medium text-red-600 dark:text-red-400">
                {normalizeWixPrice(product.priceData?.formatted?.discountedPrice ?? "")}
              </span>
            </div>
          ) : (
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
              {formatPlpPrice(product)}
            </p>
          )}
          {colorChoices && colorChoices.length > 0 ? (
            <ProductCardSwatchRow choices={colorChoices} />
          ) : null}
        </div>
        {/* cf-cta accent strip: scales from 0 → full width on hover/focus,
            reveal-on-intent. Under reduced-motion we render nothing so the
            card surface is fully static for vestibular-sensitive users. */}
        {!prefersReducedMotion ? (
          <span
            data-slot="product-card-accent"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-cf-cta transition-transform duration-200 ease-out group-hover:scale-x-100 group-focus-within:scale-x-100"
          />
        ) : null}
      </Link>
      {product.slug ? (
        // cf-7ofg + Stilgar 2026-05-24: Compare button at BOTTOM-right of
        // image area (not card root). The prior `bottom-12 right-2` anchor
        // measured from card bottom and got pushed UP into the <h2> title by
        // cards with extra rows (badges, strikethrough price, swatch row).
        // The interim `top-12` (under QuickView) fix worked but Stilgar
        // wanted bottom-right specifically.
        //
        // Trick: an invisible aspect-square overlay sized to match the
        // image area (image is aspect-square; this overlay matches its
        // bounding box). Compare sits bottom-2/right-2 INSIDE that overlay,
        // so it always anchors to image-bottom regardless of how tall the
        // text section grows. pointer-events-none on the overlay; pointer-
        // events-auto restored on the button itself so clicks reach it.
        //
        // cf-id20: hide on fine-pointer (mouse) devices until card is
        // hovered or focus-within. Touch devices keep buttons visible
        // (no hover affordance). focus-within preserves keyboard nav.
        <div
          data-slot="compare-overlay"
          className="pointer-events-none absolute inset-x-0 top-0 aspect-square w-full"
        >
          <div className="pointer-events-auto absolute bottom-2 right-2 z-10 pointer-fine:opacity-0 pointer-fine:transition-opacity pointer-fine:duration-150 pointer-fine:group-hover/card:opacity-100 pointer-fine:group-focus-within/card:opacity-100">
            <AddToCompareButton slug={product.slug} />
          </div>
        </div>
      ) : null}
      {product.slug ? (
        // Top-right quick-view trigger; sibling of Link to avoid nested-anchor
        // semantics and to keep card-click → PDP navigation intact.
        // cf-id20: same hover/focus reveal as the compare button above.
        <div className="absolute right-2 top-2 z-10 pointer-fine:opacity-0 pointer-fine:transition-opacity pointer-fine:duration-150 pointer-fine:group-hover/card:opacity-100 pointer-fine:group-focus-within/card:opacity-100">
          <QuickViewButton slug={product.slug} productName={product.name ?? ""} />
        </div>
      ) : null}
    </m.div>
  );
}
