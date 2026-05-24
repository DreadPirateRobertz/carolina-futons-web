import type { Metadata } from "next";

import { SignUpForm } from "@/components/account/SignUpForm";
import { DEFAULT_OG_IMAGE } from "@/lib/og";
import { twitterFromOpenGraph } from "@/lib/seo/twitter-from-og";

const TITLE = "Create Account — Carolina Futons";
const DESCRIPTION =
  "Create a Carolina Futons account to save your wishlist, track orders, and manage preferences.";

const OG = {
  type: "website" as const,
  title: TITLE,
  description: DESCRIPTION,
  url: "/signup",
  images: [DEFAULT_OG_IMAGE],
};

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  // cfw-24ph: noindex this auth utility — sign-up form has no informational
  // content for search, and the account tree it leads to is also noindex.
  robots: { index: false, follow: false },
  openGraph: OG,
  // cf-2qxr: per-page twitter card mirror.
  twitter: twitterFromOpenGraph(OG),
};

export default function SignUpPage() {
  return <SignUpForm />;
}
