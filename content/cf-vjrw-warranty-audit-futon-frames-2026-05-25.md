# cf-vjrw: Warranty Audit — Futon Frames
**Date:** 2026-05-25  
**Bead:** cf-vjrw (split from cf-296m)  
**Scope:** Futon frames only. Sibling cf-j4ue covers murphy beds, platform beds, mattresses.

---

## 1. Manufacturer Identification

**Primary source:** carolinafutons.com FAQ → manufacturer links

The FAQ lists three manufacturers for assembly instructions and warranty:
- **Strata Furniture** — stratafurniture.com — primary futon frame maker
- **KD Frames** — kdframes.com — unfinished wood frames
- **Night & Day Furniture** — nightanddayfurniture.com — murphy cabinet beds (daybeds/frames secondary)

Strata identity confirmed via product name matching: carolinafutons.com carries frames named Canby, Denali, Tozi; all three appear verbatim in Strata's futon-frames product catalog (stratafurniture.com/futon-frames). Strata's Wall Hugger™ trademark matches the `wall-huggers` subcategory in `src/lib/shop/categories.ts`.

**Conclusion: Strata Furniture is the primary futon frame manufacturer.** KD Frames supplies the unfinished-wood subcategory. Night & Day supplies murphy cabinet beds and possibly some rustic-log style frames (unconfirmed).

---

## 2. Manufacturer Warranty Terms

### Strata Furniture
- **URL:** stratafurniture.com/Warranty2013.pdf
- **Duration:** Unknown — terms are in a 2013 binary PDF only. Text is not extractable without OCR tools. No warranty page on stratafurniture.com as of 2026-05-25.
- **Contact for current terms:** info@stratafurniture.com, 763-786-3784
- **Claim form:** WarrantyClaimForm.doc.zip (linked from 2013 PDF)
- **Status: VERIFY REQUIRED** — cannot publish Strata warranty duration without direct confirmation.

### KD Frames
- **URL:** kdframes.com/pages/about-us
- **Duration:** 5 years, all products
- **Exact language:** "KD Frames warrants all of its products for five years against any defects that are due to faulty materials or workmanship or shipping damage."
- **Coverage:** Defects in materials/workmanship, shipping damage. Remedy: free replacement.
- **Exclusions:** Assembled items not eligible for return. No other exclusions published.
- **Transferable:** Not stated.
- **Registration:** Not required (no registration process mentioned).

### Night & Day Furniture (for any futon frames they supply)
- **URL:** nightanddayfurniture.com/warranty-policy/
- **Duration:** "As long as the product continues to be held for use by the original purchaser" (no year count)
- **Coverage:** Defects in material or workmanship that substantially impair usability.
- **Key exclusion:** Users over 250 lbs weight limit.
- **Registration:** Required within 30 days of purchase. Sales receipt accepted if not registered.
- **Transferable:** No — explicitly non-transferable.

---

## 3. CF Claimed Warranty vs. Manufacturer Warranty

CF claims a **15-year warranty** on all futon frames (`warrantyYears: 15` in `src/lib/business/contact-info.ts`).

| Manufacturer | Manufacturer Warranty | CF Claim | Discrepancy |
|---|---|---|---|
| Strata Furniture | Unknown (2013 PDF blocked) | 15 years | Cannot confirm alignment |
| KD Frames | **5 years** | 15 years | **CF exceeds manufacturer by 10 years** |
| Night & Day | Lifetime (original owner) | 15 years | N&D lifetime > CF 15-year |

**Key risk:** CF's 15-year claim on KD frames extends far beyond KD's own 5-year policy. CF is effectively self-warranting the frame for years 6–15. This should be reviewed with Stilgar/Brenda to confirm CF intends to stand behind this gap.

The 15-year warranty is CF's OWN guarantee, not a pass-through of the manufacturer warranty. CF's warranty page correctly says "The 15-year warranty covers all futon frames we sell" — this is CF's retailer promise, independent of manufacturer terms. No change required to CF copy; flagging the gap for business awareness only.

---

## 4. Futon Frame Product Catalog — Manufacturer Mapping

### Confirmed Strata Furniture frames (from stratafurniture.com catalog, 2026-05-25)
| Product | Manufacturer | Warranty Duration |
|---|---|---|
| Canby | Strata Furniture | Unconfirmed (verify) |
| Denali | Strata Furniture | Unconfirmed (verify) |
| Dillon | Strata Furniture | Unconfirmed (verify) |
| Durango | Strata Furniture | Unconfirmed (verify) |
| Galena | Strata Furniture | Unconfirmed (verify) |
| Lambton | Strata Furniture | Unconfirmed (verify) |
| Lexington | Strata Furniture | Unconfirmed (verify) |
| Pagoda | Strata Furniture | Unconfirmed (verify) |
| Rockwell | Strata Furniture | Unconfirmed (verify) |
| Tiro | Strata Furniture | Unconfirmed (verify) |
| Tozi | Strata Furniture | Unconfirmed (verify) |
| Trelli | Strata Furniture | Unconfirmed (verify) |

### Confirmed KD Frames products
| Product | Manufacturer | Warranty Duration |
|---|---|---|
| KD Lounger | KD Frames | 5 years |
| Studio Bifold | KD Frames | 5 years |

### Unconfirmed (cfw featured picks — needs Wix catalog cross-reference)
| Slug | Likely Manufacturer | Basis | Action |
|---|---|---|---|
| kingston-futon-frame | Unknown | Not in Strata or KD published catalog | Verify via Wix product description |
| sedona-futon-frame | Possible Night & Day | "Sedona" matches N&D futon-collection name | Verify via Wix product description |
| asheville-futon-frame | Possible Night & Day | "Asheville" matches N&D futon-collection name | Verify via Wix product description |

### Subcategory-level mapping (from categories.ts subcategories)
| Subcategory | Manufacturer | Confidence |
|---|---|---|
| Wall Huggers | Strata Furniture | High — Wall Hugger™ is Strata's registered trademark |
| Front Loading & Nesting | Strata Furniture | High — front-load is Strata's primary mechanism design |
| Unfinished Wood | KD Frames | High — KD makes unfinished tulip poplar frames exclusively |
| Rustic Log | Unknown | Low — verify (could be KD or third party) |

---

## 5. cfw Catalog Data Updated

File modified: `content/warranty-terms-murphy-platform-mattress.json`

Changes:
- `_meta.scope` extended to include `"futon-frames"`
- `_meta.manufacturers_covered` extended to include `"Strata Furniture"`
- `_meta.caveats` updated with Strata PDF caveat and slug-mapping caveat
- `manufacturers.strata-furniture` added with known contact info, PDF source, and `verify_required: true` on duration
- `product_warranty_map.futon-frames` added with subcategory note + per-slug entries for 12 Strata models, 2 KD models, and 3 unconfirmed cfw featured slugs

---

## 6. Open Items / Blockers

1. **Strata warranty duration** — must be obtained directly from Strata before any public-facing copy references a specific year count for Strata frames. Current approach (CF's own 15-year claim) is independent of this; no immediate blocker for the site.

2. **Kingston/Sedona/Asheville-futon-frame manufacturer** — requires cross-referencing the Wix product descriptions. Cannot confirm without Wix API access or manual inspection of carolinafutons.com product pages. Flagged `verify_required: true` in warranty-terms JSON.

3. **Rustic log frames** — manufacturer not identified. Wix product name lookup needed.

4. **KD 5-year vs CF 15-year gap** — business decision whether to surface the KD 5-year limit anywhere. Current copy ("CF warrants all frames for 15 years") is accurate for CF's own promise; no legal issue, but gap should be Stilgar-acknowledged.
