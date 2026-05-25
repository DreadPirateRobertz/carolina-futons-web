import type { Metadata } from "next";

import { AccountSignIn } from "@/components/account/AccountSignIn";

export const metadata: Metadata = {
  title: "Sign In — Carolina Futons",
  description:
    "Sign in to your Carolina Futons account to access your orders, wishlist, and preferences.",
  // cfw-24ph: noindex this auth utility — sign-in pages have no informational
  // content for search; no need to crawl outbound either (the user-only
  // account tree behind it is also noindex).
  robots: { index: false, follow: false },
};

// Server-component wrapper so Next.js can collect the metadata export. The
// interactive sign-in UI lives in AccountSignIn (client component) because
// it uses useState for form state and window.location.href for post-login
// navigation, neither of which are available in server components (cf-3qt.8.A.F1).
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const { next, reset } = await searchParams;
  return <AccountSignIn next={next} resetSent={reset === "sent"} />;
}
