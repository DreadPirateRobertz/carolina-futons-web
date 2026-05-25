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
| Home | `/` | 510 ms | 0.00 | **97** | 96 | **69** ⚠️ |
| PLP — Futon Frames | `/shop/futon-frames` | 366 ms | 0.00 | **97** | 100 | **69** ⚠️ |
| PDP — Kingston Futon Frame | `/products/kingston-futon-frame` | 443 ms | 0.00 | **96** | 100 | **69** ⚠️ |
| Near (store locator) | `/near` | 189 ms | 0.00 | **97** | 100 | **69** ⚠️ |
| Contact | `/contact` | 160 ms | 0.00 | **97** | 100 | **69** ⚠️ |

---

## SEO 69 investigation (cf-32me — 2026-05-25)

**Verdict: Expected preview behavior — NOT a blocker for DNS cutover.**

Full Lighthouse SEO JSON audit (home page) revealed exactly one failing SEO audit:

| Audit | Score | Detail |
|-------|------:|-------|
| `is-crawlable` | **0** | `x-robots-tag: noindex` response header |
| All other 9 SEO audits | 1 | title ✅ meta-desc ✅ robots.txt ✅ canonical ✅ hreflang ✅ link-text ✅ http-status ✅ image-alt ✅ crawlable-anchors ✅ |

The `is-crawlable` audit carries weight ~4.04/13.04 total → 9/13.04 ≈ **69** (matches exactly).

**Root cause:** Vercel automatically injects `x-robots-tag: noindex` on all non-production (preview) deployments to prevent preview URLs from being indexed. This is platform behavior, not application code.

**Verification:**
```
# Preview domain — Vercel-injected noindex
$ curl -sI https://carolina-futons-1fqz9we43-dreadpiraterobertzs-projects.vercel.app | grep x-robots
x-robots-tag: noindex

# Production domain — no noindex header (follow redirect to www.)
$ curl -sIL https://carolinafutons.com | grep -i x-robots
(none)
```

The app code sets no `noindex` on indexable pages (`/`, `/shop/*`, `/products/*`, `/near`, `/contact`). The production domain will score SEO ≥ 90 once DNS cutover is complete and Lighthouse is re-run against `carolinafutons.com`.

---

## Flags (below threshold)

### ~~❌ SEO 69 — ALL pages~~ ✅ RESOLVED — Expected preview behavior

~~Every page scores 69 on SEO. This is a systematic issue, not page-specific. Needs a dedicated follow-on bead before DNS cutover.~~

**Resolved (cf-32me):** SEO=69 is caused entirely by Vercel's preview-domain `x-robots-tag: noindex`. All 9 content-level SEO audits pass. Not a blocker. See investigation section above.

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

- ~~**Block cutover on:** SEO score~~ — **CLEARED (cf-32me):** SEO=69 is Vercel preview-domain `noindex`. Not an app defect, not a production risk.
- **Do not block cutover on:** Accessibility (96–97, well above 90), CLS (0.00), LCP lab values (all excellent), SEO.
- **Post-cutover:** Re-run Lighthouse SEO audit against `carolinafutons.com` to confirm production SEO ≥ 90 (expected: all audits pass once preview `noindex` is absent). Also run throttled Performance audit to capture the score that this tool cannot provide.
