// Thin typed accessors for the Wix Stores module.
// Keep these as 1-call wrappers so downstream consumers import once per helper
// instead of pulling the full Wix client construct into page/route files.
//
// Each reader catches SDK failures and returns null/[] so a transient Wix
// outage renders as an empty PLP / 404 PDP instead of a raw 500. Unexpected
// errors (programmer bugs, etc.) are still caught to keep the page up, but
// are flagged as "unexpected" in Sentry so they don't hide inside Wix-outage
// noise.
//
// NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1 bakes fixture data at build time so
// Vercel preview builds can exercise cart/checkout/shipping flows without
// touching the production Wix catalog. This flag MUST NOT be set in prod.
//
// cfw-75m: gate to server-only. Type-only imports of WixProduct from
// "use client" components stay safe (TS erases them), but a future diff
// that drops the `type` keyword — or grabs a runtime helper from this
// module client-side — would re-leak the Wix admin SDK chain via
// getWixClient. The marker turns that into a build-time error naming
// wix/products.ts. Companion to PR #485 (cf-r192) on wix-client.ts.
import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import type { Product as WixProductSDK } from "@wix/auto_sdk_stores_products";
import type { Collection as WixCollectionSDK } from "@wix/auto_sdk_stores_collections";
import { getWixClient } from "@/lib/wix-client";
import { isProductOnSale } from "@/lib/product/on-sale";
import { logWixFailure } from "@/lib/wix/errors";
import {
  FIXTURE_PRODUCTS,
  getFixtureProductBySlug,
} from "@/lib/fixtures/products";
import {
  FIXTURE_COLLECTIONS,
  getFixtureCollectionBySlug,
} from "@/lib/fixtures/collections";

// WixProduct/WixCollection import directly from the Wix SDK package types
// rather than being inferred from the function return types — this avoids a
// circular type reference now that the functions can return fixture data.
export type WixProduct = WixProductSDK;
export type WixCollection = WixCollectionSDK;

const USE_FIXTURES = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";

export async function listProducts(limit = 24): Promise<WixProduct[]> {
  if (USE_FIXTURES) return FIXTURE_PRODUCTS.slice(0, limit) as unknown as WixProduct[];
  try {
    const client = getWixClient();
    const result = await client.products.queryProducts().limit(limit).find();
    return result.items as WixProduct[];
  } catch (err) {
    await logWixFailure("wix", "listProducts", err);
    return [];
  }
}

// cfw-cus: getProduct(_id) returns variants WITHOUT variant.priceData populated
// (the SDK NonNullablePaths confirm: getProduct guarantees variant.weight/sku/
// visible but NOT priceData; queryProductVariants is the API path that does).
// Merge per-variant priceData by _id so the PDP variant picker can swap price
// when a different size/option is selected. Falls through silently on failure
// (network / auth) so a transient Wix outage degrades to the product-level
// fallback price instead of breaking the page.
export function mergeVariantPriceData<T extends WixProduct>(
  product: T,
  variantsWithPriceData: ReadonlyArray<{ _id?: string | null; variant?: { priceData?: unknown } | null }> | null,
): T {
  if (!variantsWithPriceData || variantsWithPriceData.length === 0) return product;
  if (!product.variants || product.variants.length === 0) return product;
  const priceById = new Map<string, unknown>();
  for (const v of variantsWithPriceData) {
    if (v?._id && v.variant?.priceData) priceById.set(v._id, v.variant.priceData);
  }
  if (priceById.size === 0) return product;
  return {
    ...product,
    variants: product.variants.map((v: { _id?: string | null; variant?: object | null }) => {
      const priceData = v?._id ? priceById.get(v._id) : undefined;
      if (!priceData) return v;
      return {
        ...v,
        variant: { ...(v.variant ?? {}), priceData },
      };
    }),
  } as T;
}

// cf-6qqa / cf-rrhj: queryStoreVariants returns per-variant media that
// getProduct and queryProductVariants both omit. Merge it into the product's
// variants so getSelectedImageUrl's back-compat path
// (variant.media.mainMedia.image.url) fires when the admin hasn't attached
// per-choice swatch media.
//
// cf-rrhj: Wix StoreVariant API v1 returns media at
// sv.media.mainMedia.image.url (nested), not sv.media.image.url (flat) as the
// cf-6qqa type assumed. Accept both shapes so the code is resilient to API
// response format changes.
export type StoreVariantInput = {
  choices?: Record<string, string> | null;
  media?: {
    image?: { url?: string | null } | null;
    mainMedia?: { image?: { url?: string | null } | null } | null;
  } | null;
};

