import type { Metadata } from "next";

import { SignUpForm } from "@/components/account/SignUpForm";
import { DEFAULT_OG_IMAGE } from "@/lib/og";
import { twitterFromOpenGraph } from "@/lib/seo/twitter-from-og";
import { resolveSiteUrl } from "@/lib/seo/json-ld";

const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

const TITLE = "Create Account — Carolina Futons";
const DESCRIPTION =
  "Create a Carolina Futons account to save your wishlist, track orders, and manage preferences.";

const OG = {
  type: "website" as const,
  title: TITLE,
  description: DESCRIPTION,
  url: `${SITE_URL}/signup`,
  images: [DEFAULT_OG_IMAGE],
};

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  // Noindex this auth utility — sign-up form has no informational content for search, and the account tree it leads to is also noindex.
  robots: { index: false, follow: false },
  openGraph: OG,
  // Per-page twitter card mirror.
  twitter: twitterFromOpenGraph(OG),
};

export default function SignUpPage() {
  return <SignUpForm />;
}
