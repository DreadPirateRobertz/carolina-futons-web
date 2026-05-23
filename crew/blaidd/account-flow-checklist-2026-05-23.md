# Account-flow QA checklist — for the unblock day

**Author:** cfutons/crew/blaidd
**Drafted:** 2026-05-22 (post-cfw-o45 land, pre verify-email unblock)
**Use this:** the moment Stilgar fixes verify-email (Wix Members config / Wix client ID mismatch), run through systematically. Fill `[pass|fail|na]` in every cell. File a bead per fail.

**Test credentials (provisioned during 2026-05-22 disposable greenlight):**
- `halworker85+blaidd-qa-2026-05-22@gmail.com` / `Blaidd-QA-2026-05-22!` (unverified — need manual approve)
- `halworker85+freshqa-1779501134@gmail.com` / `Blaidd-Fresh-2026-05-22!` (unverified — need manual approve)
- After Stilgar manual-verifies either: use that account for the logged-in legs.

**Viewport matrix:** desktop = 1280×800, mobile = 390×844. Add 360 / 1920 for visual-only spot-checks if anything looks off at 390/1280.

**Tooling:** Playwright MCP (browser_navigate / resize / type / click / take_screenshot / network_request) and `node fetch` for HTTP probes.

---

## Section A — Anonymous routes

| Route | desktop 1280 | mobile 390 | What "pass" means |
|---|---|---|---|
| `/account` (no next) | ☐ | ☐ | HTTP 200, `<h1>Sign in</h1>`, #email + #password inputs, "Sign in to Carolina Futons" button. No redirect loop (cfw-o45 regression check). |
| `/account?next=/dashboard/orders` | ☐ | ☐ | Same as above; URL preserves `?next=…`; submit should land at /dashboard/orders post-auth. |
| `/account/forgot-password` | ☐ | ☐ | HTTP 200, `<h1>Forgot your password?</h1>`, #email input, "Send reset link" button, "Back to sign in" link. |
| `/account?reset=sent` | ☐ | ☐ | **cfw-2qp** — body content should differ from `/account` (banner: "we sent a reset link"). If identical bytes ± URL-string drift → cfw-2qp unfixed. |
| `/signup` | ☐ | ☐ | HTTP 200, `<h1>Create an account</h1>`, #email + #password + #confirm-password inputs, "Create account" button. |
| `/account/login` | ☐ | ☐ | **cfw-hl4** — should redirect to /account (308) once cfw-hl4 lands; currently 404. |
| `/account/dashboard` | ☐ | ☐ | **cfw-hl4** — should redirect to /dashboard once cfw-hl4 lands; currently 404. |
| `/dashboard` anon | ☐ | ☐ | HTTP 200 + RSC `NEXT_REDIRECT;replace;/account?next=/dashboard;307` in body. NOT a loop (cfw-o45 regression). |
| `/dashboard/orders` anon | ☐ | ☐ | Same shape; the `next` param should be `/dashboard/orders` not `/dashboard` once cfw-v9zs lands. **cfw-v9zs**: currently hardcoded to `/dashboard`. |
| `/dashboard/wishlist` anon | ☐ | ☐ | Same. |
| `/dashboard/preferences` anon | ☐ | ☐ | Same. |
| `/dashboard/profile` anon | ☐ | ☐ | Same. |
| `/dashboard/addresses` anon | ☐ | ☐ | Same. |

---

## Section B — Sign-in API contract (anon)

Use `node fetch` against `/api/auth/login`. No browser needed.

| Test | Status | Expected | Bead surface |
|---|---|---|---|
| Wrong password on existing verified account (`halworker85+cfw-hb3@gmail.com` + bad pw) | ☐ | 401, body `{error:"Email or password is incorrect."}`. Not 502. | cfw-hb3 regression guard |
| Unverified account sign-in (`halworker85+blaidd-qa-2026-05-22@gmail.com` + correct pw) | ☐ | After cfw-fpnu fix: 200, body `{state:"email_verification_required"}`. Before fix: 502 (regression of cfw-hb3). | **cfw-fpnu** |
| Verified account sign-in (post Stilgar manual-verify) with correct pw | ☐ | 200, body `{ok:true, redirectTo:"/dashboard"}`, `wix-session` Set-Cookie header present, httpOnly, secure (prod). | cfw-o45 + happy path |
| Empty body POST | ☐ | 400. Not 502. | cfw-hb3 regression |
| Malformed email POST (`{"email":"@@","password":"x"}`) | ☐ | 422, body has user-facing error. Not 502. | cfw-ipr regression |

---

## Section C — Sign-up API + verify-pending UX

Browser drive `/signup`, capture per-step.

