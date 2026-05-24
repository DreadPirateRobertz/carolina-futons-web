// Single source of truth for the default Open Graph image used by the root
// layout and as a fallback when a page has no specific image.
// width/height MUST match the w_/h_ transform params in the CDN URL — keeping
// them in sync prevents crawlers from receiving incorrect declared dimensions.
export const DEFAULT_OG_IMAGE = {
  url: "https://static.wixstatic.com/media/e04e89_72d82110638045c39e0f6274363c15f8~mv2.jpg/v1/fill/w_1920,h_1080,q_90/file.jpg",
  width: 1920,
  height: 1080,
  alt: "Monterey mission-style hardwood futon in a sunlit living room",
} as const;

// cfw-uc7l: shared dimension hint for dynamic og:image paths (PDP product
// hero, blog post hero, guide cover, landing-driven cards). Spreading
// `...SOCIAL_CARD_DIMENSIONS` onto an `{ url }` literal gives social
// crawlers a pre-size hint matching the 1.91:1 Facebook / Twitter
// summary_large_image aspect so the unfurl renders without a HEAD fetch.
//
// The real image behind the URL may not be exactly 1200×630 (Wix product
// uploads vary; editors upload landing cards at arbitrary sizes). The
// declared dimensions act as a hint, not a contract — if the actual image
// is a different aspect the crawler may letterbox but still avoids the
// pre-render fetch. Per-source dimension wiring (e.g. Wix-side image
// transform to force 1200×630) is a follow-on if Search Console reports
// crawler complaints. DEFAULT_OG_IMAGE keeps its 1920×1080 dims because
// they match the CDN transform URL — don't conflate the two.
export const SOCIAL_CARD_DIMENSIONS = { width: 1200, height: 630 } as const;
