# /sustainability — CMS data vs fallback + cert-claim audit

**Bead:** cf-jtle  
**Date:** 2026-05-25  
**Auditor:** millicent  
**Preview URL:** https://carolina-futons-bchzdka5s-dreadpiraterobertzs-projects.vercel.app/sustainability

---

## Finding: all dynamic content is rendering from static fallbacks

The page calls three Wix CMS fetchers (`getStoryRows`, `getCertifications`, `getMaterials`). Each silently falls back to hardcoded arrays when the collection returns 0 items:

| Collection | Fallback triggered? |
|---|---|
| `SustainabilityStory` | **Yes** — 4 story rows match `STORY_ROWS_FALLBACK` exactly |
| `SustainabilityCertification` | **Yes** — 3 certs match `CERTIFICATIONS_FALLBACK` exactly |
| `SustainabilityMaterial` | **Yes** — 6 materials match `MATERIALS_FALLBACK` exactly |

No Wix CMS data is populating any of these sections. The page is entirely static fallback content as of this audit.

---

## Certifications rendered (all from fallback)

### Certifications & standards section
| Cert name | Body text | Logo? | Cert # / source link? |
|---|---|---|---|
| FSC Certified | "Forest Stewardship Council certification ensures our wood comes from responsibly managed forests." | None | None |
| GREENGUARD Gold | "Strict chemical-emissions limits for healthier indoor air — verified by an independent lab." | None | None |
| CertiPUR-US | "Foam meets rigorous standards for content, emissions, and durability — no harmful chemicals." | None | None |

### Certification claims embedded in "What we use" materials grid
| Material | Claim |
|---|---|
| Solid hardwood | "Oak, maple, and cherry sourced from **FSC-certified** North American forests." |
| Organic cotton batting | "**GOTS-certified** organic cotton fill in our natural mattress line." |
| Low-VOC water-based finishes | "All stains and topcoats pass **GREENGUARD Gold** emission limits." |
| Natural latex | "Dunlop latex from **FSC-certified** rubber plantations." |

**Total cert claims on page:** FSC (×3), GREENGUARD Gold (×2), CertiPUR-US (×1), GOTS (×1)

---

## ⚠️ FLAG: HIGH — unverified third-party certification claims

**None of the four certification standards (FSC, GREENGUARD Gold, CertiPUR-US, GOTS) are supported by:**
- A cert logo
- A certification number
- A link to a third-party registry or certificate

These are not aspirational claims ("we try to use FSC-certified wood where possible") — they are stated as current facts ("our wood *comes from* FSC-certified forests", "GOTS-certified organic cotton fill *in our natural mattress line*").

Each certification standard requires active enrollment and annual re-verification:
- **FSC**: chain-of-custody must be verified through the supply chain by an accredited certifier
- **GREENGUARD Gold**: individual products must be submitted and approved by UL
- **CertiPUR-US**: foam suppliers must be enrolled; retailers can only make the claim for enrolled suppliers' foam
- **GOTS**: applies to the textile supply chain; the manufacturer and each stage must be certified

**If CF does not hold current certifications for these standards, all claims on this page are false advertising and potential FTC/legal exposure.**

---

## What to do

1. **Stilgar / CF ownership**: confirm which (if any) of these certifications are actually held, cert numbers, and expiration dates
2. If certified: add logos + cert numbers to CMS (`SustainabilityCertification` collection) so they override fallbacks
3. If NOT certified for a given claim: remove from both `CERTIFICATIONS_FALLBACK` and `MATERIALS_FALLBACK` before DNS cutover
4. Aspirational/in-progress claims must be clearly marked as such ("we source from FSC-certified suppliers where available")

---

## Other observations

- **2 console errors** on page load (unrelated to cert content — likely image 404s for fallback placeholders, covered by cf-q7lm)
- No `<img>` elements in the Certifications section — cert entries render name + body text only; the schema.org `hasCredential` structured data is emitted but points to certification URLs that are generic program pages, not CF-specific certificate records
- Trade-in and Carbon offset sections contain no certification claims and appear fine
- Page title "Sustainability — Carolina Futons" is present and appropriate