| Step | desktop 1280 | mobile 390 | What pass means |
|---|---|---|---|
| Fill form + Create account | ☐ | ☐ | Button toggles to "Creating account…" disabled state during in-flight. |
| Response → "Check your email" screen | ☐ | ☐ | `<h1>Check your email</h1>`, "We sent a verification link to {email}." copy, "Back to sign up" link. |
| Click "Back to sign up" | ☐ | ☐ | **cfw-epn** — form should be CLEARED of password/confirm; ideally email-only retained. Currently all 3 retained → soft-loop risk. |
| Wix sends verify email | ☐ | ☐ | **NEW (post-Stilgar fix)**: halworker85 inbox receives email within 60s. Today: no email arrives. |
| Welcome email sent | ☐ | ☐ | **cfw-75e** — currently never sent on `email_verification_required` branch. After fix: welcome email arrives in halworker85 inbox alongside or right after verify. |
| Verify-link landing URL | ☐ | ☐ | **Open question** — does the link land on Wix's hosted page, or does Wix bounce through cfw `/api/auth/session` callback? Capture the URL once an email arrives. |
| Post-verify sign-in | ☐ | ☐ | After clicking verify link, returning to /account + signing in → session cookie + redirect to `/dashboard`. |

---

## Section D — Logged-in dashboard tabs

After successful sign-in to one of the disposable accounts (post manual-verify). Each tab × each viewport.

### `/dashboard` overview

