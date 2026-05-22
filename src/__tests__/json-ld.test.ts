import { describe, expect, it } from "vitest";

import {
  buildAboutPageSchema,
  buildArticleSchema,
  buildBreadcrumbSchema,
  buildItemListSchema,
  buildLocalBusinessSchema,
  buildOrganizationSchema,
  buildProductSchema,
  resolveSiteUrl,
} from "@/lib/seo/json-ld";
import {
  BUSINESS,
  SHOWROOM_HOURS_SPEC,
  SOCIALS,
} from "@/lib/business/contact-info";

// schema.org JSON-LD shape tests. No DOM rendering — these assert the
// exact property keys and values so a silent regression (e.g. dropping
// `offers` or renaming `address`) fails fast in CI. Consumers (layout,
// PDP, PLP) then render whatever the builders produce.

describe("resolveSiteUrl", () => {
  it("falls back to carolinafutons.com when env is unset", () => {
    expect(resolveSiteUrl(undefined)).toBe("https://carolinafutons.com");
    expect(resolveSiteUrl("")).toBe("https://carolinafutons.com");
  });

  it("strips a trailing slash from the env override", () => {
    expect(resolveSiteUrl("https://preview.carolinafutons.com/")).toBe(
      "https://preview.carolinafutons.com",
    );
  });

  it("returns the env override as-is when no trailing slash", () => {
    expect(resolveSiteUrl("https://staging.example.com")).toBe(
      "https://staging.example.com",
    );
  });
});

describe("buildOrganizationSchema", () => {
  it("emits a schema.org Organization with CF data sourced from BUSINESS", () => {
    const schema = buildOrganizationSchema("https://carolinafutons.com");
    expect(schema["@context"]).toBe("https://schema.org");
    expect(schema["@type"]).toBe("Organization");
    expect(schema.name).toBe(BUSINESS.name);
    expect(schema.url).toBe("https://carolinafutons.com");
    expect(schema.logo).toBe(
      "https://carolinafutons.com/brand/cf-logo-square.png",
    );
    expect(schema.foundingDate).toBe(String(BUSINESS.foundedYear));
    expect(schema.telephone).toBe(BUSINESS.phone);
    expect(schema.email).toBe(BUSINESS.email);
  });

  it("embeds a PostalAddress with the BUSINESS street/city/state/zip", () => {
    const { address } = buildOrganizationSchema("https://carolinafutons.com");
    expect(address["@type"]).toBe("PostalAddress");
    expect(address.streetAddress).toBe(BUSINESS.street);
    expect(address.addressLocality).toBe(BUSINESS.city);
    expect(address.addressRegion).toBe(BUSINESS.state);
    expect(address.postalCode).toBe(BUSINESS.zip);
    expect(address.addressCountry).toBe("US");
  });

  it("exposes the four social URLs under sameAs in SOCIALS order", () => {
    const schema = buildOrganizationSchema("https://carolinafutons.com");
    expect(schema.sameAs).toEqual(SOCIALS.map((s) => s.href));
    expect(schema.sameAs).toHaveLength(4);
  });
});