export function mergeVariantMedia<T extends WixProduct>(
  product: T,
  storeVariants: ReadonlyArray<StoreVariantInput> | null,
): T {
  if (!storeVariants || storeVariants.length === 0) return product;
  if (!product.variants || product.variants.length === 0) return product;
  // Key: JSON.stringify of sorted entries so {"Color":"Cherry","Size":"Full"}
  // and {"Size":"Full","Color":"Cherry"} map to the same bucket.
  const mediaByChoicesKey = new Map<string, string>();
  for (const sv of storeVariants) {
    // Accept both media shapes: nested mainMedia (actual Wix v1 API) and flat
    // image (original cf-6qqa assumption). Prefer mainMedia when both present.
    const url = sv?.media?.mainMedia?.image?.url ?? sv?.media?.image?.url;
    if (!url || !sv.choices) continue;
    const key = JSON.stringify(Object.entries(sv.choices).sort());
    mediaByChoicesKey.set(key, url);
  }
  if (mediaByChoicesKey.size === 0) return product;
  return {
    ...product,
    variants: product.variants.map((v: { choices?: Record<string, string> | null; media?: unknown }) => {
      if (!v?.choices) return v;
      const key = JSON.stringify(Object.entries(v.choices).sort());
      const url = mediaByChoicesKey.get(key);
      if (!url) return v;
      return {
        ...v,
        media: { mainMedia: { image: { url } } },
      };
    }),
  } as T;
}

// cfw-3l9: pick the longer media.items[] across the two-step Wix fetch.
// queryProducts and getProduct don't return identical shapes — getProduct
// occasionally drops items[] entirely. Merging keeps mainMedia + per-choice
// media intact and only swaps in the alternate items[] when it has more
// entries (the only signal we have that it's the truer list).
export function mergeProductMedia<T extends WixProduct>(full: T, stub: WixProduct): T {
  const fullItems = full.media?.items ?? [];
  const stubItems = stub.media?.items ?? [];
  const fullMain = full.media?.mainMedia;
  const stubMain = stub.media?.mainMedia;
  const needsItems = stubItems.length > fullItems.length;
  const needsMain = !fullMain && Boolean(stubMain);
  // cf-vglx: getProduct omits priceRange (it's only in queryProducts responses).
  // Preserve it from the stub so formatPlpPrice can render "From $X" / "$X – $Y"
  // on featured-row cards instead of silently returning "" for $0-base products.
  const fullRange = full.priceRange;
  const stubRange = stub.priceRange;
  const needsRange =
    (!fullRange || (fullRange.maxValue ?? 0) === 0) &&
    stubRange !== undefined &&
    stubRange !== null &&
    (stubRange.maxValue ?? 0) > 0;
  if (!needsItems && !needsMain && !needsRange) return full;
  return {
    ...full,
    ...(needsRange ? { priceRange: stubRange } : {}),
    media: {
      ...(full.media ?? {}),
      mainMedia: fullMain ?? stubMain,
      items: needsItems ? stubItems : fullItems,
    },
  };
}

// cf-13qz: revalidateTag key for individual product entries. Use alongside
// `wix-product:${slug}` to invalidate a single product or all products at once.
export const PRODUCT_BY_SLUG_CACHE_TAG = "wix-product";

/**
 * Resolve a full Wix Stores product (with `productOptions`/`variants`/merged
 * media) by its URL slug.
 *
 * Two-layer cache:
 *   1. `unstable_cache` (cross-request, revalidate=3600s, tag="wix-product")
 *      — shared across ISR revalidations so concurrent PDP renders share one
 *      Wix API result rather than each firing 3 fresh round trips.
 *   2. React `cache()` (per-request) — deduplicates within a single RSC render
 *      where `generateMetadata`, the JSON-LD layout, and the page all call
 *      `getProductBySlug` for the same slug.
 *
 * cf-13qz: before the `unstable_cache` layer, every ISR revalidation made
 * 3 serial Wix API calls (slug→id, getProduct, queryProductVariants) with no
 * cross-request sharing, driving ~8s PDP TTFB on Vercel.
 *
 * @param slug - The product URL slug (e.g. `solstice-futon-frame`).
 * @returns The merged {@link WixProduct}, or `null` when the slug is unknown
 *   or the Wix fetch fails (failures are logged via `logWixFailure`).
 */
