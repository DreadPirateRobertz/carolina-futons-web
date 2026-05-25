// schema.org JSON-LD builders. Consumed by the root layout (Organization),
// PDP (Product + BreadcrumbList), and PLP (BreadcrumbList). Kept as pure
// functions that return plain objects — rendering is the component's job
// so the same builders can be unit-tested without a DOM and reused in
// future surfaces (e.g. blog ArticleSchema) without refactor.

import { BUSINESS, SOCIALS } from "@/lib/business/contact-info";

const DEFAULT_SITE_URL = "https://carolinafutons.com";

export function resolveSiteUrl(envValue: string | undefined | null): string {
  if (!envValue) return DEFAULT_SITE_URL;
  return envValue.replace(/\/+$/, "");
}

type PostalAddress = {
  "@type": "PostalAddress";
  streetAddress: string;
  addressLocality: string;
  addressRegion: string;
  postalCode: string;
  addressCountry: string;
};

export type OrganizationSchema = {
  "@context": "https://schema.org";
  "@type": "Organization";
  name: string;
  url: string;
  logo: string;
  foundingDate: string;
  telephone: string;
  email: string;
  address: PostalAddress;
  sameAs: ReadonlyArray<string>;
};

export function buildOrganizationSchema(siteUrl: string): OrganizationSchema {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: BUSINESS.name,
    url: siteUrl,
    logo: `${siteUrl}/brand/cf-logo-square.png`,
    foundingDate: String(BUSINESS.foundedYear),
    telephone: BUSINESS.phone,
    email: BUSINESS.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: BUSINESS.street,
      addressLocality: BUSINESS.city,
      addressRegion: BUSINESS.state,
      postalCode: BUSINESS.zip,
      addressCountry: "US",
    },
    sameAs: SOCIALS.map((s) => s.href),
  };
}

// cfw-1wd: LocalBusiness specialisation of Organization for the /visit page.
// Same name/address/phone/url as the site-wide Organization in layout, but
// with the more specific @type so Google's Knowledge Panel can attach
// showroom-specific affordances (Get Directions button, maps link, etc.).
// We pin @id back to the homepage Organization so the two markups don't
// fight for canonical-entity ownership — the LocalBusiness is the same
// entity as the Organization, just typed more specifically here.
// cf-hrwm: added image, sameAs, priceRange per SEO runtime audit 2026-05-20.
export type LocalBusinessSchema = {
  "@context": "https://schema.org";
  "@type": "LocalBusiness";
  "@id": string;
  name: string;
  url: string;
  telephone: string;
  email: string;
  address: PostalAddress;
  image: string;
  sameAs: ReadonlyArray<string>;
  priceRange: string;
};

export function buildLocalBusinessSchema(
  siteUrl: string,
): LocalBusinessSchema {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    // Match the Organization @id from buildOrganizationSchema (which is
    // currently emitted by layout.tsx without an explicit @id but defaults
    // to siteUrl as the implicit identity). Pin this one explicitly so
    // crawlers can fold the two markups into one entity.
    "@id": `${siteUrl}#organization`,
    name: BUSINESS.name,
    url: `${siteUrl}/visit`,
    telephone: BUSINESS.phone,
    email: BUSINESS.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: BUSINESS.street,
      addressLocality: BUSINESS.city,
      addressRegion: BUSINESS.state,
      postalCode: BUSINESS.zip,
      addressCountry: "US",
    },
    image: `${siteUrl}/brand/cf-logo-square.png`,
    sameAs: SOCIALS.map((s) => s.href),
    priceRange: "$$",
  };
}

export type ProductReviewInput = {
  author: string;
  rating: number;
  title: string;
  body: string;
  date: string;
};

export type ProductAggregateRatingInput = {
  ratingValue: number;
  reviewCount: number;
};