describe("buildProductSchema", () => {
  const baseInput = {
    name: "Kingston Futon Frame",
    description: "Solid oak futon frame, handcrafted in North Carolina.",
    imageUrl: "https://static.wixstatic.com/media/example.jpg",
    priceUSD: 899,
    inStock: true,
    canonicalUrl: "https://carolinafutons.com/products/kingston-futon-frame",
  };

  it("emits a schema.org Product with canonical fields populated", () => {
    const schema = buildProductSchema(baseInput);
    expect(schema["@context"]).toBe("https://schema.org");
    expect(schema["@type"]).toBe("Product");
    expect(schema.name).toBe(baseInput.name);
    expect(schema.description).toBe(baseInput.description);
    expect(schema.image).toBe(baseInput.imageUrl);
    expect(schema.url).toBe(baseInput.canonicalUrl);
  });

  it("emits an Offer with price, priceCurrency, availability, and url", () => {
    const { offers } = buildProductSchema(baseInput);
    expect(offers["@type"]).toBe("Offer");
    expect(offers.price).toBe("899.00");
    expect(offers.priceCurrency).toBe("USD");
    expect(offers.availability).toBe("https://schema.org/InStock");
    expect(offers.url).toBe(baseInput.canonicalUrl);
  });

  it("maps out-of-stock to schema.org/OutOfStock", () => {
    const { offers } = buildProductSchema({ ...baseInput, inStock: false });
    expect(offers.availability).toBe("https://schema.org/OutOfStock");
  });

  it("omits image from the schema when imageUrl is absent", () => {
    const schema = buildProductSchema({ ...baseInput, imageUrl: undefined });
    expect(schema.image).toBeUndefined();
  });

  it("formats priceless products with a 0.00 price (schema still valid)", () => {
    const schema = buildProductSchema({ ...baseInput, priceUSD: 0 });
    expect(schema.offers.price).toBe("0.00");
  });

  it("omits aggregateRating and review when callers do not pass them", () => {
    const schema = buildProductSchema(baseInput);
    expect(schema.aggregateRating).toBeUndefined();
    expect(schema.review).toBeUndefined();
  });

  it("emits aggregateRating with bestRating/worstRating when stats are honest", () => {
    const schema = buildProductSchema({
      ...baseInput,
      aggregateRating: { ratingValue: 4.9, reviewCount: 42 },
    });
    expect(schema.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: "4.9",
      reviewCount: 42,
      bestRating: "5",
      worstRating: "1",
    });
  });

  it("omits aggregateRating when reviewCount is 0 — never advertise zero-count averages", () => {
    const schema = buildProductSchema({
      ...baseInput,
      aggregateRating: { ratingValue: 0, reviewCount: 0 },
    });
    expect(schema.aggregateRating).toBeUndefined();
  });

  it("emits Review nodes with Person author, Rating, datePublished, name, body", () => {
    const schema = buildProductSchema({
      ...baseInput,
      reviews: [
        {
          author: "Marcia R.",
          rating: 5,
          title: "Solid hardwood",
          body: "Six years, still rock solid.",
          date: "2026-02-14",
        },
      ],
    });
    expect(schema.review).toHaveLength(1);
    const r = schema.review![0]!;
    expect(r["@type"]).toBe("Review");
    expect(r.author).toEqual({ "@type": "Person", name: "Marcia R." });
    expect(r.reviewRating).toEqual({
      "@type": "Rating",
      ratingValue: "5.0",
      bestRating: "5",
      worstRating: "1",
    });
    expect(r.name).toBe("Solid hardwood");
    expect(r.reviewBody).toBe("Six years, still rock solid.");
    expect(r.datePublished).toBe("2026-02-14");
  });

  it("omits the review array entirely when callers pass an empty list", () => {
    const schema = buildProductSchema({ ...baseInput, reviews: [] });
    expect(schema.review).toBeUndefined();
  });
});

describe("buildBreadcrumbSchema", () => {
  it("emits a BreadcrumbList with 1-based positions matching item order", () => {
    const schema = buildBreadcrumbSchema([
      { name: "Home", url: "https://carolinafutons.com/" },
      { name: "Shop", url: "https://carolinafutons.com/shop" },
      {
        name: "Futon Frames",
        url: "https://carolinafutons.com/shop/futon-frames",
      },
    ]);
    expect(schema["@context"]).toBe("https://schema.org");
    expect(schema["@type"]).toBe("BreadcrumbList");
    expect(schema.itemListElement).toHaveLength(3);
    schema.itemListElement.forEach((item, i) => {
      expect(item["@type"]).toBe("ListItem");
      expect(item.position).toBe(i + 1);
    });
    expect(schema.itemListElement[0]!.name).toBe("Home");
    expect(schema.itemListElement[0]!.item).toBe(
      "https://carolinafutons.com/",
    );
    expect(schema.itemListElement[2]!.name).toBe("Futon Frames");
  });

  it("returns an empty itemListElement for an empty crumb trail", () => {
    const schema = buildBreadcrumbSchema([]);
    expect(schema.itemListElement).toEqual([]);
  });
});

