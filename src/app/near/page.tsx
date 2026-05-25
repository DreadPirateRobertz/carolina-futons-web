import type { Metadata } from "next";
import Link from "next/link";

import { BUSINESS } from "@/lib/business/contact-info";
import { getShowroomScheduleLine } from "@/lib/business/showroom-hours";
import { SEO_CITIES } from "@/lib/seo/cities";
import { DEFAULT_OG_IMAGE } from "@/lib/og";
import { twitterFromOpenGraph } from "@/lib/seo/twitter-from-og";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildLocalBusinessSchema, resolveSiteUrl } from "@/lib/seo/json-ld";

const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

const TITLE = "Futons & Murphy Beds Near You | Carolina Futons";
const DESCRIPTION =
  "Find futons and murphy beds near you. Carolina Futons serves Asheville, Charlotte, Greenville, Spartanburg, and cities across the Carolinas from our Hendersonville, NC showroom.";

const OG = {
  type: "website" as const,
  title: TITLE,
  description: DESCRIPTION,
  images: [DEFAULT_OG_IMAGE],
};

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/near" },
  openGraph: OG,
  twitter: twitterFromOpenGraph(OG),
};

export default async function NearIndexPage() {
  // Hours sourced from CMS — same single-source-of-truth as /contact.
  const hours = await getShowroomScheduleLine();
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
      <JsonLd id="jsonld-near-localbusiness" schema={buildLocalBusinessSchema(SITE_URL)} />
      <header className="mb-10 space-y-4">
        <h1 className="font-heading text-4xl font-semibold tracking-tight text-cf-ink sm:text-5xl">
          Futons &amp; Murphy Beds Near You
        </h1>
        <p className="text-lg leading-relaxed text-cf-ink/80">
          Carolina Futons has been crafting quality sleep solutions in{" "}
          {BUSINESS.city}, {BUSINESS.state} since {BUSINESS.foundedYear}. We
          ship free to addresses across the Carolinas and beyond.
        </p>
      </header>

      <section>
        <h2 className="mb-6 font-heading text-2xl font-semibold text-cf-ink">
          Cities We Serve
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {SEO_CITIES.map((city) => (
            <li key={city.slug}>
              <Link
                href={`/near/${city.slug}`}
                className="flex items-center justify-between rounded-lg border border-cf-divider p-4 transition-colors hover:border-cf-cta hover:text-cf-cta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-cta"
              >
                <span className="font-medium text-cf-ink">
                  {city.name}, {city.state}
                </span>
                <span className="text-sm text-cf-ink/60">
                  {city.distanceMiles === 0
                    ? "Our location"
                    : `${city.distanceMiles} mi`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10 rounded-lg border border-cf-divider bg-cf-cream p-6">
        <h2 className="mb-3 font-heading text-xl font-semibold text-cf-ink">
          Visit Our Showroom
        </h2>
        <address className="not-italic leading-relaxed text-cf-ink/80">
          {BUSINESS.street}
          <br />
          {BUSINESS.city}, {BUSINESS.state} {BUSINESS.zip}
        </address>
        <p className="mt-2 text-sm text-cf-ink/70">{hours}</p>
        <div className="mt-4">
          <a
            href={BUSINESS.phoneHref}
            className="text-sm text-cf-cta underline-offset-4 hover:underline"
          >
            {BUSINESS.phone}
          </a>
        </div>
      </section>
    </main>
  );
}
