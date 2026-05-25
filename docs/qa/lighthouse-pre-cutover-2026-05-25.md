# Lighthouse Pre-Cutover CWV Baseline — 2026-05-25

**Bead:** cf-usqt
**Preview URL:** https://carolina-futons-1fqz9we43-dreadpiraterobertzs-projects.vercel.app
**Date:** 2026-05-25
**Auditor:** godfrey
**Tool:** Chrome DevTools MCP — `lighthouse_audit` (mobile, navigation mode) + `performance_start_trace` (unthrottled)

---

## Methodology notes

- **Lighthouse audit** covers Accessibility, Best Practices, SEO. **Does NOT produce a Performance score** (0–100) — the MCP tool excludes the performance category. A separate throttled Lighthouse run is needed for that.
- **Performance traces** ran without CPU or network throttling (lab/desktop conditions). LCP figures are faster than real-device throttled scores would be. CrUX field data is n/a for all pages (preview URL has no real-user history).
- INP, FID, TBT not captured by available tools.
- PDP route confirmed as `/products/[slug]` — bead spec named `/shop/futon-frames/solstice-futon-frame` which 404s; tested on `/products/kingston-futon-frame` instead.

---

## Scores summary

| Page | Route | LCP (lab, unthrottled) | CLS | Accessibility | Best Practices | SEO |
|------|-------|----------------------:|----:|:-------------:|:--------------:|:---:|
| Home | `/` | 510 ms | 0.00 | **97** | 96 | 69¹ |
| PLP — Futon Frames | `/shop/futon-frames` | 366 ms | 0.00 | **97** | 100 | 69¹ |
| PDP — Kingston Futon Frame | `/products/kingston-futon-frame` | 443 ms | 0.00 | **96** | 100 | 69¹ |
| Near (store locator) | `/near` | 189 ms | 0.00 | **97** | 100 | 69¹ |
| Contact | `/contact` | 160 ms | 0.00 | **97** | 100 | 69¹ |

¹ SEO 69 on preview URL only — caused by Vercel platform `x-robots-tag: noindex` (see cf-32me). Not a blocker; production domain expected ≥ 92.

---

## Flags (below threshold)

### ✅ SEO 69 — RESOLVED: Vercel preview platform noindex (expected behavior)

**Root cause diagnosed (cf-32me, 2026-05-25):** Vercel automatically adds `x-robots-tag: noindex` to all non-production preview deployments to prevent them from being indexed by search engines. This header causes Lighthouse's `is-crawlable` audit to fail, which alone accounts for the entire 31-point penalty (weight 4.04 out of 13.04 total weighted points: 4.04 + 9×1.00).

**Full Lighthouse SEO audit results** (run against `/` on the preview URL):

| Audit | Score | Weight | Result |
|-------|-------|--------|--------|
| `is-crawlable` | ❌ 0 | 4.04 | `x-robots-tag: noindex` from Vercel platform |
| `document-title` | ✅ 1 | 1.00 | PASS |
| `meta-description` | ✅ 1 | 1.00 | PASS |
| `http-status-code` | ✅ 1 | 1.00 | PASS |
| `link-text` | ✅ 1 | 1.00 | PASS |
| `crawlable-anchors` | ✅ 1 | 1.00 | PASS |
| `robots-txt` | ✅ 1 | 1.00 | PASS (`Allow: /` + valid sitemap pointer) |
| `image-alt` | ✅ 1 | 1.00 | PASS |
| `hreflang` | ✅ 1 | 1.00 | PASS |
| `canonical` | ✅ 1 | 1.00 | PASS |
| `structured-data` | N/A | 0 | Not scored in this Lighthouse version |

**Conclusion:** No SEO issues in application code. The SEO score on the production domain (`carolinafutons.com`) after DNS cutover will not have this header and is expected to score 92–100. **This does not block DNS cutover.**

Verified: `curl -sI <preview-url>/ | grep x-robots-tag` → `x-robots-tag: noindex` (Vercel platform, not app config).

### ⚠️ Home Best Practices: 96 (not 100)

Home is the only page below 100 for Best Practices. The audit recorded 4 failures vs. 2 elsewhere. Investigate the additional 2 failing audits on home — likely a console error or deprecated API from a home-specific widget (hero, LivingHero, etc.).

---

## Passing highlights

| Metric | Status |
|--------|--------|
| CLS | ✅ 0.00 across all 5 pages — zero layout shift |
| Accessibility | ✅ 96–97 across all pages (threshold: 90) |
| LCP (lab) | ✅ All < 600 ms unthrottled — excellent lab baseline |
| Best Practices | ✅ 96–100 across all pages |

---

## LCP breakdown detail

| Page | TTFB | Load delay | Load duration | Render delay | Total LCP |
|------|-----:|-----------:|--------------:|-------------:|----------:|
| Home `/` | 33 ms | 377 ms | 48 ms | 52 ms | 510 ms |
| PLP `/shop/futon-frames` | 36 ms | 232 ms | 42 ms | 56 ms | 366 ms |
| PDP `/products/kingston-futon-frame` | 35 ms | 314 ms | 0.4 ms | 94 ms | 443 ms |
| Near `/near` | 39 ms | 62 ms | 42 ms | 47 ms | 189 ms |
| Contact `/contact` | 33 ms | 34 ms | 44 ms | 50 ms | 160 ms |

Home has the largest load delay (377 ms) — consistent with the LivingHero hero image fetch. PDP render delay (94 ms) is the highest across pages, worth monitoring under throttled conditions.

---

## What's missing from this baseline

| Metric | Status | Reason |
|--------|--------|--------|
| Lighthouse Performance score (0–100) | ❌ Not captured | MCP tool excludes performance category |
| LCP under throttled mobile (4x CPU + slow 4G) | ❌ Not captured | Traces ran unthrottled |
| INP / FID | ❌ Not captured | Requires user interaction events |
| TBT | ❌ Not captured | Requires full Lighthouse performance audit |
| CrUX field data | ❌ n/a | Preview URL has no real-user traffic history |

To complete the baseline with Performance scores, run `npx lighthouse <url> --only-categories=performance --output=json` against each page from a throttled environment (or use PageSpeed Insights API on the production URL post-cutover).

---

## Pre-cutover recommendation

- **No remaining blockers from this audit.** SEO 69 was diagnosed as Vercel preview `x-robots-tag: noindex` (expected, platform-level — see cf-32me). All other metrics are healthy.
- **Do not block cutover on:** SEO score on preview URL, Accessibility (96–97), CLS (0.00), LCP lab values (all excellent).
- **Post-cutover:** Re-run this audit against `carolinafutons.com` to capture CrUX-eligible field data and real throttled Performance scores.

## Required post-cutover actions

- [ ] Run `npx lighthouse https://carolinafutons.com/ --only-categories=seo --output=json` and confirm SEO score ≥ 92 (verifies production domain does not carry `x-robots-tag: noindex` or any other indexing block)
- [ ] Re-run full Lighthouse audit (all categories) against production domain for CrUX-eligible baseline and throttled Performance score
