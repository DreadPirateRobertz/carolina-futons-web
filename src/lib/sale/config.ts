// cf-ogzg: centralized sale copy/config — promo code, end date, CTA href, and
// featured products for SaleLightbox. Extracted here so a copy update is a
// single-file change rather than hunting through the lightbox component.
//
// ARCHITECTURE (cf-ogzg unification):
//   /shop/sale PLP        → Wix 'sale' collection (Brenda-managed)
//   /shop/mattresses-sale → Wix 'mattresses-sale' collection (Brenda-managed)
//   HomeSaleStrip         → Wix 'sale' → 'mattresses-sale' (own SALE_COLLECTION_SLUGS)
//   SaleLightbox          → FEATURED_SALE_PRODUCTS / SALE_PROMO_CODE / SALE_END_DATE here
//
// The Wix admin collection controls which products surface on PLPs and the home
// strip — Brenda empties the collections when a sale ends; no code deploy needed.
// This file governs LIGHTBOX COPY only; HomeSaleStrip reads Wix collections
// independently (src/components/home/HomeSaleStrip.tsx:SALE_COLLECTION_SLUGS).
//
// Lightbox copy is still code-managed (Phase 3, rennala will wire CMS). Update here.

// Wix collection slugs for sale surfaces. HomeSaleStrip + /shop/sale +
// /shop/mattresses-sale all read from these. Change here to rename in Wix.
export const SALE_COLLECTION_SLUGS = ["sale", "mattresses-sale"] as const;

export const SALE_PROMO_CODE = "SPRING25";
export const SALE_END_DATE = new Date("2026-12-31T00:00:00");
export const SALE_CTA_HREF = "/spring-sale";

export type FeaturedSaleProduct = {
  name: string;
  href: string;
  price: string;
  badge: string;
};

// Featured products shown in the SaleLightbox modal.
// Kingston and Sedona are variant-priced (price varies by size) — the prices
// here are the entry-level (smallest size) price for display copy only.
export const FEATURED_SALE_PRODUCTS: ReadonlyArray<FeaturedSaleProduct> = [
  {
    name: "Kingston Futon Frame",
    href: "/products/kingston-futon-frame",
    price: "$299",
    badge: "25% off",
  },
  {
    name: "Mesa Foam Mattress",
    href: "/products/mesa-foam-mattress",
    price: "$89",
    badge: "20% off",
  },
  {
    name: "Sedona Futon Frame",
    href: "/products/sedona-futon-frame",
    price: "$339",
    badge: "15% off",
  },
] as const;