export type ProductSchemaInput = {
  name: string;
  description: string;
  imageUrl: string | undefined;
  priceUSD: number;
  inStock: boolean;
  canonicalUrl: string;
  // cf-qv8v: sku + brand required for Google Shopping eligibility.
  // Callers must provide a non-empty sku (slug fallback is acceptable);
  // brand defaults to "Carolina Futons" for the house catalog and reflects
  // the manufacturer name on resold lines (e.g. Otis Bed mattresses).
  sku: string;
  brand: string;
  // cf-cg38: when true, emits InStoreOnly availability with no price.
  // Prevents the crawl-poison of price=0.00 + InStock for Mesa-line and
  // other in-store-only products. Uses the same predicate as the PDP UI.
  isInStoreOnly?: boolean;
  aggregateRating?: ProductAggregateRatingInput;
  reviews?: ReadonlyArray<ProductReviewInput>;
};

type Offer = {
  "@type": "Offer";
  price?: string;
  priceCurrency: "USD";
  availability:
    | "https://schema.org/InStock"
    | "https://schema.org/OutOfStock"
    | "https://schema.org/InStoreOnly";
  url: string;
};

type AggregateRating = {
  "@type": "AggregateRating";
  ratingValue: string;
  reviewCount: number;
  bestRating: "5";
  worstRating: "1";
};

type ReviewNode = {
  "@type": "Review";
  author: { "@type": "Person"; name: string };
  reviewRating: {
    "@type": "Rating";
    ratingValue: string;
    bestRating: "5";
    worstRating: "1";
  };
  name: string;
  reviewBody: string;
  datePublished: string;
};

export type ProductSchema = {
  "@context": "https://schema.org";
  "@type": "Product";
  name: string;
  description: string;
  image?: string;
  url: string;
  sku: string;
  brand: { "@type": "Brand"; name: string };
  offers: Offer;
  aggregateRating?: AggregateRating;
  review?: ReadonlyArray<ReviewNode>;
};

export function buildProductSchema(input: ProductSchemaInput): ProductSchema {
  const offers: Offer = input.isInStoreOnly
    ? {
        "@type": "Offer",
        priceCurrency: "USD",
        availability: "https://schema.org/InStoreOnly",
        url: input.canonicalUrl,
      }
    : {
        "@type": "Offer",
        price: input.priceUSD.toFixed(2),
        priceCurrency: "USD",
        availability: input.inStock
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        url: input.canonicalUrl,
      };
  const schema: ProductSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    description: input.description,
    url: input.canonicalUrl,
    sku: input.sku,
    brand: { "@type": "Brand", name: input.brand },
    offers,
  };
  if (input.imageUrl) schema.image = input.imageUrl;
  // Only emit aggregateRating when honest stats exist; cf-xe54 removed the
  // hash-fabricated fallback so callers must pass real data or omit.
  if (input.aggregateRating && input.aggregateRating.reviewCount > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: input.aggregateRating.ratingValue.toFixed(1),
      reviewCount: input.aggregateRating.reviewCount,
      bestRating: "5",
      worstRating: "1",
    };
  }
  if (input.reviews && input.reviews.length > 0) {
    schema.review = input.reviews.map((r) => ({
      "@type": "Review",
      author: { "@type": "Person", name: r.author },
      reviewRating: {
        "@type": "Rating",
        ratingValue: r.rating.toFixed(1),
        bestRating: "5",
        worstRating: "1",
      },
      name: r.title,
      reviewBody: r.body,
      datePublished: r.date,
    }));
  }
  return schema;
}

export type BreadcrumbItem = { name: string; url: string };

export type BreadcrumbSchema = {
  "@context": "https://schema.org";
  "@type": "BreadcrumbList";
  itemListElement: ReadonlyArray<{
    "@type": "ListItem";
    position: number;
    name: string;
    item: string;
  }>;
};

export function buildBreadcrumbSchema(
  crumbs: ReadonlyArray<BreadcrumbItem>,
): BreadcrumbSchema {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.name,
      item: crumb.url,
    })),
  };
}