| Check | desktop 1280 | mobile 390 |
|---|---|---|
| HTTP 200; DashboardShell renders | ☐ | ☐ |
| `<title>` is tab-specific or at least not the generic site title | ☐ | ☐ (**cfw-bgb** — all tabs share generic title today) |
| Header: "Welcome back, {memberName or email or 'Member'}" | ☐ | ☐ |
| Member email rendered in subheader | ☐ | ☐ |
| Nav: Overview / Orders / Wishlist / Addresses / Profile / Notifications (preferences label) | ☐ | ☐ (mobile may collapse — check overflow) |
| Page body renders (gridded card layout) | ☐ | ☐ |
| No SaleLightbox modal (cf-lsv4 fix should suppress on /dashboard*) | ☐ | ☐ |
| No FB/GA/Pinterest/TikTok pixels (cfw-g8cr fix via #973) | ☐ | ☐ |

### `/dashboard/orders`

| Check | desktop 1280 | mobile 390 |
|---|---|---|
| HTTP 200; DashboardShell w/ activeTab="orders" | ☐ | ☐ |
| `<title>` per-tab or generic (cfw-bgb tracker) | ☐ | ☐ |
| Empty-state copy if account has no orders | ☐ | ☐ |
| Order list renders if orders exist (place a test order if cfw-csxt + cf-qyaf are clear) | ☐ | ☐ |
| Order detail link works (if rendered) | ☐ | ☐ |
| Mobile: list collapses to single column, no horizontal scroll | n/a | ☐ |

### `/dashboard/wishlist`

| Check | desktop 1280 | mobile 390 |
|---|---|---|
| HTTP 200; DashboardShell w/ activeTab="wishlist" | ☐ | ☐ |
| Wishlist items render with product image, name, price | ☐ | ☐ |
| WishlistShareButton present + functional (copies link) | ☐ | ☐ |
| Remove-from-wishlist button works (item disappears) | ☐ | ☐ |
| Empty-state if wishlist is empty | ☐ | ☐ |
| Mobile: items stack single-column | n/a | ☐ |

### `/dashboard/preferences` (a11y "Notifications" tab label)

| Check | desktop 1280 | mobile 390 |
|---|---|---|
| HTTP 200; DashboardShell w/ activeTab="preferences" | ☐ | ☐ |
| Section heading: "Notification preferences" | ☐ | ☐ |
| Toggle switches for marketing / transactional / etc. — initial state matches saved | ☐ | ☐ |
| Toggle change persists across reload (server roundtrip works) | ☐ | ☐ |
| Cancel/save buttons (if present) | ☐ | ☐ |

### `/dashboard/profile`

| Check | desktop 1280 | mobile 390 |
|---|---|---|
| HTTP 200; DashboardShell w/ activeTab="profile" | ☐ | ☐ |
| Display name + email rendered | ☐ | ☐ |
| Join date (formatJoinDate) renders | ☐ | ☐ |
| LogoutButton visible | ☐ | ☐ |
| Click LogoutButton → POST /api/auth/session DELETE → 200 → bounces to / (or Wix logoutUrl) | ☐ | ☐ |
| Post-logout: `wix-session` cookie cleared (verify via document.cookie or network tab) | ☐ | ☐ |
| Post-logout: revisit `/dashboard` → redirects to `/account?next=/dashboard` (full anon cycle) | ☐ | ☐ |

### `/dashboard/addresses`

| Check | desktop 1280 | mobile 390 |
|---|---|---|
| HTTP 200; DashboardShell w/ activeTab="addresses" | ☐ | ☐ |
| Address list renders (or empty-state if none) | ☐ | ☐ |
| "Add address" button + form | ☐ | ☐ |
| Edit / delete buttons per row | ☐ | ☐ |
| Mobile: form fields stack | n/a | ☐ |

---

## Section E — Cross-cutting checks

| Check | Status | Notes |
|---|---|---|
| Session cookie lifetime ≥ 4h sliding (cfw-h8i) | ☐ | After sign-in, wait 4h+1m of normal-use, then reload /dashboard. Should NOT bounce to /account. If it does, cfw-h8i still open. |
| Session survives full page reload | ☐ | Click around, reload, still logged in. |
| Session survives new tab | ☐ | Open same URL in new tab → still logged in (cookie shared). |
| Sign-in → ?next=/dashboard/orders lands at orders | ☐ | Sign in via /account?next=/dashboard/orders — final URL should be /dashboard/orders. After cfw-v9zs lands and Stilgar fixes (currently next= always rewritten to /dashboard). |
| Forgot password full round-trip | ☐ | Submit forgot-password form → email arrives → click reset link → land at /account?reset=sent. Banner shown (post-cfw-2qp fix). |
| LogoutButton invalidates Wix session | ☐ | After logout, the wix-session cookie value should not be valid for re-fetches (verify via direct GET /api/members/v1/members/me with the captured cookie returns 401). |
| No third-party pixels on /account, /signup, /account/forgot-password, /dashboard/* (cfw-g8cr fix via #973) | ☐ | Capture network requests; assert no `googletagmanager.com/gtag/js`, no `connect.facebook.net/en_US/fbevents.js`, no `s.pinimg.com/ct/core.js`, no `analytics.tiktok.com/i18n/pixel/events.js`. |
| No SaleLightbox / ConsentBanner overlay covers content (cf-lsv4 fix via #969) | ☐ | All auth + dashboard routes should be modal-free. |

---

## Section F — Anticipated-bug verification (5 predictions from 2026-05-22 dry-run)

| Bead | Verified? | Method |
|---|---|---|
| cfw-2qp — /account?reset=sent UI absent | partially confirmed (same-content body); ☐ confirm with actual reset-link click | Submit forgot-password → click email link → land at /account?reset=sent → look for banner. |
| cfw-75e — welcome email skipped on email_verification_required branch | ☐ | Register → wait for verify email → click → sign in → check halworker85 inbox for welcome (or not). |
| cfw-h8i — session 4h fixed maxAge | ☐ | Sign in at T=0, leave tab open, reload /dashboard at T=4h+1m. Bounce = bug confirmed; stay = bug fixed. |
| cfw-epn — verifyPending "Back to sign up" doesn't clear form (SignUpForm only — AccountSignIn's verifyPending unreachable without enumeration-resistant account) | ✅ already confirmed; ☐ verify AccountSignIn branch once we can reach `email_verification_required` from /account | The cfw-fpnu fix likely makes AccountSignIn renderable for unverified accounts; once that lands, retest. |
| cfw-fpnu — unverified-account sign-in returns 502 | ✅ already confirmed; ☐ re-test post-fix | After opal's fix, sign in to unverified account → expect 200 + `{state:"email_verification_required"}` UI, not 502. |

---

## Section G — Mobile-only edge cases

| Check | mobile 390 |
|---|---|
| Header collapses to hamburger; hamburger opens menu containing the same nav items as desktop | ☐ |
| Form inputs trigger correct keyboard (`type="email"` opens email keyboard) | ☐ |
| Submit buttons reach min 44×44 px tap target (WCAG 2.5.5 AAA / 2.5.8 AA) | ☐ |
| Cookie banner doesn't permanently block above-the-fold content (it can dismiss) | ☐ |
| DashboardShell tab nav: scrollable horizontally if not all fit; current tab visible | ☐ |

---

## How to log failures

For each failed cell:
1. Note the cell coordinate (e.g., "D — /dashboard/orders — mobile 390")
2. Capture screenshot at `/Users/hal/gt/cfutons/crew/blaidd/account-flow-{tab}-{viewport}-{state}.png`
3. Capture relevant network request via `mcp__plugin_playwright_playwright__browser_network_request` if API-related
4. File bead `bd create -t bug -p {1|2|3}` in cfutons_web rig with: route, viewport, repro, screenshot, expected vs observed
5. Wire bd dep to cfw-o45 / cf-csxt / etc. as appropriate

If multiple cells fail with the same root cause, consolidate into one bead with a "scope" subsection.

---

## Open questions to resolve during the tour

1. **Verify-link landing URL** — does Wix's verification email point at a Wix-hosted page that bounces back to `/api/auth/session?code=…`, or at a deep link directly into cfw? Capture the URL from the actual email.
2. **WIX_CLIENT_ID_HEADLESS site mapping** — once Stilgar confirms, document which Wix site the production deploy targets. Add to `docs/runbooks/`.
3. **Wix Members "verify-on-register" toggle** vs the Headless API — is the toggle even authoritative for Headless? Likely Stilgar's CRITICAL escalation surfaces this.
4. **Per-tab `<title>` policy** — does each `/dashboard/*` tab get its own `<title>` (e.g., "Orders — My Account — Carolina Futons") via the layout's `title.template`? cfw-bgb tracks this.
5. **Session-renewal strategy** — when cfw-h8i fix lands, does it use the slide-on-access pattern or the proactive refresh-token pattern? Note in the runbook.

---

## When done

- Total cells: ~75
- Acceptance: ≥ 95% pass (i.e., ≤ 4 failures) before declaring the account flow "shippable to production traffic"
- File handoff mail to melania + mayor summarizing the matrix + the bead list
- Commit + push this file with results filled in to `cfutons_web/main`

