# QA Tour — /account + /dashboard (cfw)

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-22
**Dispatched by:** cfutons/crew/melania (idle-tmux QA assignment)
**Site under test:** https://carolina-futons-web.vercel.app (Vercel preview, main branch)
**Method:** HTTP probe (node `fetch`) + source audit. Chrome DevTools MCP was wedged by another agent's browser session — interactive sign-in flow could not be exercised this session.
**Identity fixture available but unused:** `halworker85+test@gmail.com`

## TL;DR

One critical bug blocks the entire anonymous-to-member flow: `/account` is the sign-in surface in cfw, but `next.config.ts:133` redirects `/account → /dashboard` and `(member)/layout.tsx` redirects `/dashboard → /account?next=/dashboard` for anonymous users. **The two redirects compose into an infinite loop**, so a logged-out user cannot reach the sign-in form.

| Severity | Bead | Title |
|----------|------|-------|
| P1 | [cfw-o45](#cfw-o45) | `/account ↔ /dashboard` infinite redirect loop — sign-in unreachable |
| P2 | [cfw-hl4](#cfw-hl4) | `/account/login` + `/account/dashboard` 404 — missing Wix-legacy ingress redirects |
| P3 | [cfw-pe7](#cfw-pe7) | `/dashboard/*` SSR renders `home-loading` skeleton instead of dashboard skeleton |
| P3 | [cfw-bgb](#cfw-bgb) | `/dashboard/*` tabs share the generic homepage `<title>` |

## Route map (anonymous, 2026-05-22)

| Requested path | Status | Final URL | Notes |
|---|---|---|---|
| `/account/login` | **404** | — | No Wix-legacy redirect (cfw-hl4) |
| `/account/dashboard` | **404** | — | No Wix-legacy redirect (cfw-hl4) |
| `/account` | **308 → 200 (loop)** | `/dashboard` | Redirect destroys AccountSignIn (cfw-o45) |
| `/account/forgot-password` | 200 | — | OK |
| `/dashboard` | 200* | — | *200 contains `NEXT_REDIRECT;replace;/account?next=/dashboard;307;` (cfw-o45) |
| `/dashboard/orders` | 200* | — | same NEXT_REDIRECT in body |
| `/dashboard/wishlist` | 200* | — | same |
| `/dashboard/preferences` | 200* | — | same |
| `/dashboard/profile` | 200* | — | same |
| `/dashboard/addresses` | 200* | — | same |
| `/wishlist` | 200 | — | Legacy `/account/my-wishlist` → `/wishlist` works |
| `/members`, `/members-area` | 308 → 200 | `/dashboard` | OK |
| `/account/my-orders` | 308 → 200 | `/dashboard/orders` | OK |
| `/account/profile` | 308 → 200 | `/dashboard/profile` | OK |
| `/account/my-account` | 308 → 200 | `/dashboard/profile` | OK |
| `/account/notifications` | 308 → 200 | `/dashboard/preferences` | OK |

## What worked

- `/account/forgot-password` renders (200) and is reachable directly.
- All explicitly-mapped `/account/my-*` legacy paths redirect correctly to `/dashboard/*` tabs.
- `/members`, `/members-area`, `/paywall` all redirect to `/dashboard` per next.config:124-126.
- `(member)/layout.tsx` correctly sets `dynamic = "force-dynamic"` and `robots: { index: false, follow: false }` — bots stay off the gated routes.
- The `?next=` parameter is preserved through the legacy `/account` redirect (308 keeps the query string).

## Detailed findings

### cfw-o45 — `/account ↔ /dashboard` infinite redirect loop  *(P1)*

The cfw sign-in surface lives at `src/app/account/page.tsx` and uses `AccountSignIn` (server-component wrapper around the form). However, `next.config.ts:133` declares:

```ts
{ source: "/account", destination: "/dashboard", permanent: true }
```

The accompanying comment (lines 119-121) reads:

> "member surfaces now live at /dashboard, not /account (which doesn't exist on cfw)"

This is incorrect — `/account` **does** exist on cfw and is the sign-in form. The redirect destroys the page. The composed loop for an anonymous user is:

```
GET /dashboard
  → (member)/layout.tsx :: redirect("/account?next=/dashboard")
GET /account?next=/dashboard
  → next.config :: 308 → /dashboard?next=%2Fdashboard
GET /dashboard?next=/dashboard
  → (member)/layout.tsx :: redirect("/account?next=/dashboard")
GET /account?next=/dashboard
  → next.config :: 308 → /dashboard?next=%2Fdashboard
  → ... ERR_TOO_MANY_REDIRECTS
```

Verified via:

```bash
node -e 'fetch("https://carolina-futons-web.vercel.app/account", {redirect:"manual"}).then(r => console.log(r.status, r.headers.get("location")))'
# 308 /dashboard

node -e 'fetch("https://carolina-futons-web.vercel.app/dashboard").then(r => r.text()).then(t => console.log(t.match(/NEXT_REDIRECT[^"]+/)?.[0]))'
# NEXT_REDIRECT;replace;/account?next=/dashboard;307;
```

**Recommended fix (least invasive):** delete the `/account → /dashboard` line. Every `/account/my-*` redirect already covers the legacy ingress cases — `/account` itself should fall through to the cfw sign-in page.

**Alternate fix:** gate the redirect with a session-cookie `has:` condition so signed-in users still skip the sign-in page.

### cfw-hl4 — `/account/login` + `/account/dashboard` 404  *(P2)*

`/account/login` is the Wix Studio sign-in URL. `/account/dashboard` is a plausible muscle-memory path. Neither has a redirect rule in next.config and both 404 today. Marketing emails / customer bookmarks dating from the Wix era will dead-end.

```bash
node -e 'fetch("https://carolina-futons-web.vercel.app/account/login", {redirect:"manual"}).then(r => console.log(r.status))'
# 404
```

**Fix:** add two entries to next.config alongside the existing `/account/*` block:

```ts
{ source: "/account/login", destination: "/account", permanent: true },
{ source: "/account/dashboard", destination: "/dashboard", permanent: true },
```

Blocked by cfw-o45 — until `/account` stops looping, `/account/login → /account` would inherit the loop.

### cfw-pe7 — `/dashboard/*` SSR renders `home-loading` skeleton  *(P3)*

The anonymous SSR response for `/dashboard*` contains a `<main data-slot="home-loading" data-testid="home-loading">` block — the homepage skeleton — instead of a dashboard-shaped skeleton. Same byte count (~121k) across all six dashboard routes confirms identical skeleton.

```bash
node -e 'fetch("https://carolina-futons-web.vercel.app/dashboard/orders").then(r => r.text()).then(t => console.log(t.match(/data-slot="[^"]+loading"/)?.[0]))'
# data-slot="home-loading"
```

This is the SSR intermediate render while Next.js processes the `redirect("/account?next=/dashboard")` from `(member)/layout.tsx`. The fallback skeleton should match the route group, not the homepage.

### cfw-bgb — `/dashboard/*` tabs share generic homepage `<title>`  *(P3)*

Every `/dashboard/*` SSR response has:

```html
<title>Carolina Futons — American-made futons, Murphy beds, and mattresses</title>
```

The (member)/layout.tsx sets `metadata: { robots: { ... } }` but no `title` or `title.template`. Tab pages (`orders/page.tsx` etc.) don't export per-tab metadata. Six dashboard tabs all look identical to a screen reader announcing the document title and to a user with multiple browser tabs open.

`noindex` covers the SEO surface, but accessibility + UX still degraded.

## Out of scope this session

- **Interactive sign-in flow** with `halworker85+test@gmail.com` — could not exercise because the redirect loop blocks reaching the sign-in form, AND Chrome DevTools MCP was wedged by another agent's session. After cfw-o45 lands, retest interactively.
- **Logged-in dashboard tab content** (orders list, wishlist items, preferences toggles, profile form) — not reachable until cfw-o45 lands.
- **Sign-out / session expiry / refresh** — same gating.
- **Forgot-password full flow** beyond the 200 on the GET — submit path not exercised.

## Recommended follow-up beads (not yet filed)

- Post-cfw-o45 re-tour with `halworker85+test@gmail.com` to exercise each dashboard tab once the loop is broken.
- Confirm `?next=` round-trips through the sign-in form (i.e. `/dashboard/orders → /account?next=/dashboard/orders → sign in → /dashboard/orders`).
- Smoke-test sign-out CTA placement on the DashboardShell once reachable.

## Methodology footnote

The HTTP probe used `node fetch` with both `redirect: "manual"` and `redirect: "follow"` to walk the full chain at each route. Bodies were grep'd for `NEXT_REDIRECT` to capture RSC-level redirects that don't surface as HTTP 3xx. Source-side: read `next.config.*`, `src/middleware.ts`, `src/app/account/page.tsx`, `src/app/(member)/layout.tsx`, `src/app/(member)/dashboard/page.tsx`, and the dashboard tab `page.tsx` files.