// cf-3qt.4.1: FAQPage schema for /faq. Mirrors the structure documented
// at https://schema.org/FAQPage so the rich-result eligibility checker
// in Search Console accepts it. Each Question must have a single
// acceptedAnswer Answer; pages with more than one answer per question
// are not eligible per Google's docs.
export type FaqPageEntry = { question: string; answer: string };

export type FaqPageSchema = {
  "@context": "https://schema.org";
  "@type": "FAQPage";
  mainEntity: ReadonlyArray<{
    "@type": "Question";
    name: string;
    acceptedAnswer: {
      "@type": "Answer";
      text: string;
    };
  }>;
};

export function buildFaqPageSchema(
  entries: ReadonlyArray<FaqPageEntry>,
): FaqPageSchema {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((e) => ({
      "@type": "Question",
      name: e.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: e.answer,
      },
    })),
  };
}

// cf-3qt.7: BlogPosting JSON-LD for blog post pages. Required for Rich
// Results eligibility on /blog/[slug]. author is typed as Organization
// rather than Person because CF blog posts are not bylined to individuals
// — Google accepts both; the requirement is that author.name is present.
// headline is capped at 110 chars per Google's structured-data validator.
export type ArticleSchemaInput = {
  title: string;
  description: string;
  canonicalUrl: string;
  siteUrl: string;
  publishedDate: Date | null;
  heroImageUrl?: string | null;
};

type AuthorOrg = {
  "@type": "Organization";
  name: string;
  url: string;
};

export type ArticleSchema = {
  "@context": "https://schema.org";
  "@type": "BlogPosting";
  headline: string;
  description: string;
  url: string;
  author: AuthorOrg;
  publisher: AuthorOrg;
  datePublished?: string;
  image?: string;
};

export function buildArticleSchema(input: ArticleSchemaInput): ArticleSchema {
  const author: AuthorOrg = {
    "@type": "Organization",
    name: BUSINESS.name,
    url: input.siteUrl,
  };
  const schema: ArticleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: input.title.slice(0, 110),
    description: input.description,
    url: input.canonicalUrl,
    author,
    publisher: { ...author },
  };
  if (input.publishedDate) {
    schema.datePublished = input.publishedDate.toISOString();
  }
  if (input.heroImageUrl) {
    schema.image = input.heroImageUrl;
  }
  return schema;
}

// cfw-6i4: AboutPage schema for /about. mainEntity points at the same
// Organization @id used by the global Organization markup in layout.tsx
// and the LocalBusiness on /visit, so crawlers fold all three into one
// entity instead of treating /about as a competing identity claim.
export type AboutPageSchemaInput = {
  name: string;
  description: string;
  canonicalUrl: string;
  siteUrl: string;
};

export type AboutPageSchema = {
  "@context": "https://schema.org";
  "@type": "AboutPage";
  name: string;
  description: string;
  url: string;
  mainEntity: { "@type": "Organization"; "@id": string; name: string };
};

export function buildAboutPageSchema(
  input: AboutPageSchemaInput,
): AboutPageSchema {
  return {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: input.name,
    description: input.description,
    url: input.canonicalUrl,
    mainEntity: {
      "@type": "Organization",
      "@id": `${input.siteUrl}#organization`,
      name: BUSINESS.name,
    },
  };
}

// cf-2zi (cf-ruhm-w2.2): ItemList JSON-LD builder for curated product
// list surfaces — gift registries, "popular X" comparison landings,
// future "you might also like" rails. Each list element wraps a
// Product schema (built via buildProductSchema) so search engines see
// the per-item commerce data inline + the parent ItemList context.

export type ItemListSchemaInput = {
  name: string;
  description?: string;
  canonicalUrl: string;
  items: ReadonlyArray<ProductSchemaInput>;
};

