# `provision-catalog-variants`

Sets per-variant `priceData` on Wix Stores V1 products whose variants were
auto-created by Wix with null price data (cfw-259).

**When to run:** once, after this script is deployed — variants are already
structurally present but have no prices, so PDPs can't swap price on size
selection and cart items lack correct variantId/price.

## Background

Wix V1 auto-creates variant records when `manageVariants=true`, but leaves
their `priceData` as null. The Next.js PDP's `mergeVariantPriceData()` only
swaps prices when `variant.priceData` is non-null. This script patches that
gap by calling `updateProductVariants` with `VariantOverride.choices`-based
matching (no variant IDs needed — Wix matches across all variants sharing
the given choice).

## Products patched

| Group | Products | Action |
|-------|----------|--------|
| C (color-only, 11 products) | clove-6-drawer-dresser, clove-nightstand, hook-on-nightstand, leg-length-options-charleston, leg-length-options-lexington, lingerie-chest, secrets-5-drawer-chest, secrets-7-drawer-dresser, secrets-nightstand, storage-drawers, trundle-bed | Set all Finish variants to base price |
| A/B same-price (12 products) | trelli-futon-frame, winter-futon-frame, murphy-cube-cabinet-bed, daisy-murphy-bed-cabinet, clove-5-drawer-chest, clover-murphy-bed-cabinet, leg-length-options-nomad, poppy-murphy-bed-cabinet, ranchero-murphy-cabinet-bed, sagebrush-murphy-cabinet-bed, center-legs, twin-trundle-bed | All variants same price (priceRange.min === max) |

## Blockers (NOT run by this script)

These products have `$0` price in Wix and are live on the storefront:

- **sedona-futon-frame** — price=$0, Size=[King] only, no Finish option
- **yuma-futon-frame** — price=$0, Size=[Full, Queen], no Finish option

Stilgar needs to provide correct prices and decide whether to add Color/Finish
options to these products. Once prices are set in the Wix dashboard, run the
appropriate verification step (see below).

## Usage

### 1. Set env vars

```bash
export WIX_BACKEND_KEY=...           # Wix admin API key
export WIX_PROVISION_SITE_ID=3af610bf-06fb-410d-a406-c1258fa84372
```

### 2. Dry-run first

```bash
npm run provision:catalog-variants -- --dry-run
```

### 3. Apply

```bash
npm run provision:catalog-variants
```

### 4. Verify

```bash
# Check that a Group C product now shows a variant UUID in the PDP HTML
curl -sL https://carolina-futons-web.vercel.app/products/clove-nightstand \
  | grep -c '"id":"[a-f0-9-]\{36\}"'
# Expected: > 0

# Check price correctness for any product
curl -sL https://carolina-futons-web.vercel.app/products/clove-nightstand \
  | python3 -c "import sys,re; src=sys.stdin.read(); print(sorted(set(re.findall(r'\"price\":(\d+)',src))))"
# Expected: ['343']
```