describe("buildArticleSchema", () => {
  const base = {
    title: "Choosing the Right Futon Frame",
    description: "A guide to picking the perfect futon for your home.",
    canonicalUrl:
      "https://carolinafutons.com/blog/choosing-the-right-futon-frame",
    siteUrl: "https://carolinafutons.com",
    publishedDate: new Date("2026-02-01T12:00:00Z"),
  };

  it("emits @context schema.org and @type BlogPosting", () => {
    const schema = buildArticleSchema(base);
    expect(schema["@context"]).toBe("https://schema.org");
    expect(schema["@type"]).toBe("BlogPosting");
  });

  it("sets headline from title", () => {
    expect(buildArticleSchema(base).headline).toBe(base.title);
  });

  it("sets description", () => {
    expect(buildArticleSchema(base).description).toBe(base.description);
  });

  it("sets url to canonicalUrl", () => {
    expect(buildArticleSchema(base).url).toBe(base.canonicalUrl);
  });

  it("formats datePublished as ISO 8601", () => {
    expect(buildArticleSchema(base).datePublished).toBe(
      "2026-02-01T12:00:00.000Z",
    );
  });

  it("sets author and publisher to BUSINESS.name Organization (not hardcoded string)", () => {
    const schema = buildArticleSchema(base);
    const expected = {
      "@type": "Organization",
      name: BUSINESS.name,
      url: base.siteUrl,
    };
    expect(schema.author).toEqual(expected);
    expect(schema.publisher).toEqual(expected);
  });

  it("author and publisher are separate objects — mutation of one does not affect the other", () => {
    const schema = buildArticleSchema(base);
    expect(schema.author).not.toBe(schema.publisher);
  });

  it("truncates headline to 110 chars — Google BlogPosting requirement", () => {
    const longTitle = "A".repeat(120);
    expect(buildArticleSchema({ ...base, title: longTitle }).headline).toBe(
      "A".repeat(110),
    );
  });

  it("preserves headline as-is when 110 chars or fewer", () => {
    expect(buildArticleSchema(base).headline).toBe(base.title);
  });

  it("includes image when heroImageUrl is provided", () => {
    const schema = buildArticleSchema({
      ...base,
      heroImageUrl: "https://static.wixstatic.com/media/hero.jpg",
    });
    expect(schema.image).toBe("https://static.wixstatic.com/media/hero.jpg");
  });

  it("omits image when heroImageUrl is null", () => {
    expect(
      buildArticleSchema({ ...base, heroImageUrl: null }).image,
    ).toBeUndefined();
  });

  it("omits image entirely when heroImageUrl is not passed", () => {
    expect(buildArticleSchema(base).image).toBeUndefined();
  });

  it("omits datePublished when publishedDate is null", () => {
    expect(
      buildArticleSchema({ ...base, publishedDate: null }).datePublished,
    ).toBeUndefined();
  });

  // cfw-2bcs: dateModified + fallbackImageUrl. Both are Google-recommended
  // BlogPosting fields — without them the Rich Results checker tags the
  // node "Valid with warnings" and the post drops out of the top-stories
  // carousel.
  it("emits dateModified from explicit modifiedDate when caller provides one", () => {
    const schema = buildArticleSchema({
      ...base,
      modifiedDate: new Date("2026-03-15T08:30:00Z"),
    });
    expect(schema.dateModified).toBe("2026-03-15T08:30:00.000Z");
  });

  it("emits dateModified equal to datePublished when caller omits modifiedDate (never-edited post)", () => {
    const schema = buildArticleSchema(base);
    expect(schema.dateModified).toBe(schema.datePublished);
  });

  it("emits dateModified equal to datePublished when modifiedDate is explicitly null", () => {
    const schema = buildArticleSchema({ ...base, modifiedDate: null });
    expect(schema.dateModified).toBe(schema.datePublished);
  });

  it("omits dateModified when both publishedDate and modifiedDate are null", () => {
    const schema = buildArticleSchema({
      ...base,
      publishedDate: null,
    });
    expect(schema.datePublished).toBeUndefined();
    expect(schema.dateModified).toBeUndefined();
  });

  it("still emits dateModified when only modifiedDate is set (no publishedDate)", () => {
    const schema = buildArticleSchema({
      ...base,
      publishedDate: null,
      modifiedDate: new Date("2026-03-15T08:30:00Z"),
    });
    expect(schema.datePublished).toBeUndefined();
    expect(schema.dateModified).toBe("2026-03-15T08:30:00.000Z");
  });

  it("uses fallbackImageUrl when heroImageUrl is null — every BlogPosting carries an image for Rich Results", () => {
    const schema = buildArticleSchema({
      ...base,
      heroImageUrl: null,
      fallbackImageUrl: "https://cdn/default-og.jpg",
    });
    expect(schema.image).toBe("https://cdn/default-og.jpg");
  });

  it("prefers heroImageUrl over fallbackImageUrl when both are provided", () => {
    const schema = buildArticleSchema({
      ...base,
      heroImageUrl: "https://cdn/hero.jpg",
      fallbackImageUrl: "https://cdn/default-og.jpg",
    });
    expect(schema.image).toBe("https://cdn/hero.jpg");
  });

  it("omits image when neither heroImageUrl nor fallbackImageUrl is provided (backward-compat)", () => {
    const schema = buildArticleSchema({ ...base, heroImageUrl: null });
    expect(schema.image).toBeUndefined();
  });
});

