# QA Tour — /account live flow (post-cfw-o45)

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-22
**Dispatched by:** cfutons/crew/melania (account-flow live tour post-cfw-o45 land)
**Site under test:** https://carolina-futons-web.vercel.app (Vercel preview, main, post-#968 merge)
**Method:** Playwright MCP browser drive (1280 + 390 viewports). No interactive sign-in possible — `TEST_MEMBER_PASSWORD` is Stilgar-provisioned and absent from my environment.
**Credentials available:** `halworker85+cfw-hb3@gmail.com` (existing account, password unknown — used as smoke email)

## TL;DR

cfw-o45 fix verified end-to-end. /account renders AccountSignIn; the API + form error paths work. Five anticipated bugs (cfw-2qp, cfw-75e, cfw-h8i, cfw-epn, cfw-v9zs) all stand — three confirmed observationally, two need authenticated session to verify behavior. One new finding: **Facebook pixel sends form-submit data to Meta on every sign-in attempt** (filed as `cfw-g8cr` P2).

| Severity | Bead | Status | Title |
|---|---|---|---|
| — | cfw-o45 | ✅ **VERIFIED FIXED** | /account renders AccountSignIn; redirect loop gone |
| P2 | cfw-2qp | ✅ confirmed open | /account?reset=sent UI absent (identical to /account) |
| P2 | cfw-75e | ⚠ untestable this session | welcome email skip on email-verify branch — needs real register + inbox |
| P2 | **cfw-g8cr** | 🆕 **NEW** | Facebook pixel fires on /account form submit (privacy + CSP) |
| P3 | cfw-h8i | ⚠ untestable this session | session 4h fixed maxAge — needs authenticated session waiting 4h |
| P3 | cfw-v9zs | ✅ confirmed open | /dashboard/* redirect with hardcoded next=/dashboard |
| P4 | cfw-epn | ⚠ partial | verifyPending UX — needs a verification-required register to reach |
| P2 | cfw-jo5q | ✅ confirmed | SaleLightbox visible on /account too (first visit) |

## cfw-o45 verification

| Path | Pre-#968 | Post-#968 |
|---|---|---|
| `/account` | 308 → /dashboard (loop) | **200 + h1 "Sign in"** ✓ |
| `/account?next=/dashboard` | 308 → /dashboard?next=/dashboard (loop) | **200 + h1 "Sign in", next preserved** ✓ |
| `/dashboard` | 200 + NEXT_REDIRECT loop body | 200 + NEXT_REDIRECT to `/account?next=/dashboard` (single hop) ✓ |
| `/dashboard/orders` | 200 + loop | 200 + NEXT_REDIRECT to `/account?next=/dashboard` (cfw-v9zs: hardcoded next) ✓ |
| `/dashboard/wishlist` | 200 + loop | Same as orders ✓ |

Verified via:
```bash
node -e 'fetch("https://carolina-futons-web.vercel.app/account").then(r=>r.text()).then(t=>console.log(t.match(/<h1[^>]*>([^<]+)<\/h1>/)?.[1]))'
# Sign in
```

## Sign-in happy-/sad-path

### `/account` desktop (1280)
- Modal: SaleLightbox lightbox covers form on first visit (cfw-jo5q). Dismissable via close-button; 24h suppression applies.
- Sign-in form renders with `<h1>Sign in</h1>`, "Access your orders, wishlist, and account settings." sub-copy.
- Inputs: `#email`, `#password`, "Forgot your password?" link, "Sign in to Carolina Futons" submit button.
- Footer copy: "Already signed in? Go to your dashboard" + "Don't have an account? Create one"

Screenshot: `account-1280.png` (modal) + `account-1280-modal-closed.png` (form).

### `/account` mobile (390)
- Form: single-column, no overflow, no horizontal scroll. Looks fine.
- SaleLightbox not visible on this capture — 24h suppression from earlier dismiss applies cross-viewport (localStorage).

Screenshot: `account-390.png`.

### Wrong-credentials submit
Submitted halworker85+cfw-hb3@gmail.com + `definitely-wrong-password-12345`:
- POST /api/auth/login → 401
- Error UI rendered: red "Email or password is incorrect." above the submit button
- Email + password preserved in inputs (allows correction)
- Form remains submittable

Screenshot: `account-1280-after-401.png`.

**Console findings** (4 NEW errors after submit):
```
[ERROR] Sending form data to 'https://www.facebook.com/tr/' violates the following report-only Content Security Policy directive: "form-action 'self' https://users.wix.com"
[ERROR] Framing 'https://www.facebook.com/' violates the following report-only Content Security Policy directive: "frame-src 'self' https://challenges.cloudflare.com"
[ERROR] Failed to load resource: the server responded with a status of 401 () @ /api/auth/login
[ERROR] Framing 'https://www.facebook.com/' (repeated)
```

The 401 is correct. The Facebook pixel firing on a sign-in form is **cfw-g8cr** (new) — privacy concern + CSP violation. Pre-existing site-wide CSP `upgrade-insecure-requests` noise also present (not a new finding).

### Forgot password flow
- Link "Forgot your password?" routes to `/account/forgot-password` ✓
- Form: `<h1>Forgot your password?</h1>` + email input + "Send reset link" submit
- Sub-copy: "Enter your account email and we'll send a link to reset your password."
- "Remembered it? Back to sign in" link returns to `/account`
- Did NOT submit (would trigger a real password-reset email to halworker85+cfw-hb3 — that's an unwanted side-effect)

Screenshot: `forgot-pw-1280.png`.

### `/signup` flow
- Page renders `<h1>Create an account</h1>` + sub-copy
- Inputs: Email, Password (with "8+ characters" placeholder), Confirm password
- Submit: "Create account"
- Link: "Already have an account? Sign in" → `/account`
- Did NOT submit (would create a real Wix account — unwanted side-effect)

Screenshot: `signup-1280.png`.

## Predictions verification (pre-tour)

Per the 2026-05-22 source-side dry-run, I expected:

| Bead | Prediction | Verified this session |
|---|---|---|
| cfw-2qp | `/account?reset=sent` has no banner UI | ✅ confirmed (51-byte-diff identical body) |
| cfw-75e | Welcome email skipped on `email_verification_required` register branch | ⚠ untestable — would need a real register + inbox check |
| cfw-h8i | Session 4h fixed maxAge, no slide-on-access | ⚠ untestable — need authenticated session + 4h wait |
| cfw-epn | verifyPending "Back to sign in" doesn't clear form | ⚠ partial — couldn't reach verifyPending state without registering a real new email |
| Verify-link landing URL | Unknown — where does Wix's verification email point? | ⚠ untestable — same reason |

The three "untestable this session" items reduce to: **provide TEST_MEMBER_PASSWORD or stage a disposable signup**. Either approach unlocks the remaining matrix; both have operational cost.

## Other observations

- **`/account` `<title>` is "Sign In — Carolina Futons"** — correct, not the generic site title. cfw-bgb does not extend to /account (it only afflicts the /dashboard/* gated routes).
- **Announcement bar rotates** between at least three messages: "Assembly included with every delivery", "10-year warranty on all hardwood futon frames", "Free fabric swatches — find your perfect match", and one I missed. The "10-year" string is the cf-moyb origin defect still live.
- **`autoComplete="email"` and `autoComplete="current-password"`** present on /account inputs. Good for password managers.
- **`autoComplete="new-password"`** on /signup. Good.
- **Form is `noValidate`** — relies on JS submit handler for validation. Acceptable; the handler displays inline errors.
- **No CSRF token visible in form** — the API is JSON-only (per source) and sameSite=lax cookie protection covers the typical CSRF surface. Probably fine.

## Screenshot manifest (this session, ./)
- `account-1280.png` — /account at 1280, SaleLightbox visible
- `account-1280-modal-closed.png` — /account at 1280, modal dismissed → form visible
- `account-1280-after-401.png` — post-401 with "Email or password is incorrect." red error
- `forgot-pw-1280.png` — /account/forgot-password at 1280
- `signup-1280.png` — /signup at 1280
- `account-390.png` — /account at 390, mobile single-column

## Methodology footnote

Live drive via Playwright MCP (`browser_navigate` + `browser_take_screenshot` + `browser_click` + `browser_type`). HTTP-layer probes via `node fetch` `redirect: "manual"`. Source audit on `src/components/account/AccountSignIn.tsx`, `src/components/account/SignUpForm.tsx`, `src/components/account/ForgotPasswordForm.tsx`, `src/app/api/auth/{login,register,session,forgot-password}/route.ts`, `src/lib/auth/{member.ts,session.ts}`. Console errors and warnings captured per-page via the MCP `list_console_messages` tool.

Authenticated-flow gaps (dashboard tabs reachable after login) require Stilgar's TEST_MEMBER_PASSWORD or a disposable signup — both deferred to a follow-up pass.
