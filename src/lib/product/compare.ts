// cf-o6r5: ported from src/public/comparePageHelpers.js (Wix Studio).
// Pure functions only — the route renders the result.
//
// Wix Studio compare keys URLs by product _id (?ids=a,b,c). cfw is
// slug-first throughout (PDPs at /products/[slug], shop links carry
// slugs), so this port keys on slugs and resolves them via
// getProductBySlug. The attribute set is unchanged so the side-by-side
// table reads the same fields whether shoppers come from the Wix Studio
// site or the cfw equivalent.
//
// cf-th74: getCompareAttribute now resolves picker attributes (Frame
// Material, Mattress Size, …) from productOptions[*].choices BEFORE the
// additionalInfoSections fallback — Stilgar repro showed every such cell
// rendering "—" because real Wix products carry those as picker options,
// not as static spec rows. Price routes through the canonical
// formatPlpPrice helper so variant-priced (manageVariants) products
// surface the priceRange spread instead of the "$0.00" placeholder.

import { formatPlpPrice } from "./plp-price";

export const COMPARE_MIN = 2;
export const COMPARE_MAX = 4;

export type CompareAttribute = { key: string; label: string };

export const COMPARE_ATTRIBUTES: ReadonlyArray<CompareAttribute> = [
  { key: "frameMaterial", label: "Frame Material" },
  { key: "closedDimensions", label: "Closed Dimensions" },
  { key: "openDimensions", label: "Open Dimensions" },
  { key: "weightCapacity", label: "Weight Capacity" },
  { key: "mattressSize", label: "Mattress Size" },
  { key: "seatHeight", label: "Seat Height" },
  { key: "price", label: "Price" },
  { key: "rating", label: "Rating" },
  { key: "inStock", label: "In Stock" },
  { key: "availableFabrics", label: "Available Fabrics" },
];

export function parseCompareSlugs(raw: string | string[] | undefined): string[] {
  if (!raw) return [];
  const value = Array.isArray(raw) ? raw.join(",") : raw;
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, COMPARE_MAX);
}

export function shouldShowEmpty(slugsOrProducts: { length: number }): boolean {
  return slugsOrProducts.length < COMPARE_MIN;
}

// Wix product shape — narrow inline to avoid coupling to the full @wix/sdk
// type tree. Each field is optional because Wix returns sparse objects for
// products that don't fill every attribute.
//
// cf-th74: productOptions + priceRange added. productOptions[*].name/choices
// is where picker attributes (Frame Material, Mattress Size) actually live
// for cfw products; priceRange is the only correct price source for
// manageVariants products (priceData is the $0 placeholder).
export type CompareProduct = {
  _id?: string | null;
  slug?: string | null;
  name?: string | null;
  inStock?: boolean | null;
  numericRating?: number | null;
  priceData?: {
    formatted?: { price?: string | null } | null;
    price?: number | null;
    currency?: string | null;
  } | null;
  priceRange?: {
    minValue?: number | null;
    maxValue?: number | null;
  } | null;
  media?: {
    mainMedia?: { image?: { url?: string | null } | null } | null;
  } | null;
  productOptions?: ReadonlyArray<{
    name?: string | null;
    choices?: ReadonlyArray<{
      value?: string | null;
    }> | null;
  }> | null;
  additionalInfoSections?: ReadonlyArray<{
    title?: string | null;
    description?: string | null;
  }> | null;
};

// cf-qheq: compare attribute labels don't match Wix catalog option names —
// "Mattress Size" label → Wix option "Size", "Available Fabrics" label →
// Wix option "Color". Map is keyed by lowercase compare label, valued by
// lowercase Wix option name. Renaming the Wix options would break the PDP
// variant picker, so we bridge the gap here instead.
const OPTION_ALIASES: Readonly<Record<string, string>> = {
  "mattress size": "size",
  "available fabrics": "color",
};

/**
 * cf-th74: read a picker attribute from productOptions.
 *
 * Returns the choice values joined as `"Oak, Maple, Cherry"`, or null when
 * no matching option exists / its choices list is empty. Match is
 * case-insensitive so a catalog typo on the option name doesn't surface as
 * "—" in the table. cf-qheq adds OPTION_ALIASES to handle Wix catalog
 * names that differ from the compare attribute labels.
 */
