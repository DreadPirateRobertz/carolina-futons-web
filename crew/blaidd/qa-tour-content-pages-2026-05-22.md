# QA Tour — /reviews, /press, /our-story (cfw content pages)

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-22
**Dispatched by:** cfutons/crew/melania (QA mandate slice while account-flow live tour gated on cfw-o45)
**Site under test:** https://carolina-futons-web.vercel.app (Vercel preview, main branch)
**Method:** HTTP probe (node `fetch`) + source audit + JSON-LD parse, then **Playwright viewport matrix at 360 / 390 / 1280 / 1920** (per miquella's QA mandate addendum). Chrome DevTools MCP was wedged; pivoted to the Playwright tool.

## TL;DR

Four findings across three pages. The viewport matrix surfaced one site-wide regression on top of the source-side findings.

| Severity | Bead | Title |
|----------|------|-------|
| P2 | [cfw-gpde](#cfw-gpde) | `/reviews` shows empty placeholder on production — GBP API credentials not provisioned |
| **P2** | **[cfw-jo5q](#cfw-jo5q)** | **`SaleLightbox` fires site-wide instead of homepage-only — comment says home, code says everywhere (visual matrix finding)** |
| P3 | [cfw-2jm3](#cfw-2jm3) | `/press` hardcodes "15-year warranty" alongside `BUSINESS.warrantyYears` (DRY violation) |
| P3 | [cfw-y17d](#cfw-y17d) | `/our-story` `permanentRedirect()` produces 200 + RSC redirect (not HTTP 308) |

## Route surface (anonymous, 2026-05-22)

| Path | Status | Title | h1 | Notes |
|---|---|---|---|---|
| `/reviews` | 200 | "Customer Reviews — Carolina Futons" | "What customers say" | Body says "We don't have any reviews to show…" — empty state (cfw-gpde) |
| `/press` | 200 | "Press &amp; Media — Carolina Futons" | "Press & Media" | Warranty figure duplicated (cfw-2jm3) |
| `/our-story` | **200** (with RSC NEXT_REDIRECT to /about) | generic homepage title | (none) | Should be HTTP 308 (cfw-y17d) |
| `/about` | 200 | "About — Carolina Futons" | "About Carolina Futons" | Looks clean (modulo cf-moyb warranty drift) |
| `/story` | 404 | — | — | No legacy redirect (low priority — not a known Wix path) |
| `/team` | 404 | — | — | Same |

## Findings

### cfw-gpde — `/reviews` shows empty placeholder on production  *(P2)*

The "Customer Reviews" page renders the fallback empty-state message instead of any actual reviews:

> "We don't have any reviews to show right now. The showroom team reads every customer comment as it comes in — please check back soon."

The header still says **"What customers say"** above the empty body. The Schema.org Review / AggregateRating JSON-LD is also absent — the only JSON-LD on the page is the global Organization schema from `layout.tsx`.

Root cause: `src/lib/discovery/google-reviews.ts:loadReviews()` returns `{ reviews: [], source: "empty", ok: true }` in production when any of `GBP_ACCESS_TOKEN`, `GBP_ACCOUNT_ID`, or `GBP_LOCATION_ID` are missing from the runtime env. In dev (without creds) the same loader falls back to the `REVIEWS` fixture array, so the page looks fine locally and silently breaks on Vercel.

Impact:
- Sales: zero social proof on a buyer-decision touchpoint.
- SEO: no AggregateRating snippet means no star-ratings in SERP for the brand.
- Brand promise: page lede claims "we publish even the mixed ones" — the page is in fact empty.

Recommended fix: provision `GBP_ACCESS_TOKEN`/`GBP_ACCOUNT_ID`/`GBP_LOCATION_ID` in Vercel Project Settings (Stilgar / radahn likely has the creds). Bonus: surface the missing-env condition as a Sentry alert so this can't silently regress again.

```bash
node -e 'fetch("https://carolina-futons-web.vercel.app/reviews").then(r=>r.text()).then(t=>console.log(t.indexOf("We don\x27t have any reviews") > -1 ? "EMPTY" : "POPULATED"))'
# EMPTY
```

### cfw-2jm3 — `/press` hardcodes "15-year warranty" alongside `BUSINESS.warrantyYears`  *(P3)*

`src/app/press/page.tsx` references the warranty figure twice on the same page via two different paths:

- **Line 72** (lede): `back our frames with a {BUSINESS.warrantyYears}-year warranty` — resolves via constant
- **Line 99** (About-the-company body): `most of our frames carry a 15-year warranty.` — hardcoded "15"

Currently consistent because `BUSINESS.warrantyYears = 15`, but as soon as Stilgar resolves cf-moyb / cfw-7i38 the figure could change. Line 72 updates with the const; line 99 silently drifts. Same defect class as the original `/about` 10-year vs `/faq` 15-year drift that started cf-moyb.

Recommended fix: replace the hardcoded "15" with `{BUSINESS.warrantyYears}`. Better still — and this dovetails with cf-moyb / cfw-7i38 — move the warranty figure to a SiteContent key (`business.warranty.frame-years` or similar) and have `BUSINESS` read from there too, so a single CMS edit flips every surface.

(Note: this bead is scoped to /press's intra-page duplication. The broader site-wide "15-year" hardcode sweep — winback, blog, compare/popular-futons, spring-sale, warranty FAQ, PdpWarrantyInfo, StatsStrip — is cf-moyb's territory.)

### cfw-y17d — `/our-story` `permanentRedirect()` produces 200, not 308  *(P3)*

`src/app/our-story/page.tsx`:

```ts
import { permanentRedirect } from "next/navigation";
// /our-story was a live-site URL that predates the cf-3qt migration.
// The content now lives at /about — issue a 308 so caches/crawlers
// consolidate /our-story link equity into /about.
export default function OurStoryPage() {
  permanentRedirect("/about");
}
```

The comment says "issue a 308 so caches/crawlers consolidate." Actual behavior:

```bash
node -e 'fetch("https://carolina-futons-web.vercel.app/our-story", {redirect:"manual"}).then(r=>{console.log("status:",r.status, "location:", r.headers.get("location")); return r.text();}).then(t=>console.log("NEXT_REDIRECT in body:", /NEXT_REDIRECT/.test(t)))'
# status: 200 location: null
# NEXT_REDIRECT in body: true
```

The HTTP layer returns **200** with an RSC redirect template `<template data-dgst="NEXT_REDIRECT;replace;/about;308;">` in the body. JS clients SPA-navigate to /about; non-JS clients, search crawlers, and screen readers see an empty 200 response. Crawlers cannot pass PageRank to /about because they never observe a 3xx — the stated SEO consolidation goal is defeated.

Recommended fix: move the redirect into `next.config.ts`:

```ts
{ source: "/our-story", destination: "/about", permanent: true },
```

…and delete `src/app/our-story/page.tsx`. next.config redirects are evaluated at the edge and return a true HTTP 308 with `Location: /about`.

This is the same RSC-redirect-renders-200 anti-pattern as cfw-pe7 (dashboard home-loading skeleton). Whenever a route exists solely to redirect, next.config beats a page component.

## Pages that looked clean

- **`/about`** — has SiteContent-keyed copy, JSON-LD AboutPage schema, page-specific metadata + OG + twitter, canonical link, distinct h1 "About Carolina Futons". Modulo the cf-moyb-tracked "10-year hardwood" announcement bar issue, the page itself is well-built.
- **`/press`** — strong copy structure (lede + story angles + press contact + form), proper OG/twitter, `revalidate = 86400`, JSON-LD inherited from layout. cfw-2jm3 is the only finding on this page.

## Pages NOT examined this pass

Out of scope per Melania's slice ("/reviews, /press, /our-story"), but adjacent surfaces a future pass might touch:

- `/about` (already toured by godfrey 2026-05-22 — cf-moyb origin)
- `/faq` (cf-moyb territory)
- `/contact` (godfrey covered)
- `/visit`, `/sustainability`, `/care`, `/financing` — content pages not yet toured
- `/warranty` — toured at file-level only; live UX TBD post-cf-moyb

## Viewport matrix (added on miquella's addendum)

Re-toured /reviews, /press, /our-story at 4 viewports via the Playwright MCP tool. Full-page PNG screenshots saved at `/Users/hal/gt/cfutons/crew/blaidd/<page>-<width>.png`:

| Page | 360 | 390 | 1280 | 1920 |
|---|---|---|---|---|
| `/reviews` | `reviews-360.png` 173k | `reviews-390.png` 183k | `reviews-1280.png` 401k | `reviews-1920.png` 503k |
| `/press` | `press-360.png` 333k | `press-390.png` 322k | `press-1280.png` 730k | `press-1920.png` 926k |
| `/our-story` (→ `/about` via JS redirect) | `our-story-360.png` 350k | `our-story-390.png` 348k | `our-story-1280.png` 744k | `our-story-1920.png` 1.2M |

### Visual observations

- **`SaleLightbox` modal fires on EVERY content page** (the cf-0i3p "Spring Sale" promo). Visible above-the-fold in 11 of 12 screenshots. Source code comment claims home-only; root layout mount has no path gate. Filed cfw-jo5q.
- **`/reviews` at 360**: Spring Sale modal + cookie banner stack vertically; the empty-state body (already cfw-gpde) is so short the footer dominates. The page is essentially "modal on top of cookie banner on top of footer". Worst user experience of the three.
- **`/reviews` at 1280 / 1920**: announcement bar says "10-year warranty on all hardwood futon frames" — confirms the cf-moyb origin string verbatim.
- **`/press` at 1920**: Spring Sale modal is laterally centered with the press hero behind it. Press contact form below the fold renders cleanly across all viewports. Form respects single-column layout on mobile.
- **`/our-story` at all widths**: JS redirect to `/about` works (final URL is `/about`), so a browser user sees the about content. Non-JS still sees a 200 empty body (cfw-y17d concern is for crawlers / non-JS, not interactive users).
- **`/about` "The pieces in this story" section** appears as just a heading + intro + two pagination dots — no actual product slices visible at 1280 / 1920. Could be lazy-loaded or empty data; intentionally not filed yet pending source confirmation. Surfaced for follow-up.
- **No horizontal scroll** observed at 360 / 390 on any of the three pages — responsive sizing is clean.
- **Two nested `<main>` elements** on `/reviews` per the a11y snapshot (outer + inner). A11y violation; should be one `<main>` per page. Surfaced for follow-up.
- **Console**: one error on every page — `[ERROR] The Content Security Policy directive 'upgrade-insecure-requests' is ignored when delivered in a report-only policy.` Same error site-wide; benign noise rather than functional, but worth surfacing if it's not already tracked.

## Methodology footnote

HTTP probes via `node fetch` with `redirect: "manual"` and `"follow"` to catch the RSC-redirect-200 case (where status is 200 but body carries a NEXT_REDIRECT template). Source-side: read `src/app/our-story/page.tsx`, `src/app/press/page.tsx`, `src/app/reviews/page.tsx`, `src/app/about/page.tsx`, `src/lib/discovery/google-reviews.ts`, `src/lib/business/contact-info.ts`, `src/components/site/SaleLightbox.tsx`, `src/app/layout.tsx`. JSON-LD blocks extracted via regex match on `<script type="application/ld+json">`. Viewport matrix via Playwright MCP (`browser_resize` + `browser_take_screenshot fullPage`).
