import type { Metadata } from "next";
import dynamicImport from "next/dynamic";
import { Layers, Store, Truck } from "lucide-react";

import { VideoShowcaseStrip } from "@/components/home/VideoShowcaseStrip";
import {
  FilterFirst,
  type ThemeDCategory,
} from "@/components/theme-d/FilterFirst";
import { EasterEggBear } from "@/components/mascot/EasterEggBear";
import { SwatchPromoSection } from "@/components/home/SwatchPromoSection";
import { QuizCtaSection } from "@/components/home/QuizCtaSection";
import { StatsStrip } from "@/components/site/StatsStrip";
import { TestimonialsStrip } from "@/components/site/TestimonialsStrip";
import { TrustBar } from "@/components/site/TrustBar";

// cfw-vxb: EmailCapturePopup never paints until the user has scrolled one
// viewport (cfw-l93). Splitting it off the initial home chunk shaves its JS
// off the LCP critical path — the dynamic chunk loads in parallel with the
// hero paint instead of inflating the page's main script bundle.
const EmailCapturePopup = dynamicImport(
  () =>
    import("@/components/site/EmailCapturePopup").then((m) => ({
      default: m.EmailCapturePopup,
    })),
);
import {
  getCollectionBySlug,
  listProductsByCollectionId,
} from "@/lib/wix/products";
import { getVideoCatalog } from "@/lib/videos/catalog";
import { getSiteContent } from "@/lib/cms/site-content";
import { loadFilterFirstHeroCopy } from "@/lib/cms/filter-first-content";
import { HomeCategoryGridV9 } from "@/components/home/HomeCategoryGridV9";
import { HomeSaleStrip } from "@/components/home/HomeSaleStrip";
import { ContinueShoppingStrip } from "@/components/home/ContinueShoppingStrip";
import { RecentlyViewedStrip } from "@/components/home/RecentlyViewedStrip";
import { SocialFeeds } from "@/components/home/SocialFeeds";
import { enrichProductsWithColorChoices } from "@/lib/product/enrich-colors";
import { GiftCardPromo } from "@/components/home/GiftCardPromo";
import { BlogTeasers } from "@/components/home/BlogTeasers";
import { HomeNewsletterSection } from "@/components/home/HomeNewsletterSection";
import { DEFAULT_OG_IMAGE } from "@/lib/og";
import { twitterFromOpenGraph } from "@/lib/seo/twitter-from-og";

const HOME_TITLE =
  "Carolina Futons — Futon Frames and Mattresses | Hendersonville, NC";
const HOME_DESCRIPTION =
  "Family-owned since 1991. Solid hardwood futon frames, natural mattresses, Murphy beds, and platform beds. Visit our Hendersonville, NC showroom or shop online.";

const OG = {
  type: "website" as const,
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  url: "/",
  url: "/",
  images: [DEFAULT_OG_IMAGE],
};

export const metadata: Metadata = {
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: OG,
  // cf-e55k: per-page twitter card so X/Twitter unfurls don't fall back
  // to layout-level defaults (no title/description, just card type).
  twitter: twitterFromOpenGraph(OG),
};

export const dynamic = "force-dynamic";

// Clash Display loaded here so it scopes to the filter-first section only
// and doesn't affect the global layout font stack.
const FONTSHARE_URL =
  "https://api.fontshare.com/v2/css?f[]=clash-display@700&f[]=satoshi@400,500&display=swap";

const FILTER_CATEGORIES = [
  { slug: "futon-frames", collectionSlug: "futon-frames", label: "Futon Frames" },
  { slug: "murphy-cabinet-beds", collectionSlug: "murphy-cabinet-beds", label: "Murphy Beds" },
  { slug: "platform-beds", collectionSlug: "platform-beds", label: "Platform Beds" },
  { slug: "mattresses", collectionSlug: "mattresses", label: "Mattresses" },
] as const;

// Showcase strip: 3 featured videos spanning categories (futon frame + conversion demos).
// Intentionally hardcoded so editorial can pick high-quality demos rather than
// auto-ordering by catalog sortOrder.
const SHOWCASE_IDS = ["vid-asheville", "vid-studio-conversion", "vid-moonglider-conversion"];