export type ItemListSchema = {
  "@context": "https://schema.org";
  "@type": "ItemList";
  name: string;
  description?: string;
  url: string;
  numberOfItems: number;
  itemListElement: ReadonlyArray<{
    "@type": "ListItem";
    position: number;
    item: ProductSchema;
  }>;
};

/**
 * Build an ItemList JSON-LD schema wrapping per-item Product schemas.
 *
 * @param input.name - Display name for the curated list (e.g.
 *   "Doe Wedding Registry").
 * @param input.description - Optional list description / message.
 * @param input.canonicalUrl - The list's own URL (e.g.
 *   `${siteUrl}/registry/doe-wedding`).
 * @param input.items - Per-item ProductSchemaInput. Each item becomes
 *   a ListItem wrapping a Product schema. Order is preserved (position
 *   index 1-based).
 * @returns ItemList schema ready to mount via <JsonLd schema={...}/>.
 *
 * WHY ItemList vs separate Product nodes: curated lists communicate
 * intent to crawlers ("these belong together as a collection"), which
 * unlocks ItemList rich results in SERPs. Per-item Product wrapping
 * inside ListItem keeps the commerce data linked back to the parent
 * list rather than indexed as floating products. Also used as the
 * mainEntity of CollectionPage schemas on PLPs (cf-xvif).
 */
export function buildItemListSchema(
  input: ItemListSchemaInput,
): ItemListSchema {
  const schema: ItemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: input.name,
    url: input.canonicalUrl,
    numberOfItems: input.items.length,
    itemListElement: input.items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: buildProductSchema(item),
    })),
  };
  if (input.description) schema.description = input.description;
  return schema;
}

export type CollectionPageSchemaInput = {
  name: string;
  description?: string;
  canonicalUrl: string;
  items: ReadonlyArray<ProductSchemaInput>;
};

export type CollectionPageSchema = {
  "@context": "https://schema.org";
  "@type": "CollectionPage";
  name: string;
  description?: string;
  url: string;
  mainEntity: ItemListSchema;
};

export function buildCollectionPageSchema(
  input: CollectionPageSchemaInput,
): CollectionPageSchema {
  const schema: CollectionPageSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.name,
    url: input.canonicalUrl,
    mainEntity: buildItemListSchema({
      name: input.name,
      description: input.description,
      canonicalUrl: input.canonicalUrl,
      items: input.items,
    }),
  };
  if (input.description) schema.description = input.description;
  return schema;
}

// cf-jgo7: Blog listing — ItemList of BlogPosting for /blog index.
// Google's rich-result eligibility for article lists requires BlogPosting
// items wrapped in an ItemList so the carousel can show title + date.
// hero image is optional; omit the image field rather than emitting null.
export type BlogPostSummaryInput = {
  slug: string;
  title: string;
  excerpt: string;
  heroImageUrl: string | null;
  firstPublishedDate: Date | null;
};

type BlogPostingNode = {
  "@type": "BlogPosting";
  headline: string;
  description: string;
  url: string;
  datePublished?: string;
  image?: string;
};

export type BlogListingSchema = {
  "@context": "https://schema.org";
  "@type": "ItemList";
  name: string;
  url: string;
  numberOfItems: number;
  itemListElement: ReadonlyArray<{
    "@type": "ListItem";
    position: number;
    item: BlogPostingNode;
  }>;
};

export function buildBlogListingSchema(
  posts: ReadonlyArray<BlogPostSummaryInput>,
  siteUrl: string,
): BlogListingSchema {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Carolina Futons Journal",
    url: `${siteUrl}/blog`,
    numberOfItems: posts.length,
    itemListElement: posts.map((post, i) => {
      const item: BlogPostingNode = {
        "@type": "BlogPosting",
        headline: post.title.slice(0, 110),
        description: post.excerpt,
        url: `${siteUrl}/blog/${post.slug}`,
      };
      if (post.firstPublishedDate) {
        item.datePublished = post.firstPublishedDate.toISOString();
      }
      if (post.heroImageUrl) {
        item.image = post.heroImageUrl;
      }
      return { "@type": "ListItem", position: i + 1, item };
    }),
  };
}

