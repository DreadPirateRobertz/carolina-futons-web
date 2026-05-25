import type { Metadata } from "next";
import { StyleQuiz } from "@/components/quiz/StyleQuiz";
import { getQuizOptions } from "@/lib/wix/style-quiz";
import { DEFAULT_OG_IMAGE } from "@/lib/og";
import { twitterFromOpenGraph } from "@/lib/seo/twitter-from-og";

const DESCRIPTION =
  "Answer 5 quick questions about your space, style, and budget. We'll match you to the perfect American-made futon from our Hendersonville, NC collection.";

const OG = {
  type: "website" as const,
  title: "Find Your Perfect Futon — Style Quiz | Carolina Futons",
  description: DESCRIPTION,
  images: [DEFAULT_OG_IMAGE],
};

export const metadata: Metadata = {
  title: "Find Your Perfect Futon — Style Quiz | Carolina Futons",
  description: DESCRIPTION,
  // cfw-24ph: self-canonical for the quiz entry. The /style-quiz/result/[token]
  // pages (noindex per cfw-24ph triage) are the per-user output; the entry
  // page itself is the indexable marketing surface.
  alternates: { canonical: "/style-quiz" },
  openGraph: OG,
  twitter: twitterFromOpenGraph(OG),
};

export default async function StyleQuizPage() {
  const options = await getQuizOptions();
  return (
    <main className="w-full min-h-screen bg-cf-cream/30">
      <StyleQuiz initialOptions={options} />
    </main>
  );
}
