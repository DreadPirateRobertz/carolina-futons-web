// cf-ogzg: centralized sale configuration — single source of truth for
// sale copy, promo code, and featured products used by SaleLightbox,
// /shop/sale, and HomeSaleStrip.
//
// ARCHITECTURE (cf-ogzg unification):
//   /shop/sale PLP        → Wix 'sale' collection (Brenda-managed)
//   /shop/mattresses-sale → Wix 'mattresses-sale' collection (Brenda-managed)
//   HomeSaleStrip         → Wix 'sale' → 'mattresses-sale' fallback
//   SaleLightbox          → featured items from this file; promo code / end date here
//
// One source of truth: the Wix admin collection membership controls which
// products surface on the PLPs and the home strip. When a sale ends Brenda
// empties the Wix collections — no code deploy needed.
//
// Lightbox copy + featured products are still code-managed (Phase 3, rennala
// will wire CMS Promotions collection). To update copy: edit this file.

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
