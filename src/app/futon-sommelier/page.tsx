import type { Metadata } from "next";

import { FutonSommelierQuiz } from "@/components/quiz/FutonSommelierQuiz";

export const metadata: Metadata = {
  title: "Futon Sommelier — Find Your Perfect Futon | Carolina Futons",
  description:
    "Answer 4 quick questions about how you'll use your futon. Our Futon Sommelier matches you to the right frame and mattress from our Hendersonville-made collection.",
  // cfw-24ph: self-canonical for this marketing quiz entry point. The quiz
  // mutates ?step=…/?answer=… in the URL during interaction; keep one canonical
  // so the entry page doesn't fragment across in-progress states.
  alternates: { canonical: "/futon-sommelier" },
};

export default function FutonSommelierPage() {
  return (
    <main
      data-slot="futon-sommelier-page"
      className="w-full min-h-screen bg-cf-cream/30"
    >
      <FutonSommelierQuiz />
    </main>
  );
}
