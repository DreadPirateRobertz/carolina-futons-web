# CFutons Frontend Integration Guide

> **Audience**: Engineers integrating with, extending, or maintaining the Carolina Futons Vercel frontend.
> **Stack**: Next.js 16 (App Router) + Wix Headless (OAuth, Stores, Ecom, Data, Blog)
> **Updated**: 2026-05-25

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Directory Structure](#2-directory-structure)
3. [Environment Variables](#3-environment-variables)
4. [Authentication Flow](#4-authentication-flow)
5. [Wix Integration Layer](#5-wix-integration-layer)
6. [Server Actions](#6-server-actions)
7. [API Routes](#7-api-routes)
8. [Data Flows](#8-data-flows)
9. [Key Shared Utilities](#9-key-shared-utilities)
10. [Component Architecture](#10-component-architecture)
11. [Development Setup](#11-development-setup)
12. [Observability](#12-observability)

---

## 1. Architecture Overview

Carolina Futons Web (`carolina-futons-web`) is a **Next.js 16 App Router** headless frontend for a physical furniture retailer. It talks to **Wix Headless** for catalog, cart, checkout, member auth, data collections, and blog — while keeping all Wix SDK calls on the server.

### Core principles

- **Server-first**: All Wix SDK calls are gated with `import "server-only"`. The browser never touches a Wix token directly.
- **Server Actions** are the primary mutation surface (cart, wishlist, addresses). No REST client in the browser for mutations.
- **Fixture mode**: `NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1` returns static products; used in Vercel preview builds so deploys don't hit production Wix catalog. **Never set in prod.**
- **ISR**: Product pages revalidate every ~1 hour. Category pages and sitemaps have shorter windows. Wix CMS webhooks trigger on-demand revalidation via `/api/revalidate`.
- **No monorepo**: Single Next.js app, no turborepo or workspace packages.

### Runtime

- **Node.js 24** (Vercel Fluid Compute, not edge functions)
- **Turbopack** enabled for dev (`next dev --turbopack`)
- **TypeScript strict mode** — no `any`, no implicit returns

---

## 2. Directory Structure

```
src/
├── app/                    # App Router pages + API routes
│   ├── (member)/           # Grouped: authenticated surfaces (dashboard, wishlist, addresses)
│   ├── actions/            # Server Actions (18 files)
│   ├── api/                # API route handlers (27 route.ts files)
│   ├── admin/              # Owner-only content management UI
│   ├── blog/               # Blog index + [slug] detail
│   ├── cart/               # Cart page
│   ├── compare/            # Product comparison
│   ├── design-a-room/      # Room planner
│   ├── financing/          # Financing info page
│   ├── getting-it-home/    # Delivery/setup info page
│   ├── guides/             # Buying & care guides
│   ├── near/               # Local SEO city landing pages
│   │   ├── page.tsx        # /near index — 8 city grid
│   │   └── [city-slug]/    # /near/asheville-nc etc.
│   ├── products/[slug]/    # Product Detail Page
│   ├── reviews/            # Reviews + ReviewFilter
│   ├── shop/               # PLP hub + category pages
│   │   └── [category]/     # /shop/futon-frames, /shop/mattresses etc.
│   ├── sitemap.ts          # Dynamic XML sitemap (40+ routes)
│   └── layout.tsx          # Root layout: fonts, providers, Header, Footer
│
├── components/             # UI components (43 directories)
│   ├── analytics/          # GA4, Meta Pixel, TikTok, Pinterest, ConsentBanner
│   ├── cart/               # CartProvider, CartHydrator, CartDrawer, CartLineItem
│   ├── member/             # Dashboard, Addresses, Orders, Preferences
│   ├── motion/             # PageTransition, LenisProvider, MotionProvider
│   ├── plp/                # CategoryPills, PLPControls, PLPPagination
│   ├── product/            # PdpInteractive, ProductCard, PdpReviews, CustomerQa
│   ├── seo/                # JsonLd
│   ├── site/               # Header, Footer, CompareBar, AnnouncementBar, TrustBar
│   └── ui/                 # shadcn/ui primitives (Button, Input, Dialog, etc.)
│
├── lib/                    # Shared utilities (43 directories)
│   ├── auth/               # Session, member, owner auth helpers
│   ├── business/           # BUSINESS constants (address, phone, email, etc.)
│   ├── env.ts              # env() / optionalEnv() with explicit key registry
│   ├── fixtures/           # Static product fixture data for preview builds
│   ├── hooks/              # React hooks: useTimeOfDay, useCart, useCompare, etc.
│   ├── og.ts               # DEFAULT_OG_IMAGE, SOCIAL_CARD_DIMENSIONS
│   ├── observability/      # logError(), logWarn()
│   ├── seo/                # JSON-LD builders, twitter-from-og, resolveSiteUrl
│   └── wix/                # All Wix SDK + Velo integration (see §5)
│
└── types/                  # Shared TypeScript interfaces
```

---

## 3. Environment Variables

### Required (throw at runtime if missing)

| Variable | Purpose |
|----------|---------|
| `WIX_CLIENT_ID_HEADLESS` | Wix Headless OAuth client ID — used for all member/owner auth flows. Different values for prod vs preview (see Vercel env config). |
| `WIX_BACKEND_KEY` | Server-side Wix backend API key for admin operations (content editing, audit log). |
| `WIX_WEBHOOK_SECRET` | HMAC shared secret for validating Wix CMS webhook signatures on `/api/revalidate`. |
| `WIX_API_KEY` | Site-scoped Wix REST API key for admin image upload (`/api/admin/image-upload`). Distinct from `WIX_BACKEND_KEY`. |

### Optional with defaults

| Variable | Default | Purpose |
|----------|---------|---------|
| `WIX_VELO_SITE_URL` | `https://www.carolinafutons.com` | Base URL for HTTP calls to Wix Velo `/_functions/<method>` |
| `NEXT_PUBLIC_SITE_URL` | `https://carolinafutons.com` | Canonical URL used in OG metadata, sitemap, JSON-LD, checkout callbacks |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID` | `G-E88HTNX5RJ` | Google Analytics 4 measurement ID |
| `NEXT_PUBLIC_META_PIXEL_ID` | `314889864231730` | Meta (Facebook) Pixel ID |

### Public (browser-visible)

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_USE_FIXTURE_PRODUCTS` | Set to `"1"` in preview builds — returns static fixtures instead of live Wix catalog. **Never set in prod.** |
| `NEXT_PUBLIC_TIKTOK_PIXEL_ID` | TikTok Pixel ID (optional) |
| `NEXT_PUBLIC_PINTEREST_TAG_ID` | Pinterest Tag ID (optional) |
| `NEXT_PUBLIC_SENTRY_DSN` | Client-side Sentry DSN |
| `NEXT_PUBLIC_VERCEL_ENV` | Injected by Vercel (`production`, `preview`, `development`) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key for form protection |

### Server-only (not exposed to browser)

| Variable | Purpose |
|----------|---------|
| `SENTRY_DSN` | Server-side Sentry DSN |
| `GOOGLE_SITE_VERIFICATION` | Google Search Console meta verification token |
| `BING_SITE_VERIFICATION` | Bing Webmaster Tools verification token |
| `OWNER_EMAILS` | Comma-separated owner email addresses for access control |
| `WISHLIST_SHARE_SECRET` | HMAC secret for wishlist share tokens |
| `CROSS_RIG_SECRET` | Secret for cross-rig product connection API |
| `LOG_PII_SALT` | Salt for hashing PII in structured logs |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Email sending config |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile server-side secret |
| `WIX_AUTH_DEBUG_TOKEN` | Debug token for fetching auth diagnostics in production |
| `WIX_PROVISION_SITE_ID` | Wix site ID for provisioning scripts (not runtime) |

### Environment access pattern

```typescript
// src/lib/env.ts
import { env, optionalEnv } from "@/lib/env";

const clientId = env("WIX_CLIENT_ID_HEADLESS");  // throws if missing
const veloUrl = optionalEnv("WIX_VELO_SITE_URL"); // returns default
```

---

## 4. Authentication Flow

### Member OAuth (Wix-hosted)

```
Client                    CFW Server              Wix
  |                           |                    |
  |-- POST /api/auth/session ->|                    |
  |                           |-- generateOAuthData |
  |                           |-- set wix-oauth-data cookie (10min)
  |<-- { authUrl } -----------|                    |
  |                           |                    |
  |-- redirect to authUrl ----|---------------->   |
  |                           |          user auth |
  |<-- redirect to /api/auth/session?code=&state= -|
  |                           |                    |
  |-- GET /api/auth/session?code=&state= ->|       |
  |                           |-- validate state   |
  |                           |-- getMemberTokens(code)
  |                           |-- set wix-session cookie (httpOnly)
  |<-- redirect to /dashboard |                    |
```

**Cookie contract:**
- `wix-session`: JSON string `{ accessToken: { value: string }, refreshToken: { value: string } }`. httpOnly, secure, sameSite=lax, path=/.
- `wix-oauth-data`: Temporary OAuth state cookie. 10-minute TTL. Deleted after callback.

**Session helpers** (`src/lib/auth/`):

```typescript
// Check if current request is an authenticated member
import { getMemberSession } from "@/lib/auth/member";
const session = await getMemberSession(); // { tokens, accessToken, memberId } | null

// Protect a Server Action
import { withMember } from "@/lib/auth/member";
export const myAction = withMember(async (session, ...args) => { ... });

// Owner (admin) session
import { getOwnerSession } from "@/lib/auth/owner";
const ownerSession = await getOwnerSession(); // same shape | null
```

**Role distinction:**
- `refreshToken.role === "member"` → regular member session
- `refreshToken.role === "owner"` → owner (admin) session — same cookie, different role

### Password reset flow

1. POST `/api/auth/forgot-password` with `{ email }` → calls Wix `sendPasswordResetEmail()`
2. Wix sends email with link to its hosted password form
3. On completion Wix redirects back with a token
4. Token is exchanged for a fresh session

---

## 5. Wix Integration Layer

All Wix code lives in `src/lib/wix/`. Every file that imports the Wix SDK is gated with `import "server-only"`.

### Wix client setup (`src/lib/wix-client.ts`)

```typescript
import { getWixClient }             from "@/lib/wix-client"; // unauthenticated
import { getWixClientWithTokens }   from "@/lib/wix-client"; // member/owner context
```

Wix SDK modules imported: `products`, `collections`, `items` (Data), `members`, `currentCart`, `checkout`, `orders`, `redirects`, `posts` (blog), `recovery`.

### Module reference

| Module | File | Key exports |
|--------|------|-------------|
| Catalog | `wix/products.ts` | `listProducts()`, `getProduct()`, `getProductBySlug()`, `searchProducts()`, `queryProductVariants()`, `getCollectionBySlug()` |
| PLP | `wix/plp.ts` | `getCollectionPlp(slug, sort, filters, page)` |
| Cart | `wix/cart.ts` | `getCurrentCart()`, `addToCart(lines)`, `removeFromCart(lineId)`, `updateLineItemQuantity(lineId, qty)`, `applyCoupon(code)`, `removeCoupon()` |
| Checkout | `wix/checkout.ts` | `initCheckout(cartId, callbackUrls)` → returns Wix-hosted checkout URL |
| Members | `wix/members.ts` | `getCurrentMember()`, `getMember(memberId)` |
| Orders | `wix/orders.ts` | `getOrder(orderId)`, `queryOrders(memberId, page)` |
| Wishlist | `wix/wishlist.ts` | `addWishlistItem(productId)`, `removeWishlistItem(productId)`, `fetchWishlist(memberId)`, `isProductOnWishlist(productId)` |
| Data (generic) | `wix/data.ts` | `lookupCollectionItemByKey(collection, key)`, `upsertCollectionItemByKey(collection, key, data)`, `queryCollectionItems(collection, filter)` |
| Blog | `wix/blog.ts` | `searchPosts(query)`, `getPostBySlug(slug)` |
| Product Q&A | `wix/product-qa.ts` | `insertProductQuestion(productId, question)`, `getQaCacheTags(productId)` |
| Product images | `wix/product-image-write.ts` | `uploadProductImage(productId, imageBuffer)` (owner-only) |
| Wix image | `wix/wix-image.ts` | `wixImageUrl(wixUri, width, height)` → CDN URL |
| Error logging | `wix/errors.ts` | `logWixFailure(error, context)` → Sentry with Wix metadata |

### Wix Data collections used

| Collection | Purpose |
|-----------|---------|
| `SiteContent` | Owner-editable copy (hero text, announcement bar, etc.) |
| `OwnerAuditLog` | Admin action audit trail |
| `SiteContentHistory` | Edit history for SiteContent keys |
| `ProductQandA` | Customer-submitted product questions |
| `WishlistItems` | Member wishlist items |

### Velo (HTTP) integration (`src/lib/wix/velo-client.ts`)

Velo functions live on the Wix site and are called via HTTP from the Next.js server:

```
GET/POST https://<WIX_VELO_SITE_URL>/_functions/<methodName>
Headers: Authorization: Bearer <accessToken>
```

**Velo endpoints called:**

| Method path | Called from | Purpose |
|-------------|-------------|---------|
| `/_functions/mailingListSignups` | `src/app/api/newsletter/route.ts` | Newsletter subscribe |
| `/_functions/pushNotificationService/<action>` | `src/app/actions/preferences.ts` | Push notification opt-in/out |
| `/_functions/giftRegistry/<action>` | `src/app/actions/registry.ts` | Gift registry CRUD |
| `/_functions/referralProgram/<action>` | `src/app/actions/referral.ts` | Referral program |
| `/_functions/loyaltyProgram/<action>` | `src/app/actions/loyalty.ts` | Loyalty points |
| `/_functions/emailTriggers/<type>` | `src/app/api/email/trigger/route.ts` | Trigger transactional emails |
| `/_functions/productQA` | `src/lib/wix/product-qa.ts` | Product Q&A reads |
| `/_functions/CartSessions` | `src/lib/wix/cart-session-dual-write.ts` | Fire-and-forget mobile bridge |

---

## 6. Server Actions

All files in `src/app/actions/` are marked `"use server"` and called directly from React components. No fetch() or axios — the Next.js bundler handles the RPC.

### Cart (`actions/cart.ts`)

```typescript
addItemAction(productId: string, variantId: string, quantity: number): Promise<CartResult>
removeItemAction(lineItemId: string): Promise<CartResult>
updateLineItemQuantity(lineItemId: string, quantity: number): Promise<CartResult>
applyCouponAction(couponCode: string): Promise<CartResult>
removeCoupon(): Promise<CartResult>
hydrateCartAction(): Promise<WixCart | null>
```

**Pattern**: Each mutating action calls the corresponding `src/lib/wix/cart.ts` function, then calls `syncCartSession(cart)` (fire-and-forget Velo mirror for the mobile app), then revalidates the `/cart` path.

### Wishlist (`actions/wishlist.ts`)

```typescript
addToWishlist(productId: string): Promise<void>
addToWishlistFromPdp(productId: string): Promise<WishlistResult>
removeFromWishlist(productId: string): Promise<void>
getWishlist(): Promise<WishlistItem[]>
isOnWishlist(productId: string): Promise<boolean>
getWishlistCount(): Promise<number>
```

All wishlist actions require an authenticated member session (wrapped with `withMember`).

### Addresses (`actions/addresses.ts`)

```typescript
getMyAddresses(): Promise<Address[]>
addAddress(address: AddressInput): Promise<void>
editAddress(addressId: string, address: AddressInput): Promise<void>
deleteAddress(addressId: string): Promise<void>
deleteAllAddresses(): Promise<void>
```

> **Note**: Wix Contacts API uses array overwrite semantics — to edit one address, fetch all addresses, modify the target, write the full array back. This is handled transparently in `editAddress`.

### Checkout (`actions/checkout.ts`)

```typescript
startCheckoutAction(callbackPath?: string): Promise<{ checkoutUrl: string }>
```

Initiates a Wix-hosted checkout session. Returns the Wix checkout URL for client redirect. On completion, Wix redirects to `NEXT_PUBLIC_SITE_URL/checkout/callback?orderId=...`.

### Other actions

| File | Purpose |
|------|---------|
| `preferences.ts` | Push notification opt-in/out (delegates to Velo) |
| `registry.ts` | Gift registry CRUD (delegates to Velo) |
| `referral.ts` | Referral program actions |
| `loyalty.ts` | Loyalty points read/redeem |
| `gamification.ts` | Spin wheel, survey, quiz actions |
| `notify-me.ts` | `notifyMeAction(productId)` — back-in-stock signup |
| `quick-view.ts` | `getQuickViewProduct(slug)` — fetch product for quick-view modal |
| `swatch-request.ts` | `submitSwatchRequest(formData)` — delegates to `/api/swatch-request` |
| `contact.ts` | `submitContact(formData)` — scaffolded, pending Velo integration |
| `survey.ts` | NPS survey submission (forwards Bearer token to Velo) |
| `consent.ts` | Analytics consent state management |

---

## 7. API Routes

All routes in `src/app/api/`. Conventions: return `Response.json()`, use `NextResponse` only when needed for redirects/cookies. Authentication: read `wix-session` cookie, call `getMemberSession()` / `getOwnerSession()`.

### Authentication

| Route | Method | Description |
|-------|--------|-------------|
| `/api/auth/session` | POST | Generate OAuth URL → set `wix-oauth-data` cookie |
| `/api/auth/session` | GET | OAuth callback → exchange code, set `wix-session` cookie, redirect |
| `/api/auth/login` | POST | Email/password login. Returns `{ state: "success" | "EMAIL_VERIFICATION_REQUIRED" | "OWNER_APPROVAL_REQUIRED" }` |
| `/api/auth/register` | POST | Member registration |
| `/api/auth/forgot-password` | POST | Trigger Wix password reset email |

### Catalog & Search

| Route | Method | Request | Response |
|-------|--------|---------|----------|
| `/api/search` | GET | `?q=<query>` | `{ products: WixProduct[], posts: BlogPost[], totalProducts: number, totalPosts: number }` |
| `/api/product-qa` | POST | `{ productId, question, name? }` | `{ ok: true }` or error |

### Commerce

| Route | Method | Description |
|-------|--------|-------------|
| `/api/cart` | GET/POST/DELETE | Stub (501) — use Server Actions for cart mutations |
| `/api/order-lookup` | GET | `?email=&orderId=` → order detail |
| `/api/returns/submit` | POST | Return request submission |
| `/api/warranty/register` | POST | Warranty registration |
| `/api/warranty/claim` | POST | Warranty claim submission |

### Communication

| Route | Method | Request | Response |
|-------|--------|---------|----------|
| `/api/newsletter` | POST | `{ email }` | `{ ok: true }` or `{ error: string }` (400 for invalid JSON, 429 for rate limit) |
| `/api/notify-me` | POST | `{ productId, email }` | `{ ok: true }` or error |
| `/api/swatch-request` | POST | FormData with swatch selections | `{ ok: true }` or error |
| `/api/email/trigger` | POST | `{ type: "welcome" | "cart-recovery", email }` | `{ ok: true }` or `{ error }` |
| `/api/contact` | POST | Contact form (scaffolded) | — |

### Admin (owner-only)

| Route | Method | Description |
|-------|--------|-------------|
| `/api/admin/sign-out` | POST | Clear `wix-session` cookie |
| `/api/admin/site-content` | POST | Upsert owner-editable content (validated, sanitized, logged) |
| `/api/admin/site-content/history` | GET | `?key=<contentKey>` → edit history |
| `/api/admin/audit/export` | GET | Export audit log CSV |
| `/api/admin/image-upload` | POST | multipart/form-data — upload product image to Wix media |
| `/api/admin/product-image` | POST | Attach uploaded image to product variant |

### Platform

| Route | Method | Description |
|-------|--------|-------------|
| `/api/health` | GET | Health check → `{ ok: true }` |
| `/api/revalidate` | POST | Wix CMS webhook → verify HMAC sig, call `revalidateTag()`. Anti-replay: 5-minute window. |
| `/api/csp-report` | POST | CSP violation ingestion (logs to Sentry) |
| `/api/cross-rig` | GET | Cross-rig product connections |
| `/api/delivery-zone` | GET | `?zip=<zip>` → local delivery eligibility |

### `/api/revalidate` webhook contract

```
POST /api/revalidate
Headers:
  X-Wix-Signature: <HMAC-SHA256 of body, hex>
  Content-Type: application/json

Body: {
  "event": "content.updated" | "product.updated",
  "entityId": "<productId | contentKey>",
  "timestamp": "<ISO8601>"
}

Response 200: { revalidated: true }
Response 401: { error: "invalid signature" }
Response 409: { error: "replay detected" }
```

---

## 8. Data Flows

### Product listing (PLP)

```
URL: /shop/futon-frames

page.tsx (Server Component)
  └─ getCollectionPlp("futon-frames", sort, filters, page)
       └─ src/lib/wix/plp.ts
            └─ getWixClient() → collections.queryProducts()
                 returns: WixProduct[] with { _id, name, slug, price, media, variants, collections }
  └─ <ProductCard product={...} /> — renders with ISR, revalidate every 30min
```

**Fixture mode bypass**: If `NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1"`, `listProducts()` returns static data from `src/lib/fixtures/products.ts` and skips the Wix SDK call entirely.

### Product detail (PDP)

```
URL: /products/kingston-futon-frame

page.tsx (Server Component)
  ├─ getProductBySlug("kingston-futon-frame")
  │    └─ src/lib/wix/products.ts → unstable_cache({ tags: ["product:kingston-futon-frame"] })
  └─ queryProductVariants(productId)
       └─ returns variant pricing by { Size, Finish } choice matrix

<PdpInteractive /> — Client Component
  ├─ Selection state: Size + Finish (useState)
  ├─ Price update: look up variant price from server-fetched matrix
  └─ "Add to Cart" → addItemAction(productId, variantId, qty)
```

**Cache invalidation**: Wix sends webhook to `/api/revalidate` on product update → `revalidateTag("product:<slug>")`.

### Cart (server-side persistence)

```
Client calls addItemAction(productId, variantId, 1)
  └─ Server Action: src/app/actions/cart.ts
       ├─ Read wix-session cookie → get accessToken
       ├─ getWixClientWithTokens(tokens)
       ├─ currentCart.addToCurrentCart([lineItem])    ← Wix Ecom cart (server-side, keyed to session)
       ├─ syncCartSession(cart)                        ← fire-and-forget Velo mirror
       ├─ revalidatePath("/cart")
       └─ return updated cart

CartProvider (React Context)
  ├─ State: cartLines[], isOpen (boolean)
  ├─ CartHydrator Server Component → fetches cart on initial load
  └─ Optimistic updates: add/remove optimistically, revert on error
```

### Wix CMS content (SiteContent)

```
Admin edits via /admin dashboard
  └─ POST /api/admin/site-content { key: "hero.headline", value: "..." }
       ├─ Validate + sanitize
       ├─ upsertCollectionItemByKey("SiteContent", key, { value, updatedAt })
       ├─ revalidateTag("site-content")
       └─ Append to SiteContentHistory

Page fetch:
  getSiteContent("hero.headline")
    └─ unstable_cache(() => lookupCollectionItemByKey("SiteContent", key), { tags: ["site-content"] })
```

---

## 9. Key Shared Utilities

### Business constants (`src/lib/business/contact-info.ts`)

```typescript
export const BUSINESS = {
  name: "Carolina Futons",
  street: "824 Locust Street, Suite 200",
  city: "Hendersonville",
  state: "NC",
  zip: "28792",
  phone: "(828) 252-9449",
  phoneHref: "tel:+18282529449",
  email: "carolinafutons@gmail.com",
  emailHref: "mailto:carolinafutons@gmail.com",
  foundedYear: 1991,
  warrantyYears: 15,
};

export const SOCIALS = [
  { name: "Facebook",  href: "https://www.facebook.com/carolinafutons" },
  { name: "Instagram", href: "https://www.instagram.com/carolinafutons" },
  { name: "TikTok",    href: "https://www.tiktok.com/@carolinafutons" },
  { name: "Pinterest", href: "https://www.pinterest.com/carolinafutons" },
];
```

**Never hardcode these values in page copy** — always reference `BUSINESS.*`. This is the single source of truth for all contact information and policy claims.

### OG / social metadata (`src/lib/og.ts`)

```typescript
export const DEFAULT_OG_IMAGE = {
  url: "https://static.wixstatic.com/...",  // CDN-hosted 1200×630 JPG
  width: 1200,
  height: 630,
  alt: "Carolina Futons showroom",
};
```

### SEO utilities (`src/lib/seo/`)

```typescript
// Resolve canonical site URL
import { resolveSiteUrl } from "@/lib/seo/json-ld";
const siteUrl = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

// Build JSON-LD schemas
import {
  buildOrganizationSchema,    // Organization + PostalAddress + sameAs socials
  buildLocalBusinessSchema,   // LocalBusiness (for /contact, /visit, /near pages)
  buildBreadcrumbSchema,      // BreadcrumbList
  buildProductSchema,         // Product + Offer
} from "@/lib/seo/json-ld";

// OG → Twitter card
import { twitterFromOpenGraph } from "@/lib/seo/twitter-from-og";
export const metadata = {
  openGraph: OG,
  twitter: twitterFromOpenGraph(OG),
};
```

### JsonLd component (`src/components/seo/JsonLd.tsx`)

```tsx
import { JsonLd } from "@/components/seo/JsonLd";

// Inject <script type="application/ld+json"> into the page head
<JsonLd id="jsonld-local-business" schema={buildLocalBusinessSchema(siteUrl)} />
```

### Time-of-day hook (`src/lib/hooks/useTimeOfDay.ts`)

```typescript
export type TimeOfDayState = {
  phase: "day" | "golden" | "night";
  time: number;          // 0–24 (hour decimal, only updated if trackTime=true)
  mounted: boolean;
  reduceMotion: boolean;
};

// Usage
const { phase, mounted, reduceMotion } = useTimeOfDay();
const { phase, time, mounted } = useTimeOfDay({ trackTime: true }); // ~60Hz RAF
```

**Important for test mocks** — `TimeOfDayState` requires all four fields including `time: number`. Missing `time` causes TS2345.

---

## 10. Component Architecture

### Layout providers (root `layout.tsx`)

```
RootLayout
  ├─ CartProvider         — global cart state (React Context)
  ├─ LenisProvider        — smooth scroll (Lenis)
  ├─ MotionProvider       — Framer Motion AnimatePresence
  ├─ ConsentClientBoot    — analytics consent hydration
  ├─ <Header />           — sticky header with AnnouncementBar + hamburger + ThemeToggle
  ├─ {children}           — page content
  └─ <Footer />           — full footer with LivingFooterScene (time-of-day sky animation)
```

### Header (`src/components/site/Header.tsx`)

- Desktop: logo, primary nav (Shop dropdown, pages), ThemeToggle, cart icon, account icon
- Mobile: hamburger → `<HeaderMobileMenu />` drawer with ThemeToggle at drawer footer
- `announcementBar` prop: optional string for dismissible top bar
- `cf-kxij`: hero tagline on homepage rendered as `<h2>` (not `<h1>`) — page `<h1>` is FilterFirst theme heading

### Footer (`src/components/site/Footer.tsx`)

- `<LivingFooterScene />` — time-of-day SVG sky animation (stars at night, sun arc at day)
- Social links, address, phone, email from BUSINESS constants
- Links: Warranty, Shipping, Returns, Privacy, Sitemap
- `cf-qyq1`: sky scene at bottom (replaced static mountain divider)

### ProductCard

Renders in both PLP grid and quick-view. Props: `product: WixProduct`, `priority?: boolean` (for LCP images).

### PdpInteractive (Client Component)

State machine for finish/size selection, variant price display, add-to-cart. Key: variant price lookup is done client-side from the full variant matrix fetched server-side at page load.

### CompareBar

Floating bar that tracks up to 3 products for comparison. State via `useCompare()` hook. Persisted to `localStorage`. `cf-r8z1`: wraps in `<section role="region" aria-label="Compare products">` landmark.

### TrustBar

5 trust items (White-Glove Delivery, Handcrafted, Financing, Free Swatches, 15-Year Guarantee). `cf-hrwm`: all 5 items link to relevant pages.

---

## 11. Development Setup

### Prerequisites

- Node.js 24
- npm (not pnpm or yarn)

### Steps

```bash
git clone https://github.com/DreadPirateRobertz/carolina-futons-web.git
cd carolina-futons-web
npm install

# Create local env file
cp .env.example .env.local
# Fill in: WIX_CLIENT_ID_HEADLESS, WIX_BACKEND_KEY, WIX_WEBHOOK_SECRET, WIX_API_KEY

npm run dev          # → http://localhost:3000
```

> Auth OAuth callback is configured to accept `http://localhost:3000/api/auth/session` on the Wix Headless staging client (`WIX_CLIENT_ID_HEADLESS` preview value = `6b4d4894-...`).

### Preview builds (fixture mode)

Vercel preview deployments automatically set `NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1`. This makes `listProducts()` return static fixture data from `src/lib/fixtures/products.ts` — no Wix API calls. Cart, auth, and checkout still need real Wix credentials.

### Key scripts

```bash
npm run dev              # Dev server (Turbopack)
npm run build            # Production build
npm run typecheck        # TypeScript strict check (0 errors required for CI)
npm run lint             # ESLint (0 errors required for CI)
npm run test             # Vitest unit + integration tests
npm run test:coverage    # Coverage report
npm run test:e2e         # Playwright E2E (requires running server)
```

### CI workflow (`.github/workflows/ci.yml`)

Three parallel jobs on every PR:
1. **lint-typecheck-test**: ESLint → TypeScript → Vitest (fails fast; coverage ratcheted)
2. **seed-coverage**: Coverage threshold check (auto-ratchets on merge to main)
3. **e2e**: Playwright against `next build && next start`

**Pre-existing e2e flakes** (do not block merge):
- `a11y-axe.spec.ts` — axe WCAG violations on decorative image overlays
- `auth-smoke.spec.ts` — Wix OAuth broken in CI environment → 502 cascade
- Any Wix-catalog test when Wix returns HTTP 500 (productQA empty collection)

Admin-merge criteria: `lint-typecheck-test ✅ + seed-coverage ✅ + e2e = pre-existing flake`.

---

## 12. Observability

### Sentry

- **Client**: initialized in `instrumentation.ts`, DSN from `NEXT_PUBLIC_SENTRY_DSN`
- **Server**: initialized in `instrumentation.ts`, DSN from `SENTRY_DSN`
- Wix errors tagged with `{ wixErrorCode, wixModule }` via `logWixFailure()`

### Logging

```typescript
import { logError, logWarn } from "@/lib/observability/log";

logError("cart:addItem failed", { productId, error });
logWarn("productQA: 500 from Velo", { productId });
```

### Cache tags (for `revalidateTag`)

| Tag pattern | Invalidated by |
|-------------|---------------|
| `product:<slug>` | Wix product update webhook |
| `collection:<slug>` | Wix collection update webhook |
| `site-content` | Admin content edit via `/api/admin/site-content` |
| `blog-post:<slug>` | Wix blog post publish webhook |
| `product-qa:<productId>` | New Q&A submission |

---

## Appendix: Wix SDK module → Next.js import map

| Wix module | Import in cfw |
|-----------|---------------|
| `@wix/stores` (products, collections) | `src/lib/wix/products.ts`, `src/lib/wix/plp.ts` |
| `@wix/ecom` (cart, checkout, orders) | `src/lib/wix/cart.ts`, `src/lib/wix/checkout.ts`, `src/lib/wix/orders.ts` |
| `@wix/members` | `src/lib/wix/members.ts` |
| `@wix/data` (Data collections) | `src/lib/wix/data.ts`, `src/lib/wix/wishlist.ts`, `src/lib/wix/product-qa.ts` |
| `@wix/blog` | `src/lib/wix/blog.ts` |
| `@wix/auth` | `src/lib/wix-client.ts`, `src/app/api/auth/session/route.ts` |
| `@wix/media` | `src/lib/wix/media.ts`, `src/lib/wix/wix-image.ts` |
| Velo HTTP | `src/lib/wix/velo-client.ts` |
