import type { Metadata } from "next";

import { HeroReveal } from "@/components/motion/HeroReveal";
import { VideoGallery } from "@/components/videos/VideoGallery";
import { listVideos } from "@/lib/cms/videos";
import { DEFAULT_OG_IMAGE } from "@/lib/og";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildVideoListingSchema, resolveSiteUrl } from "@/lib/seo/json-ld";

const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export const metadata: Metadata = {
  title: "Product Videos — Carolina Futons",
  description:
    "Watch our futon frames, Murphy beds, and conversion mechanisms in action. Wix-hosted demos plus KD Frames assembly guides and Strata wall-hugger conversions.",
  // Self-canonical for the videos index so embedded-video inbound links with ?utm_source=… don't fragment link equity.
  alternates: { canonical: "/videos" },
  openGraph: {
    type: "website" as const,
    title: "Product Videos — Carolina Futons",
    description:
      "Demos and assembly guides for our American-made futon frames, platform beds, and Murphy mechanisms.",
    url: `${SITE_URL}/videos`,
    // cf-0yhu: /videos was missing og:image (same audit as blog posts).
    images: [DEFAULT_OG_IMAGE],
  },
};

export default async function VideosPage() {
  const { items: videos } = await listVideos();
  const siteUrl = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      {videos.length > 0 && (
        <JsonLd
          id="jsonld-videos-listing"
          schema={buildVideoListingSchema(videos, siteUrl)}
        />
      )}
      <HeroReveal>
        <header className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-cf-cta">
            Watch
          </p>
          <h1 className="font-heading text-4xl font-semibold tracking-tight text-cf-navy sm:text-5xl">
            Product Videos
          </h1>
          <p className="max-w-2xl text-lg leading-relaxed text-cf-charcoal/80">
            Watch our futon frames, Murphy beds, and conversion
            mechanisms in action — short demos straight from the
            showroom plus full assembly walkthroughs from our
            manufacturers.
          </p>
        </header>
      </HeroReveal>

      <VideoGallery videos={videos} />
    </main>
  );
}