// cfw-1wd: LocalBusiness specialisation for /visit. Pinned here so a
// silent regression on the address shape (e.g. dropping addressCountry)
// fails fast in CI.
describe("buildLocalBusinessSchema", () => {
  const siteUrl = "https://carolinafutons.com";

  it("emits a schema.org LocalBusiness with CF data sourced from BUSINESS", () => {
    const schema = buildLocalBusinessSchema(siteUrl);
    expect(schema["@context"]).toBe("https://schema.org");
    expect(schema["@type"]).toBe("LocalBusiness");
    expect(schema.name).toBe(BUSINESS.name);
    expect(schema.telephone).toBe(BUSINESS.phone);
    expect(schema.email).toBe(BUSINESS.email);
  });

  it("points the canonical url at /visit (not the homepage)", () => {
    expect(buildLocalBusinessSchema(siteUrl).url).toBe(
      "https://carolinafutons.com/visit",
    );
  });

  it("pins @id to the homepage Organization so the two markups fold into one entity", () => {
    expect(buildLocalBusinessSchema(siteUrl)["@id"]).toBe(
      "https://carolinafutons.com#organization",
    );
  });

  it("respects the resolved siteUrl override (preview/staging)", () => {
    const schema = buildLocalBusinessSchema("https://preview.carolinafutons.com");
    expect(schema.url).toBe("https://preview.carolinafutons.com/visit");
    expect(schema["@id"]).toBe("https://preview.carolinafutons.com#organization");
  });

  it("emits a full PostalAddress block with country", () => {
    expect(buildLocalBusinessSchema(siteUrl).address).toEqual({
      "@type": "PostalAddress",
      streetAddress: BUSINESS.street,
      addressLocality: BUSINESS.city,
      addressRegion: BUSINESS.state,
      postalCode: BUSINESS.zip,
      addressCountry: "US",
    });
  });

  // cfw-2bcs: Google-recommended enrichment fields. Pinned so a silent
  // regression on geo coords (drift away from the PostalAddress) or
  // openingHoursSpecification shape fails fast in CI rather than only
  // surfacing when Google re-crawls and the Knowledge Panel goes dark.
  it("emits geo as GeoCoordinates sourced from BUSINESS.coords", () => {
    const schema = buildLocalBusinessSchema(siteUrl);
    expect(schema.geo).toEqual({
      "@type": "GeoCoordinates",
      latitude: BUSINESS.coords.latitude,
      longitude: BUSINESS.coords.longitude,
    });
  });

  it("emits openingHoursSpecification mirroring SHOWROOM_HOURS_SPEC", () => {
    const schema = buildLocalBusinessSchema(siteUrl);
    expect(schema.openingHoursSpecification).toEqual(
      SHOWROOM_HOURS_SPEC.map((spec) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [...spec.dayOfWeek],
        opens: spec.opens,
        closes: spec.closes,
      })),
    );
  });

  it("emits image sourced from BUSINESS.storefrontImageUrl", () => {
    expect(buildLocalBusinessSchema(siteUrl).image).toBe(
      BUSINESS.storefrontImageUrl,
    );
  });

  it("emits times as HH:MM strings (schema.org Time format) for each hours spec entry", () => {
    const schema = buildLocalBusinessSchema(siteUrl);
    schema.openingHoursSpecification.forEach((spec) => {
      expect(spec.opens).toMatch(/^\d{2}:\d{2}$/);
      expect(spec.closes).toMatch(/^\d{2}:\d{2}$/);
    });
  });
});

// cfw-6i4: AboutPage schema for /about. mainEntity must reference the
// same Organization @id used by Organization (layout) and LocalBusiness
// (/visit) so all three markups fold into one entity in Google's graph.
describe("buildAboutPageSchema", () => {
  const siteUrl = "https://carolinafutons.com";
  const base = {
    name: "About Carolina Futons",
    description: "Family-owned since 1991.",
    canonicalUrl: "https://carolinafutons.com/about",
    siteUrl,
  };

  it("emits a schema.org AboutPage with name/description/url populated", () => {
    const schema = buildAboutPageSchema(base);
    expect(schema["@context"]).toBe("https://schema.org");
    expect(schema["@type"]).toBe("AboutPage");
    expect(schema.name).toBe("About Carolina Futons");
    expect(schema.description).toBe("Family-owned since 1991.");
    expect(schema.url).toBe("https://carolinafutons.com/about");
  });

  it("pins mainEntity @id to the homepage Organization so AboutPage/Organization/LocalBusiness fold into one entity", () => {
    expect(buildAboutPageSchema(base).mainEntity).toEqual({
      "@type": "Organization",
      "@id": "https://carolinafutons.com#organization",
      name: BUSINESS.name,
    });
  });

  it("respects the resolved siteUrl override (preview/staging) when building the @id", () => {
    const schema = buildAboutPageSchema({
      ...base,
      siteUrl: "https://preview.carolinafutons.com",
    });
    expect(schema.mainEntity["@id"]).toBe(
      "https://preview.carolinafutons.com#organization",
    );
  });
});

