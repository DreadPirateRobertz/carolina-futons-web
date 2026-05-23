export type ShippingZone =
  | "nc"
  | "se"
  | "mid"
  | "west"
  | "akhi"
  | "territory"
  | "other";

/**
 * 5-digit US ZIP — strict numeric, no leading/trailing whitespace.
 * Per bead scope: no validation beyond 5-digit format (state/city lookup is
 * out of scope for this slice).
 */
export function isValidZip(zip: string): boolean {
  return /^\d{5}$/.test(zip);
}

/**
 * Map a 5-digit ZIP to a delivery-zone tier.
 *
 * Tiers (keyed off first-3-digit USPS prefix ranges; product-defined, not
 * literal SCF bands):
 * - `nc`        : statewide NC (270-289)                          — 1-2 days
 * - `se`        : SE region ex-NC (300-399)                       — 2-3 days
 * - `mid`       : Mid-Atlantic + Midwest + Northeast              — 3-5 days
 *                 NE leading-zero band: MA/RI/NH/ME/VT/CT/NJ (010-089)
 *                 Mid-Atlantic core:    DC/MD/VA/WV       (200-269)
 *                 Midwest:              KY-MT             (400-599)
 * - `west`      : West/Mountain (800-899, 900-961)                — 5-7 days
 * - `akhi`      : AK (995-999) + HI (967-969)                     — unsupported
 * - `territory` : PR (006-009), USVI (008), APO/FPO (090-098,     — unsupported
 *                 340, 962-966), GU/AS/MP (969 outside HI subset)
 * - `other`     : outside mapped ranges                           — conservative upper bound
 *
 * Invalid ZIPs should be rejected by `isValidZip` before reaching this
 * function. Returns `"other"` as a safe fallback for unmapped CONUS-shaped
 * ZIPs (e.g., 00000 typos) — refusing service silently would dead-end the
 * caller; classifying as `other` keeps the widget responsive and lets
 * downstream branch on the explicit zone string if it grows real fulfillment
 * meaning.
 *
 * godfrey-found bug (P1 / stress-test gate): the pre-fix implementation
 * coerced the zip3 prefix via `Number(zip.slice(0, 3))`, which strips the
 * leading zero ("021" → 21). Every Northeast ZIP fell through the (200-269
 * || 400-599) `mid` range and resolved as `other`. The fix keeps the
 * prefix as a STRING throughout — lexicographic comparison on fixed-width
 * 3-digit zero-padded numeric strings IS numeric comparison, so the range
 * checks read identically to the integer form. The new "010"-"089" band
 * fills the Northeast gap that existed even before the parse-strip bug.
 */
export function getShippingZone(zip: string): ShippingZone {
  // Keep the prefix as a 3-char string. JavaScript string compare on
  // fixed-width zero-padded numerics matches numeric ordering, so "021"
  // < "200" < "270" works the same way the prior `Number()` form did —
  // EXCEPT that "021" no longer collapses to 21 and falls out of every
  // CONUS band into "other". See the docblock above for the godfrey bug
  // history.
  const prefix = zip.slice(0, 3);
  // US territories + APO/FPO/DPO must be checked BEFORE the generic
  // CONUS bands — these prefixes overlap our `mid`/`west`/`other` ranges
  // (e.g. 340 sits inside the 300-399 SE band) but freight cannot reach
  // them. Misclassifying as eligible:true would ship a delivery promise
  // we can't keep.
  if (prefix >= "006" && prefix <= "009") return "territory";       // PR / USVI
  if (prefix >= "090" && prefix <= "098") return "territory";       // APO/FPO Europe + Pacific
  if (prefix === "340") return "territory";                         // APO Americas + USVI subset
  if (prefix >= "962" && prefix <= "966") return "territory";       // APO/FPO Pacific (excl. HI 967-969)
  if (prefix >= "270" && prefix <= "289") return "nc";
  if (prefix >= "300" && prefix <= "399") return "se";
  // mid: Northeast (010-089) + Mid-Atlantic (200-269) + Midwest (400-599).
  // The 010-089 band is the godfrey fix — see docblock. It sits between
  // the 006-009 territory band (handled above, so the range guard here
  // is safe) and the 090-098 territory band (also above).
  if (
    (prefix >= "010" && prefix <= "089") ||
    (prefix >= "200" && prefix <= "269") ||
    (prefix >= "400" && prefix <= "599")
  ) {
    return "mid";
  }
  if ((prefix >= "800" && prefix <= "899") || (prefix >= "900" && prefix <= "961")) {
    return "west";
  }
  if ((prefix >= "995" && prefix <= "999") || (prefix >= "967" && prefix <= "969")) {
    return "akhi";
  }
  return "other";
}

