import type { Metadata } from "next";
import { StyleQuiz } from "@/components/quiz/StyleQuiz";
import { getQuizOptions } from "@/lib/wix/style-quiz";

export const metadata: Metadata = {
  title: "Find Your Perfect Futon — Style Quiz | Carolina Futons",
  description:
    "Answer 5 quick questions about your space, style, and budget. We'll match you to the perfect American-made futon from our Hendersonville, NC collection.",
  // cfw-24ph: self-canonical for the quiz entry. The /style-quiz/result/[token]
  // pages (noindex per cfw-24ph triage) are the per-user output; the entry
  // page itself is the indexable marketing surface.
  alternates: { canonical: "/style-quiz" },
};

export default async function StyleQuizPage() {
  const options = await getQuizOptions();
  return (
    <main className="w-full min-h-screen bg-cf-cream/30">
      <StyleQuiz initialOptions={options} />
    </main>
  );
}