// cf-2zi (cf-ruhm-w2.2): ItemList JSON-LD for curated product lists
// (gift registries, "popular X" landings). Wraps per-item Product
// schemas in ListItem entries with 1-based position.
describe("buildItemListSchema", () => {
  const item1 = {
    name: "Kingston Futon Frame",
    description: "Solid hardwood futon frame",
    imageUrl: "https://cdn/kingston.jpg",
    canonicalUrl: "https://carolinafutons.com/products/kingston-futon-frame",
    priceUSD: 899,
    inStock: true,
  };
  const item2 = {
    name: "Sedona Futon Frame",
    description: "Southwest-inspired hardwood frame",
    imageUrl: undefined,
    canonicalUrl: "https://carolinafutons.com/products/sedona-futon-frame",
    priceUSD: 799,
    inStock: false,
  };

  it("emits @context, @type, name, url, and numberOfItems from input", () => {
    const schema = buildItemListSchema({
      name: "Doe Wedding Registry",
      canonicalUrl: "https://carolinafutons.com/registry/doe-wedding",
      items: [item1, item2],
    });
    expect(schema["@context"]).toBe("https://schema.org");
    expect(schema["@type"]).toBe("ItemList");
    expect(schema.name).toBe("Doe Wedding Registry");
    expect(schema.url).toBe("https://carolinafutons.com/registry/doe-wedding");
    expect(schema.numberOfItems).toBe(2);
  });

  it("wraps each input item in a ListItem at 1-based position with a Product schema inside", () => {
    const schema = buildItemListSchema({
      name: "Test List",
      canonicalUrl: "https://carolinafutons.com/registry/x",
      items: [item1, item2],
    });
    expect(schema.itemListElement).toHaveLength(2);
    expect(schema.itemListElement[0]).toMatchObject({
      "@type": "ListItem",
      position: 1,
    });
    expect(schema.itemListElement[0].item).toMatchObject({
      "@type": "Product",
      name: "Kingston Futon Frame",
      url: "https://carolinafutons.com/products/kingston-futon-frame",
    });
    expect(schema.itemListElement[1]).toMatchObject({
      "@type": "ListItem",
      position: 2,
    });
    expect(schema.itemListElement[1].item.name).toBe("Sedona Futon Frame");
  });

  it("includes the optional description field when provided", () => {
    const schema = buildItemListSchema({
      name: "List",
      description: "Curated for Doe wedding 2026",
      canonicalUrl: "https://carolinafutons.com/registry/x",
      items: [item1],
    });
    expect(schema.description).toBe("Curated for Doe wedding 2026");
  });

  it("omits description when not provided (schema stays minimal)", () => {
    const schema = buildItemListSchema({
      name: "List",
      canonicalUrl: "https://carolinafutons.com/registry/x",
      items: [item1],
    });
    expect(schema.description).toBeUndefined();
  });

  it("propagates inStock → InStock/OutOfStock on each per-item Product offer", () => {
    const schema = buildItemListSchema({
      name: "List",
      canonicalUrl: "https://carolinafutons.com/registry/x",
      items: [item1, item2],
    });
    expect(schema.itemListElement[0].item.offers.availability).toBe(
      "https://schema.org/InStock",
    );
    expect(schema.itemListElement[1].item.offers.availability).toBe(
      "https://schema.org/OutOfStock",
    );
  });

  it("numberOfItems = 0 + itemListElement = [] for empty registries (graceful empty state)", () => {
    const schema = buildItemListSchema({
      name: "Empty",
      canonicalUrl: "https://carolinafutons.com/registry/empty",
      items: [],
    });
    expect(schema.numberOfItems).toBe(0);
    expect(schema.itemListElement).toEqual([]);
  });
});
