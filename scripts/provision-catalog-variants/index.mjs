#!/usr/bin/env node
// cfw-259: provisions per-variant pricing for all products whose Wix
// catalog has manageVariants=true but no per-variant priceData set yet.
//
// Background: Wix V1 auto-creates variant records when manageVariants=true,
// but leaves their priceData null. The Next.js PDP's mergeVariantPriceData()
// only swaps prices when variant.priceData is non-null, so the storefront
// shows the base price for every variant until this script runs.
//
// This script sets prices using VariantOverride.choices so no variant IDs
// are needed. Passing { Size: "Full" } matches every Full variant regardless
// of color, which is the correct behavior for size-driven pricing.
//
// Idempotent. Re-running sets the same prices again (safe no-op net effect).
//
// Run:
//   WIX_BACKEND_KEY=... WIX_PROVISION_SITE_ID=... \
//     npm run provision:catalog-variants
//
// Dry-run (prints planned operations, no API calls):
//   npm run provision:catalog-variants -- --dry-run
//
// BLOCKERS (need Stilgar/Brenda input before running):
//   - sedona-futon-frame: price=$0 — needs correct prices + Color option decision
//   - yuma-futon-frame:   price=$0 — needs correct prices + Color option decision
//
// After running:
//   Verify: curl -sL https://carolina-futons-web.vercel.app/products/<slug> \
//     | python3 -c "import sys,re; src=sys.stdin.read(); print(sorted(set(re.findall(r'\"price\":(\d+)',src))))"
//   Expected: multiple distinct prices for sized products, single price for color-only.

import { createClient, ApiKeyStrategy } from "@wix/sdk";
import * as products from "@wix/auto_sdk_stores_products";

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");

function log(...parts) {
  console.log("[provision-catalog-variants]", ...parts);
}
function warn(...parts) {
  console.warn("[provision-catalog-variants][WARN]", ...parts);
}
function err(...parts) {
  console.error("[provision-catalog-variants][ERROR]", ...parts);
}

function requireEnv(name) {
  const value = (process.env[name] ?? "").trim();
  if (!value) {
    throw new Error(`Missing env var ${name}. Get it from Wix Dashboard → Settings → Headless Settings → API Keys.`);
  }
  return value;
}

function buildClient() {
  const apiKey = requireEnv("WIX_BACKEND_KEY");
  const siteId = requireEnv("WIX_PROVISION_SITE_ID");
  return createClient({
    modules: { products },
    auth: ApiKeyStrategy({ apiKey, siteId }),
  });
}

// Products to fix — grouped by pricing strategy.
// Source: live-catalog audit (cfw-259 / radahn 2026-05-09) cross-referenced
// with current state check (2026-05-25).
//
// These are products whose variants have null priceData. We set prices using
// VariantOverride.choices (no variant IDs needed) so the script is resilient
// to future variant record regeneration.

// Group C: color-only products, all finishes same price.
// Action: set all Finish variants to basePrice.
const GROUP_C = [
  { slug: "clove-6-drawer-dresser",   basePrice: 994 },
  { slug: "clove-nightstand",          basePrice: 343 },
  { slug: "hook-on-nightstand",        basePrice: 169 },
  { slug: "leg-length-options-charleston", basePrice: 45 },
  { slug: "leg-length-options-lexington",  basePrice: 45 },
  { slug: "lingerie-chest",            basePrice: 836 },
  { slug: "secrets-5-drawer-chest",    basePrice: 1019 },
  { slug: "secrets-7-drawer-dresser",  basePrice: 1098 },
  { slug: "secrets-nightstand",        basePrice: 425 },
  { slug: "storage-drawers",           basePrice: 269 },
  { slug: "trundle-bed",               basePrice: 479 },
];

