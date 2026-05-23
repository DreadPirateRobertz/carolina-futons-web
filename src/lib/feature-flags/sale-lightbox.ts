// cf-lsv4 (Stilgar 2026-05-22): Spring Sale lightbox feature flag.
//
// false until Phase-3 (rennala) wires the Wix CMS Promotions fetch AND merch
// has confirmed an active sale. The Phase-1 hardcoded SPRING25 copy/promo
// created a marketing surface the catalog can't back yet (no Wix promo
// entries, no live SPRING25 discount in checkout). Hard-off keeps the
// component code intact so the flip is a single-line restore.
//
// Lives in its own module so SaleLightbox.test.tsx can `vi.mock` this path
// to true for tests that exercise the rendered-dialog branches — a `const`
// inlined in the component module would be closure-captured at import time
// and unmockable per JS module-binding semantics.
export const SHOW_SALE_LIGHTBOX = false;