function readProductOption(
  product: CompareProduct,
  label: string,
): string | null {
  const options = product.productOptions;
  if (!options || options.length === 0) return null;
  const target = label.toLowerCase();
  const aliased = OPTION_ALIASES[target];
  const option =
    options.find((o) => o.name?.toLowerCase() === target) ??
    (aliased ? options.find((o) => o.name?.toLowerCase() === aliased) : undefined);
  if (!option) return null;
  const choices = option.choices ?? [];
  const values = choices
    .map((c) => c.value)
    .filter((v): v is string => typeof v === "string" && v.length > 0);
  if (values.length === 0) return null;
  return values.join(", ");
}

/**
 * Read a spec row from additionalInfoSections.
 *
 * Returns the section description with simple HTML tags stripped, or null
 * when no matching section exists or the description is blank.
 */
function readInfoSection(
  product: CompareProduct,
  label: string,
): string | null {
  const sections = product.additionalInfoSections ?? [];
  const target = label.toLowerCase();
  const section = sections.find((s) => s.title?.toLowerCase() === target);
  const description = section?.description ?? "";
  // Strip simple HTML tags from CMS-authored description blobs so the
  // table cell stays a single line. React handles HTML escaping for the
  // returned text, so no manual entity encoding needed.
  const stripped = description.replace(/<[^>]*>/g, "").trim();
  return stripped.length > 0 ? stripped : null;
}

export function getCompareAttribute(
  product: CompareProduct,
  label: string,
): string {
  if (label === "Price") {
    // cf-th74: route through the canonical PLP price formatter so
    // manageVariants products surface "$619 – $899" (priceRange) instead
    // of the "$0.00" placeholder priceData.formatted.price emits. Empty
    // string from formatPlpPrice (no usable data anywhere) shows as "—"
    // to keep the table cell visually consistent with the other unknowns.
    const formatted = formatPlpPrice(product);
    return formatted.length > 0 ? formatted : "—";
  }
  if (label === "Rating") {
    return typeof product.numericRating === "number"
      ? `${product.numericRating} / 5`
      : "—";
  }
  if (label === "In Stock") {
    return product.inStock === false ? "Out of Stock" : "In Stock";
  }
  // cf-th74: productOptions is the source of truth for picker attributes
  // (Frame Material, Mattress Size, Available Fabrics). additionalInfoSections is the
  // catalog-curated spec sheet for static attributes (Closed Dimensions,
  // Weight Capacity). Check picker first — if a catalog editor shadows a
  // picker option with a spec row, the picker option is what the shopper
  // actually chooses at PDP and should win.
  return (
    readProductOption(product, label) ??
    readInfoSection(product, label) ??
    "—"
  );
}

export function isDiff(values: ReadonlyArray<string>): boolean {
  if (values.length <= 1) return false;
  return values.some((v) => v !== values[0]);
}

export type CompareRow = {
  key: string;
  label: string;
  values: string[];
  hasDiff: boolean;
};

export function buildCompareRows(
  products: ReadonlyArray<CompareProduct>,
): CompareRow[] {
  return COMPARE_ATTRIBUTES.map((attr) => {
    const values = products.map((p) => getCompareAttribute(p, attr.label));
    return {
      key: attr.key,
      label: attr.label,
      values,
      hasDiff: isDiff(values),
    };
  });
}

export function buildCompareTitle(
  products: ReadonlyArray<CompareProduct>,
): string {
  const names = products.map((p) => p.name ?? "Product");
  if (names.length === 0) return "Compare — Carolina Futons";
  return `Compare ${names.join(" vs ")} — Carolina Futons`;
}

export function buildRemoveSlugUrl(
  slugs: ReadonlyArray<string>,
  remove: string,
): string {
  const remaining = slugs.filter((s) => s !== remove);
  if (remaining.length < COMPARE_MIN) return "/compare";
  return `/compare?slugs=${remaining.join(",")}`;
}