// cf-jgo7: Video listing — ItemList of VideoObject for /videos.
// Allows Google to show a video carousel for the page.
// embedUrl is the watch/embed URL required by Google's video rich results.
export type VideoObjectInput = {
  id: string;
  title: string;
  description: string;
  embedUrl?: string;
  // videoUrl maps to schema contentUrl — use for direct-file sources (wix, mp4).
  // YouTube sources should supply embedUrl instead.
  videoUrl?: string;
  posterUrl?: string;
};

type VideoObjectNode = {
  "@type": "VideoObject";
  name: string;
  description: string;
  embedUrl?: string;
  contentUrl?: string;
  thumbnailUrl?: string;
};

export type VideoListingSchema = {
  "@context": "https://schema.org";
  "@type": "ItemList";
  name: string;
  url: string;
  numberOfItems: number;
  itemListElement: ReadonlyArray<{
    "@type": "ListItem";
    position: number;
    item: VideoObjectNode;
  }>;
};

export function buildVideoListingSchema(
  videos: ReadonlyArray<VideoObjectInput>,
  siteUrl: string,
): VideoListingSchema {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Carolina Futons Product Videos",
    url: `${siteUrl}/videos`,
    numberOfItems: videos.length,
    itemListElement: videos.map((video, i) => {
      const item: VideoObjectNode = {
        "@type": "VideoObject",
        name: video.title,
        description: video.description,
      };
      if (video.embedUrl) item.embedUrl = video.embedUrl;
      if (video.videoUrl) item.contentUrl = video.videoUrl;
      if (video.posterUrl) item.thumbnailUrl = video.posterUrl;
      return { "@type": "ListItem", position: i + 1, item };
    }),
  };
}

// cf-jgo7: Delivery service — Service schema for /getting-it-home.
// Communicates that Carolina Futons offers in-home delivery as a service
// to search engines, improving local-service rich-result eligibility.
export type DeliveryServiceSchema = {
  "@context": "https://schema.org";
  "@type": "Service";
  name: string;
  description: string;
  url: string;
  provider: {
    "@type": "LocalBusiness";
    "@id": string;
    name: string;
  };
  areaServed: {
    "@type": "State";
    name: string;
  };
  serviceType: string;
};

export function buildDeliveryServiceSchema(siteUrl: string): DeliveryServiceSchema {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: "Futon & Furniture Delivery",
    description:
      "Curbside and white-glove in-home delivery for futons, Murphy beds, and platform beds. ZIP-code-based zone lookup with four delivery tiers.",
    url: `${siteUrl}/getting-it-home`,
    provider: {
      "@type": "LocalBusiness",
      "@id": `${siteUrl}#organization`,
      name: BUSINESS.name,
    },
    areaServed: {
      "@type": "State",
      name: "North Carolina",
    },
    serviceType: "Home Delivery",
  };
}

// cf-jgo7: Room design HowTo — HowTo schema for /design-a-room.
// Structured steps unlock the HowTo rich result in Google Search.
export type HowToStepInput = {
  title: string;
  body: string;
};

export type HowToSchema = {
  "@context": "https://schema.org";
  "@type": "HowTo";
  name: string;
  description: string;
  url: string;
  step: ReadonlyArray<{
    "@type": "HowToStep";
    name: string;
    text: string;
    position: number;
  }>;
};

export function buildHowToSchema(
  steps: ReadonlyArray<HowToStepInput>,
  siteUrl: string,
): HowToSchema {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: "How to Design a Futon Room at Carolina Futons",
    description:
      "Work with our showroom team to plan a room around a futon frame, Murphy bed, or platform bed that fits your space and daily routine.",
    url: `${siteUrl}/design-a-room`,
    step: steps.map((s, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: s.title,
      text: s.body,
    })),
  };
}
