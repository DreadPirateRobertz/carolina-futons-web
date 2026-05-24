import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getReferralByCodeAction } from "@/app/actions/referral";
import { ReferralShareBanner } from "@/components/referral/ReferralShareBanner";
import { DEFAULT_OG_IMAGE } from "@/lib/og";
import { twitterFromOpenGraph } from "@/lib/seo/twitter-from-og";
import { logWixFailure } from "@/lib/wix/errors";

type Props = { params: Promise<{ code: string }> };

const FALLBACK_TITLE = "You're invited — 5% off at Carolina Futons";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const { code } = await params;
    const result = await getReferralByCodeAction(code);
    const name = result.success ? result.referral.referrerName : undefined;
    const title = name
      ? `${name} invited you — 5% off at Carolina Futons`
      : FALLBACK_TITLE;
    const description =
      "Get 5% off your first order of American-made futons, frames, and mattresses from Carolina Futons.";
    const og = {
      type: "website" as const,
      title,
      description,
      images: [DEFAULT_OG_IMAGE],
    };
    return {
      title,
      description,
      // cfw-24ph: noindex per-token share URLs — each code is a unique
      // tracking link, not standalone content. Mirrors the existing
      // /wishlist-share/[token] noindex policy. Keep follow=true so the
      // outbound /shop link the banner renders gets crawled.
      robots: { index: false, follow: true },
      openGraph: og,
      // cf-2qxr: per-page twitter card mirror.
      twitter: twitterFromOpenGraph(og),
    };
  } catch (err) {
    await logWixFailure("referral-share-generateMetadata", "getReferralByCodeAction", err);
    return { title: FALLBACK_TITLE, robots: { index: false, follow: true } };
  }
}

export default async function ReferralSharePage({ params }: Props) {
  const { code } = await params;
  const result = await getReferralByCodeAction(code);

  if (!result.success || !result.referral.valid) notFound();

  return (
    <main className="w-full min-h-screen bg-cf-cream/30">
      <ReferralShareBanner code={code} referral={result.referral} />
    </main>
  );
}