// Service tier mapping. `white-glove` is in-house statewide-NC delivery;
// CONUS outside NC goes via LTL freight; AK/HI/territories are unsupported
// for large freight items.
export type ShippingService = "white-glove" | "ltl" | "unsupported";

const ZONE_TO_SERVICE: Record<ShippingZone, ShippingService> = {
  nc: "white-glove",
  se: "ltl",
  mid: "ltl",
  west: "ltl",
  akhi: "unsupported",
  territory: "unsupported",
  // Unmapped-but-valid ZIPs default to LTL — overestimate the upper bound
  // window rather than refuse service.
  other: "ltl",
};

// Weight-based shipping tiers for CONUS (non-NC) orders.
// NC always resolves to white-glove regardless of weight.
// Thresholds are in pounds (Wix stores weight in store-configured units;
// carolina-futons-web is a US store, so the unit is always lb).
export type ShippingTier = "parcel" | "ltl" | "freight" | "white-glove" | "unsupported";

// Boundary values:
//   < PARCEL_MAX_LBS  → parcel (UPS Ground)
//   < FREIGHT_MIN_LBS → ltl
//   >= FREIGHT_MIN_LBS or palletized → freight
export const PARCEL_MAX_LBS = 70;
export const FREIGHT_MIN_LBS = 500;

// Returns the weight-based shipping tier for a CONUS order.
// `weightLbs` should be the product's shipping weight; pass 0 or omit to
// fall back to ltl (safe default — LTL is more expensive than parcel so
// we never under-charge, but never over-promise faster parcel service).
export function getShippingTier(
  weightLbs: number,
  zone: ShippingZone,
  palletized = false,
): ShippingTier {
  if (zone === "nc") return "white-glove";
  if (zone === "akhi" || zone === "territory") return "unsupported";
  if (palletized || weightLbs >= FREIGHT_MIN_LBS) return "freight";
  if (weightLbs > 0 && weightLbs < PARCEL_MAX_LBS) return "parcel";
  return "ltl";
}

export type EstDays = { min: number; max: number };

const ZONE_EST_DAYS: Record<ShippingZone, EstDays> = {
  nc: { min: 1, max: 2 },
  se: { min: 2, max: 3 },
  mid: { min: 3, max: 5 },
  west: { min: 5, max: 7 },
  // Unsupported zones still expose a window to keep the response shape
  // uniform across consumers; callers should branch on `eligible` /
  // `service === 'unsupported'` rather than displaying these as a promise.
  akhi: { min: 7, max: 10 },
  territory: { min: 7, max: 10 },
  // Conservative upper bound — better to overestimate than stand a customer
  // up on Friday. 'other' includes unmapped-but-valid ZIPs (e.g., 00000).
  other: { min: 7, max: 10 },
};

export function getServiceTier(zone: ShippingZone): ShippingService {
  return ZONE_TO_SERVICE[zone];
}

// Returned object is a fresh shallow copy so callers can't mutate the
// module-level table. Cheap — two-key object — and avoids a class of
// hard-to-trace bugs if a UI consumer ever does `est.max += 1` for padding.
export function getEstDays(zone: ShippingZone): EstDays {
  return { ...ZONE_EST_DAYS[zone] };
}

// Convenience derivation kept on the wire payload alongside `service`:
// cart + banner + PDP all gate display copy on "can we ship at all", and
// `eligible` is fewer characters and more obvious than `service !==
// 'unsupported'` at every consumer.
export function isEligible(zone: ShippingZone): boolean {
  return ZONE_TO_SERVICE[zone] !== "unsupported";
}

export function getDeliveryWindow(zone: ShippingZone): string {
  const { min, max } = ZONE_EST_DAYS[zone];
  return `${min}-${max} business days`;
}
