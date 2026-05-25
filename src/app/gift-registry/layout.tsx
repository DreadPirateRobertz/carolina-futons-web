import type { Metadata } from "next";
import { resolveSiteUrl } from "@/lib/seo/json-ld";
import { DEFAULT_OG_IMAGE } from "@/lib/og";

const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

// /gift-registry is the public landing where shoppers create their own registry — it's marketing-relevant, so we WANT it indexed. Layout
// exists to host metadata since the page is "use client". The token-bearing
// /gift-registry/[id] view overrides this with its own noindex layout.
export const metadata: Metadata = {
  title: "Gift Registry — Carolina Futons",
  description:
    "Build a Carolina Futons gift registry for your wedding, housewarming, or baby shower. Save the futons you love and share a link friends can shop.",
  openGraph: {
    title: "Gift Registry — Carolina Futons",
    description:
      "Build a Carolina Futons gift registry for your wedding, housewarming, or baby shower.",
    type: "website",
    url: `${SITE_URL}/gift-registry`,
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function GiftRegistryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