export const getProductBySlug = cache(
  async (slug: string): Promise<WixProduct | null> => {
  if (USE_FIXTURES) return getFixtureProductBySlug(slug) as unknown as WixProduct | null;
  const fetch = unstable_cache(
    async () => {
    try {
    const client = getWixClient();
    // Two-step fetch: slug query resolves the _id, then getProduct(_id) returns
    // the full product including productOptions/variants. queryProducts omits
    // productOptions from its response, leaving the PDP variant picker empty.
    const result = await client.products
      .queryProducts()
      .eq("slug", slug)
      .limit(1)
      .find();
    const stub = result.items[0] ?? null;
    if (!stub) return null;
    if (!stub._id) {
      await logWixFailure(
        "wix",
        `getProductBySlug(${slug})`,
        new Error(`queryProducts returned stub with no _id — malformed catalog entry`),
      );
      return null;
    }
    // cfw-cus: queryProductVariants is the only Wix Stores read API that
    // includes variant.priceData. getProduct returns variants without it, so
    // the PDP picker was stuck on the product fallback price across every
    // size selection (Stilgar repro: Kingston Twin/Full/Queen/King all $619).
    // Fire both calls in parallel; queryProductVariants is wrapped so a
    // missing method (older mock clients) or a transient Wix outage degrades
    // to the fallback price instead of taking the PDP down.
    // Capture _id into a const so the inner closure keeps the type narrowing
    // from the `!stub._id` guard above (TS2345 otherwise — closures lose it).
    const productId: string = stub._id;
    const queryVariantPriceData = async () => {
      try {
        const queryFn = (
          client.products as { queryProductVariants?: (id: string, opts: object) => Promise<unknown> }
        ).queryProductVariants;
        if (typeof queryFn !== "function") return null;
        return (await queryFn(productId, {})) as { variants?: ReadonlyArray<{ _id?: string | null; variant?: { priceData?: unknown } | null }> } | null;
      } catch (err) {
        await logWixFailure("wix", `queryProductVariants(${productId})`, err);
        return null;
      }
    };
    // cf-6qqa / cf-rrhj: queryStoreVariants returns per-variant media that
    // getProduct omits. Falls through to null on failure — missing media
    // degrades gracefully to the per-choice media path (if configured) or
    // gallery alt-text matching, not a broken PDP.
    //
    // cf-rrhj root cause: cf-6qqa called client.products.queryStoreVariants
    // which doesn't exist on @wix/auto_sdk_stores_products — the Store Variants
    // endpoint lives in the catalog/store-variants module. The client now also
    // probes client.catalog.queryStoreVariants as a fallback once we add the
    // catalog module. Until then the products probe always returns null (the
    // typeof guard catches it) and we fall through to choice-media / alt-text.
    type StoreVariantQueryFn = (query: object) => Promise<{ variants?: ReadonlyArray<StoreVariantInput> }>;
    const queryStoreVariantMedia = async () => {
      try {
        const queryFn: StoreVariantQueryFn | undefined =
          // Try catalog module first (correct Wix SDK path for Store Variants)
          (client as { catalog?: { queryStoreVariants?: StoreVariantQueryFn } }).catalog?.queryStoreVariants
          // Fall back to products module in case a future SDK version moves it
          ?? (client.products as { queryStoreVariants?: StoreVariantQueryFn }).queryStoreVariants;
        if (typeof queryFn !== "function") return null;
        return await queryFn({
          filter: { productId: { $eq: productId } },
          paging: { limit: 100 },
        });
      } catch (err) {
        await logWixFailure("wix", `queryStoreVariants(${productId})`, err);
        return null;
      }
    };
    const [full, variantPriceResp, storeVariantResp] = await Promise.all([
      client.products.getProduct(productId),
      queryVariantPriceData(),
      queryStoreVariantMedia(),
    ]);
    if (!full.product) {
      await logWixFailure(
        "wix",
        `getProductBySlug(${slug})`,
        new Error(`getProduct(${stub._id}) returned empty envelope`),
      );
      return null;
    }
    // cfw-3l9: getProduct(_id) returns the full product including
    // productOptions/variants — but in practice it returns an empty
    // media.items[], while the queryProducts stub carries the populated
    // items[] (Stilgar repro: PDP gallery renders only mainMedia, no thumbs).
    // Prefer whichever response has more image items so the gallery surfaces
    // every Wix-uploaded photo. Use queryProducts' mainMedia too when the
    // full response is missing it.
    const merged = mergeProductMedia(full.product, stub);
    const withPrices = mergeVariantPriceData(
      merged,
      variantPriceResp?.variants ?? null,
    );
    return mergeVariantMedia(withPrices, storeVariantResp?.variants ?? null);
    } catch (err) {
      await logWixFailure("wix", `getProductBySlug(${slug})`, err);
      return null;
    }
    },
    [`wix-product:${slug}`],
    { revalidate: 3600, tags: [PRODUCT_BY_SLUG_CACHE_TAG, `wix-product:${slug}`] },
  );
  return fetch();
  },
);

