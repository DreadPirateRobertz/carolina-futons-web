# Lighthouse Post-SEO Audit — 2026-05-25

**Bead:** cf-bbh0  
**Auditor:** cfutons/crew/morgott  
**Environment:** `carolina-futons-web.vercel.app` (main branch Vercel alias, desktop preset)  
**Tool:** `npx lighthouse@13.3.0`, `--preset=desktop --only-categories=performance`  
**Date:** 2026-05-25

---

## Summary

All auditable pages pass every target. No P1 regression observed.

| Page | Score | LCP | TBT | CLS | Status |
|------|-------|-----|-----|-----|--------|
| `/` | 97 | 1.0 s | 0 ms | 0 | ✅ Pass |
| `/about` | 99 | 0.9 s | 0 ms | 0 | ✅ Pass |
| `/warranty` | 99 | 1.0 s | 0 ms | 0 | ✅ Pass |
| `/near/asheville-nc` | — | — | — | — | ⚠️ 404 (see below) |
| `/contact` | 99 | 0.9 s | 0 ms | 0 | ✅ Pass |

**Targets:** Score ≥ 85, LCP < 2.5s, TBT < 200ms, CLS < 0.1

---

## Detailed Results

### `/` (Home)

| Metric | Value |
|--------|-------|
| Performance Score | 97 |
| FCP | 0.4 s |
| LCP | 1.0 s |
| TBT | 0 ms |
| CLS | 0 |
| Speed Index | 1.3 s |

### `/about`

| Metric | Value |
|--------|-------|
| Performance Score | 99 |
| FCP | 0.3 s |
| LCP | 0.9 s |
| TBT | 0 ms |
| CLS | 0 |
| Speed Index | 0.6 s |

### `/warranty`

| Metric | Value |
|--------|-------|
| Performance Score | 99 |
| LCP | 1.0 s |
| TBT | 0 ms |
| CLS | 0 |

> Note: `/warranty` returns 404 on the legacy production domain `www.carolinafutons.com`. Lighthouse was run against the cfw Vercel alias where the page returns 200.

### `/near/asheville-nc`

**Status: 404** on both `carolinafutons.com` and `carolina-futons-web.vercel.app`.

The `/near/[city-slug]` route exists in the codebase (`src/app/near/[city-slug]/page.tsx`) but no content has been created for `asheville-nc`. Lighthouse audit cannot be run until the content page is populated.

**Action:** Flag to melania — city content page for Asheville not yet created; performance audit pending.

### `/contact`

| Metric | Value |
|--------|-------|
| Performance Score | 99 |
| LCP | 0.9 s |
| TBT | 0 ms |
| CLS | 0 |
| Speed Index | 1.1 s |

---

## Comparison to Prior Baseline

Prior baseline reference: `docs/qa/livinghero-active-phase-perf-2026-05-16.md` (cf-sd80 run, desktop).  
Baseline file `docs/lighthouse-pre-cutover-2026-05-05.md` referenced in bead spec was not found in the repo.

| Page | Baseline (cf-sd80) | This Audit | Delta |
|------|-------------------|------------|-------|
| `/` | 89 | 97 | +8 ✅ |
| `/about` | — | 99 | — |
| `/warranty` | — | 99 | — |
| `/contact` | — | 99 | — |

Home page improved by 8 points vs. the cf-sd80 baseline. No regressions detected.

> The cf-sd80 baseline (score 89, LCP 2.6s) was run against a different URL/environment than this audit. Direct comparison is approximate. The SI 6.9s previously noted on home (day-phase LivingHero) appears resolved — SI is now 1.3s — consistent with the cf-byms lazy-mount fix landing.

---

## Open Items

1. **`/near/asheville-nc` 404** — city content page not created. Blocks performance audit for that URL. Not a performance regression; file separately as content task.
2. **`/warranty` 404 on production** (`www.carolinafutons.com`) — consistent with other cfw pages that aren't yet live on the legacy production domain. Not a cfw regression.
3. **Mobile audit deferred** — this run is desktop only, matching prior cf-sd80 methodology. Mobile audit (estimated 1.5-2× worse per the livinghero perf doc) is out of scope for cf-bbh0.