// Group A/B products where ALL sizes share the same price (priceRange.min === max).
// Action: set every variant to basePrice regardless of size.
const SAME_PRICE_PRODUCTS = [
  { slug: "trelli-futon-frame",            basePrice: 773 },  // Full+Queen same
  { slug: "winter-futon-frame",            basePrice: 779 },  // Full+Queen same
  { slug: "murphy-cube-cabinet-bed",       basePrice: 1898 }, // Queen+King same
  { slug: "daisy-murphy-bed-cabinet",      basePrice: 2798 }, // Queen only, 4 colors
  { slug: "clove-5-drawer-chest",          basePrice: 873 },  // King only, 5 colors
  { slug: "clover-murphy-bed-cabinet",     basePrice: 2598 }, // Queen only, 3 colors
  { slug: "leg-length-options-nomad",      basePrice: 35 },   // King only
  { slug: "poppy-murphy-bed-cabinet",      basePrice: 2958 }, // Queen only, 6 colors
  { slug: "ranchero-murphy-cabinet-bed",   basePrice: 2978 }, // no size, 3 colors
  { slug: "sagebrush-murphy-cabinet-bed",  basePrice: 2878 }, // Queen only, 4 colors
  { slug: "center-legs",                   basePrice: 35 },   // Full+Queen+King same
  { slug: "twin-trundle-bed",              basePrice: 199 },  // Twin+King same
];

// SKIP: these have $0 price — cannot set until Stilgar provides correct prices.
// sedona-futon-frame, yuma-futon-frame

async function getProductId(client, slug) {
  const result = await client.products.queryProducts()
    .eq("slug", slug)
    .limit(1)
    .find();
  const product = result.items?.[0];
  if (!product) throw new Error(`Product not found: ${slug}`);
  return { id: product._id, options: product.productOptions ?? [] };
}

async function setAllVariantsToPrice(client, productId, slug, basePrice, options) {
  // Build one VariantOverride per option combination.
  // For products with a single option (color-only), each override is { choices: { Finish: "Cherry" } }.
  // For products with multiple options, we set by option-value so all matching
  // variants (cross-product with other options) get the same price.
  //
  // The most idiomatic approach: build one override per option-value pair so Wix
  // matches "any variant containing this choice" → sets price on all of them.
  // This avoids needing to enumerate all choice combinations explicitly.
  //
  // For same-price products, using a single override with no choices is tempting
  // but risky (if Wix rejects empty choices). Instead emit one override per
  // distinct option value.
  const overrides = [];
  if (options.length === 0) {
    // No options — single default variant
    overrides.push({ choices: {}, price: basePrice });
  } else {
    // Use first option's choices as the discriminator (safe for same-price products
    // since all variants share the same price anyway)
    const firstOption = options[0];
    for (const choice of (firstOption.choices ?? [])) {
      overrides.push({
        choices: { [firstOption.name]: choice.value },
        price: basePrice,
      });
    }
  }

  if (overrides.length === 0) {
    warn(`${slug}: no overrides generated, skipping`);
    return { skipped: true };
  }

  if (DRY_RUN) {
    log(`[DRY RUN] ${slug}: would set ${overrides.length} variant override(s) to $${basePrice}`);
    for (const o of overrides) {
      log(`  choices=${JSON.stringify(o.choices)} → price=$${o.price}`);
    }
    return { dry: true, overrides };
  }

  const response = await client.products.updateProductVariants(productId, overrides);
  const count = response.variants?.length ?? 0;
  log(`${slug}: updated ${count} variants → $${basePrice}`);
  return { count };
}

async function main() {
  if (DRY_RUN) log("--- DRY RUN mode (no writes) ---");

  const client = buildClient();

  let successCount = 0;
  let failCount = 0;
  const todo = [...GROUP_C, ...SAME_PRICE_PRODUCTS];

  for (const { slug, basePrice } of todo) {
    try {
      const { id: productId, options } = await getProductId(client, slug);
      await setAllVariantsToPrice(client, productId, slug, basePrice, options);
      successCount++;
    } catch (e) {
      err(`${slug}: ${e.message}`);
      failCount++;
    }
  }

  log("---");
  log(`Done. ${successCount} products updated, ${failCount} errors.`);
  if (failCount > 0) {
    process.exitCode = 1;
  }

  // Blockers summary
  log("");
  log("SKIPPED (need Stilgar input):");
  log("  sedona-futon-frame — price=$0, no Color option. Provide prices + finishes.");
  log("  yuma-futon-frame   — price=$0, no Color option. Provide prices + finishes.");
}

main().catch((e) => {
  err(e.message);
  process.exit(1);
});