export async function listProductsByCollectionId(
  collectionId: string,
  limit = 48,
): Promise<WixProduct[]> {
  if (USE_FIXTURES) {
    return FIXTURE_PRODUCTS.filter((p) =>
      (p.collectionIds as string[] | undefined)?.includes(collectionId),
    ).slice(0, limit) as unknown as WixProduct[];
  }
  try {
    const client = getWixClient();
    const result = await client.products
      .queryProducts()
      .hasSome("collectionIds", [collectionId])
      .limit(limit)
      .find();
    return result.items as WixProduct[];
  } catch (err) {
    await logWixFailure("wix", `listProductsByCollectionId(${collectionId})`, err);
    return [];
  }
}

// Scan up to this many products total when building the sale page. Mattresses
// catalog is small (~30 SKUs), so this ceiling only fires if the collection
// grows unexpectedly large — raising a Sentry warning for ops review.
const SALE_SCAN_LIMIT = 500;
const SALE_PAGE_SIZE = 100;

export async function listProductsOnSale(collectionId: string): Promise<WixProduct[]> {
  if (USE_FIXTURES) {
    return FIXTURE_PRODUCTS.filter((p) =>
      (p.collectionIds as string[] | undefined)?.includes(collectionId),
    ).filter(isProductOnSale as (p: unknown) => boolean) as unknown as WixProduct[];
  }
  try {
    const client = getWixClient();
    const all: WixProduct[] = [];
    let page = await client.products
      .queryProducts()
      .hasSome("collectionIds", [collectionId])
      .limit(SALE_PAGE_SIZE)
      .find();
    all.push(...page.items);
    while (page.hasNext() && all.length < SALE_SCAN_LIMIT) {
      try {
        page = await page.next();
      } catch (midErr) {
        await logWixFailure("wix", `listProductsOnSale(mid-loop, after ${all.length} items)`, midErr);
        return all.filter(isProductOnSale);
      }
      all.push(...page.items);
    }
    const overshot = all.length > SALE_SCAN_LIMIT;
    const ceilingHit = all.length >= SALE_SCAN_LIMIT && page.hasNext();
    if (overshot) all.splice(SALE_SCAN_LIMIT);
    if (overshot || ceilingHit) {
      Sentry.captureMessage(
        `[listProductsOnSale] scan ceiling (${SALE_SCAN_LIMIT}) hit for collection ${collectionId} — some sale products may be missing from PLP`,
        { level: "warning" },
      );
      await Sentry.flush(2000);
    }
    return all.filter(isProductOnSale);
  } catch (err) {
    await logWixFailure("wix", "listProductsOnSale", err);
    return [];
  }
}

// cf-gsca (cf-g640.fu1): request-scoped memoization via React.cache. The
// mattresses collection (cf-g640 fail-closed gate) is looked up on every
// PDP render; without this wrap the same slug fires a fresh Wix SDK
// roundtrip per server-component subtree that consults it. cache() keys
// by argument identity within one RSC render, so distinct slugs stay
// independent and the cache is cleared between requests automatically.
export const getCollectionBySlug = cache(
  async (slug: string): Promise<WixCollection | null> => {
    if (USE_FIXTURES) return getFixtureCollectionBySlug(slug) as unknown as WixCollection | null;
    try {
      const client = getWixClient();
      const result = await client.collections.getCollectionBySlug(slug);
      return (result.collection ?? null) as WixCollection | null;
    } catch (err) {
      await logWixFailure("wix", `getCollectionBySlug(${slug})`, err);
      return null;
    }
  },
);

