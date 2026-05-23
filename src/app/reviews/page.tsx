import type { Metadata } from "next";
import Link from "next/link";

import { HeroReveal } from "@/components/motion/HeroReveal";
import { ReviewsJsonLd } from "@/components/seo/ReviewsJsonLd";
import { loadReviews } from "@/lib/discovery/google-reviews";
import { ReviewFilter } from "./ReviewFilter";
import { FallsScene } from "@/components/mascot/FallsScene";
import { DEFAULT_OG_IMAGE } from "@/lib/og";
import { twitterFromOpenGraph } from "@/lib/seo/twitter-from-og";

const REVIEWS_TITLE = "Customer Reviews — Carolina Futons";
const REVIEWS_DESCRIPTION =
  "Real reviews from Carolina Futons customers on our hardwood frames, hand-built mattresses, and Murphy beds.";

const REVIEWS_OPEN_GRAPH = {
  title: REVIEWS_TITLE,
  description: REVIEWS_DESCRIPTION,
  url: "/reviews",
  type: "website" as const,
  images: [DEFAULT_OG_IMAGE],
};

export const metadata: Metadata = {
  title: REVIEWS_TITLE,
  description: REVIEWS_DESCRIPTION,
  alternates: { canonical: "/reviews" },
  openGraph: REVIEWS_OPEN_GRAPH,
  twitter: twitterFromOpenGraph(REVIEWS_OPEN_GRAPH),
};

export default async function ReviewsPage() {
  const loaded = await loadReviews();
  const reviews = loaded.reviews;
  const avg = loaded.averageRating ?? 0;
  const total = loaded.totalReviewCount ?? reviews.length;

  return (
    <main className="w-full">
      {loaded.ok && reviews.length > 0 ? (
        <ReviewsJsonLd
          averageRating={avg}
          totalReviewCount={total}
          reviews={reviews}
        />
      ) : null}
      <FallsScene className="max-h-64" />
      <div className="mx-auto max-w-4xl space-y-12 px-4 py-12 font-source-sans text-cf-ink sm:px-6 sm:py-16">
        <HeroReveal>
          <header className="space-y-3">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-cf-cta">
              Customer reviews
            </p>
            <h1 className="font-playfair text-4xl font-semibold tracking-tight sm:text-5xl">
              What customers say
            </h1>
            {loaded.ok && reviews.length > 0 ? (
              <p className="text-lg leading-relaxed text-cf-muted">
                {avg.toFixed(1)} out of 5 across {total} recent reviews. We
                publish the full text, including the mixed ones — the showroom
                team reads every single one.
              </p>
            ) : null}
          </header>
        </HeroReveal>

        {loaded.ok && reviews.length > 0 ? (
          <ReviewFilter reviews={reviews} />
        ) : (
          // Convoy E polish — give the empty / error state a visual treatment
          // that doesn't read as a dead page. The card frame + paired CTAs
          // turn "no content right now" into "here is how to make contact
          // anyway". Two distinct messages because the two paths mean
          // different things: ok+empty = "we genuinely haven't published any
          // yet"; !ok = "we tried to load and the upstream failed". The
          // "Visit the showroom" CTA goes to /visit (the real route) and
          // "Send us a note" goes to /contact — both pre-existing surfaces,
          // no new routes invented.
          <section
            data-slot="reviews-empty-state"
            aria-labelledby="reviews-empty-heading"
            className="rounded-lg border border-cf-divider bg-white p-8 text-center shadow-sm dark:bg-cf-cream sm:p-12"
          >
            <h2
              id="reviews-empty-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-cf-navy sm:text-3xl"
            >
              {loaded.ok ? "More reviews coming" : "We can't reach our reviews right now"}
            </h2>
            <p className="mx-auto mt-3 max-w-prose text-base leading-relaxed text-cf-charcoal/80 dark:text-cf-charcoal">
              {loaded.ok
                ? "The showroom team reads every customer comment as it comes in. The full archive will appear here once it's reviewed for posting — please check back soon."
                : "Refresh in a moment, or reach us directly while we work on it. The team checks email and the showroom phone throughout the day."}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/visit"
                className="inline-flex h-11 items-center justify-center rounded-md bg-cf-cta px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-cf-cta/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-cta focus-visible:ring-offset-2"
              >
                Visit the showroom
              </Link>
              <Link
                href="/contact"
                className="inline-flex h-11 items-center justify-center rounded-md border border-cf-divider bg-white px-5 text-sm font-medium text-cf-ink transition-colors hover:border-cf-cta hover:text-cf-cta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-cta focus-visible:ring-offset-2 dark:bg-cf-cream"
              >
                Send us a note
              </Link>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