export default async function HomePage() {
  const [valueProps, filterFirstHeroCopy] = await Promise.all([
    loadValueProps(),
    loadFilterFirstHeroCopy(),
  ]);
  const categories = await Promise.all(
    FILTER_CATEGORIES.map(async (cat): Promise<ThemeDCategory> => {
      const collection = await getCollectionBySlug(cat.collectionSlug);
      const products = collection?._id
        ? await listProductsByCollectionId(collection._id, 24)
        : [];
      return { slug: cat.slug, label: cat.label, products };
    }),
  );

  // cf-l6aj.3: enrich each unique product with its color choices for the
  // "Available in N colors" badge + dot strip on FilterFirst cards. Wix's
  // queryProducts response strips productOptions, so we batch a getProduct
  // fetch per unique slug. Behind Next.js's route-level cache; the cost is
  // bounded to N <= category count * 24.
  const uniqueProducts = Array.from(
    new Map(
      categories
        .flatMap((c) => c.products)
        .filter((p) => p._id)
        .map((p) => [p._id as string, p]),
    ).values(),
  );
  const colorChoicesByProductId =
    await enrichProductsWithColorChoices(uniqueProducts);

  const allVideos = getVideoCatalog();
  const featuredVideos = SHOWCASE_IDS.flatMap((id) => {
    const v = allVideos.find((e) => e.id === id);
    return v ? [v] : [];
  });

  return (
    // cfw-q9f6: scope the home tree to light-mode brand tokens regardless
    // of the user's prefers-color-scheme / .dark class on <html>. Marketing
    // pages aren't designed for dark mode — components use hardcoded light
    // surface colors (bg-[#F5F0EA] etc.) that don't flip, so dark mode
    // produces 17 WCAG AA contrast failures (most prominently cf-espresso
    // text on light bgs). The opt-out preserves the user's preference on
    // every other route. CSS rule: globals.css :selector
    // [data-cf-light-scope] re-declares cf-* tokens to light values.
    <div data-cf-light-scope="">
      <EmailCapturePopup />

      {/* ── Featured collections grid — v9 dark photo cards ── */}
      <HomeCategoryGridV9 />

      {/* ── Continue Shopping — localStorage LRU, hidden for first-time visitors (cf-l6aj.7) ── */}
      <ContinueShoppingStrip />

      {/* ── Video showcase strip ── */}
      {featuredVideos.length > 0 && (
        <VideoShowcaseStrip videos={featuredVideos} />
      )}

      {/* ── Filter-first product browser (Theme D) ── */}
      <link rel="preconnect" href="https://api.fontshare.com" />
      <link rel="stylesheet" href={FONTSHARE_URL} />
      <FilterFirst
        categories={categories}
        colorChoicesByProductId={colorChoicesByProductId}
        heroCopy={filterFirstHeroCopy}
      />

      {/* ── Recently Viewed — localStorage LRU, hidden for first-time visitors (cf-l6aj.8) ── */}
      <RecentlyViewedStrip />

      {/* ── Sale strip — collapses to nothing when no sale products ── */}
      <HomeSaleStrip />

      {/* ── Trust bar ── */}
      <TrustBar />

      {/* ── Swatch promo — fabric CTA (cf-ph80) ── */}
      <SwatchPromoSection />

      <StatsStrip />
      <TestimonialsStrip />

      {/* ── Inline newsletter strip (cf-l6aj.9) ── */}
      <HomeNewsletterSection />

      {/* ── Quiz CTA — style quiz entry point (cf-e4vd) ── */}
      <QuizCtaSection />

      {/* ── Blog teasers — 3 most-recent posts (cf-l6aj.4) ── */}
      <BlogTeasers />

      {/* ── Social feeds — consent-gated IG/TikTok/Pinterest embeds (cf-l6aj.5) ── */}
      <SocialFeeds />

      {/* ── Gift Card promo section (cf-l6aj.10) ── */}
      <GiftCardPromo />

      {/* ── Value props ── */}
      <section className="border-t border-cf-divider bg-cf-sand/40">
        <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-14 sm:grid-cols-3 sm:px-6 lg:px-8">
          {valueProps.map((prop, i) => {
            const Icon = VALUE_PROP_ICONS[i];
            return (
              <div
                key={prop.title}
                className="rounded-lg border border-cf-divider bg-cf-cream p-6 shadow-sm"
              >
                {Icon && <Icon className="mb-3 h-8 w-8 text-cf-cta" aria-hidden="true" />}
                <h3 className="font-heading text-base font-semibold text-cf-navy">
                  {prop.title}
                </h3>
                <p className="mt-2 text-sm text-cf-charcoal/80">
                  {prop.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Hidden Easter egg bear ── */}
      <div
        style={{
          position: "fixed",
          bottom: 80,
          right: 16,
          zIndex: 40,
          opacity: 0.55,
        }}
        title="psst..."
      >
        <EasterEggBear />
      </div>
    </div>
  );
}

// cfw-9uw: SiteContent-overridable defaults. The fallbacks below are the
// shipped copy at the time of this refactor — when Brenda edits the row
// in the SiteContent collection, getSiteContent returns her value; when
// the row is missing or Wix is down, the fallback wins and the site
// renders identically to pre-refactor output.
const VALUE_PROP_DEFAULTS = [
  {
    title: "Hardwood, not plywood",
    body: "Frames milled from solid oak, maple, and cherry. Built to outlive the apartment they ship to.",
  },
  {
    title: "Sleep on it first",
    body: "Visit the Hendersonville showroom and try every mattress we sell. No commission pressure.",
  },
  {
    title: "White-glove delivery",
    body: "Regional delivery teams set it up where you want it. Not on a curb in a box.",
  },
] as const;

const VALUE_PROP_ICONS = [Layers, Store, Truck] as const;

// cfw-sbl: keys conform to SITE_CONTENT_KEY_PATTERN (lowercase + hyphenated
// segments) so the cfw-6qd.12 endpoint validator accepts Brenda's edits.
async function loadValueProps(): Promise<
  ReadonlyArray<{ title: string; body: string }>
> {
  return Promise.all(
    VALUE_PROP_DEFAULTS.map(async (defaults, i) => {
      const [title, body] = await Promise.all([
        getSiteContent(`home.value-props.${i}.title`, defaults.title),
        getSiteContent(`home.value-props.${i}.body`, defaults.body),
      ]);
      return { title, body };
    }),
  );
}