export async function listCollections(limit = 25): Promise<WixCollection[]> {
  if (USE_FIXTURES) return FIXTURE_COLLECTIONS.slice(0, limit) as unknown as WixCollection[];
  try {
    const client = getWixClient();
    const result = await client.collections
      .queryCollections()
      .limit(limit)
      .find();
    return result.items as WixCollection[];
  } catch (err) {
    await logWixFailure("wix", "listCollections", err);
    return [];
  }
}

// Wix queryProducts() SDK caps .limit() at 100. Anything that needs the
// full catalog (search index, sitemap) must paginate explicitly — a single
// call with limit=1000 fails SDK validation and the catch returns [].
const PRODUCT_PAGE_SIZE = 100;
const SEARCH_CATALOG_CAP = 500;
// Sitemap default — covers ~10x the current 88 SKU catalog. Cap exists so
// a runaway iteration can't infinite-loop in a Vercel build.
const SITEMAP_CATALOG_CAP = 1000;

// cfw-upa: paginate-to-completion helper. Replaces the previous
// `listProducts(1000)` call site (Wix rejected the 1000-limit and the
// sitemap silently dropped every product URL).
export async function listAllProducts(
  cap: number = SITEMAP_CATALOG_CAP,
): Promise<WixProduct[]> {
  if (USE_FIXTURES) {
    return FIXTURE_PRODUCTS.slice(0, cap) as unknown as WixProduct[];
  }
  try {
    const client = getWixClient();
    const all: WixProduct[] = [];
    let page = await client.products
      .queryProducts()
      .limit(PRODUCT_PAGE_SIZE)
      .find();
    all.push(...page.items);
    while (page.hasNext() && all.length < cap) {
      page = await page.next();
      all.push(...page.items);
    }
    return all.slice(0, cap);
  } catch (err) {
    await logWixFailure("wix", "listAllProducts", err);
    return [];
  }
}

// cf-346v / cf-ni0z: fetch full catalog and filter in-memory so substring
// queries like "futon" or "monterey" match anywhere in the product name.
// Now delegates to listAllProducts so pagination logic lives in one place.
async function getAllProductsForSearch(): Promise<WixProduct[]> {
  return listAllProducts(SEARCH_CATALOG_CAP);
}

/**
 * Paginated catalog substring search by product name.
 *
 * @param q - User-typed query.
 * @param opts - Pagination + cap options.
 * @param opts.page - 1-indexed page number (default 1). Over-pagination
 *   (page > last) returns empty `items` but the real `total`.
 * @param opts.pageSize - Items per page (default 12).
 * @returns `{ items, total }`. `total` is the full match count (used
 *   by /search's "Showing 1–12 of 41" header + pagination footer);
 *   `items` is the slice for the requested page.
 *
 * WHY paginated: cf-94l (cf-ruhm.2) — Wix Studio prod surfaces "41
 * results found" for "futon" and paginates; cfw previously hard-capped
 * at 12 silently. Total must reflect the full match set so callers can
 * tell when they've hit the cap. See cf-ruhm audit §P1.2.
 */
export type SearchProductsResult = {
  items: WixProduct[];
  total: number;
};

export async function searchProducts(
  q: string,
  opts: { page?: number; pageSize?: number } = {},
): Promise<SearchProductsResult> {
  const trimmed = q.trim();
  if (!trimmed) return { items: [], total: 0 };
  const lower = trimmed.toLowerCase();
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.max(1, opts.pageSize ?? 12);
  const source = USE_FIXTURES
    ? (FIXTURE_PRODUCTS as unknown as WixProduct[])
    : await getAllProductsForSearch();
  const matched = source.filter((p) =>
    (p.name ?? "").toLowerCase().includes(lower),
  );
  const start = (page - 1) * pageSize;
  return {
    items: matched.slice(start, start + pageSize),
    total: matched.length,
  };
}

export async function listGiftCards(): Promise<WixProduct[]> {
  if (USE_FIXTURES) return [];
  try {
    const client = getWixClient();
    const result = await client.products
      .queryProducts()
      .eq("productType", "gift_card")
      .limit(20)
      .find();
    return result.items as WixProduct[];
  } catch (err) {
    await logWixFailure("wix", "listGiftCards", err);
    return [];
  }
}
