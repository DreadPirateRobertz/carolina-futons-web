// cf-e4vd: Quiz CTA section — style quiz entry point on the home page.
// Static server component; no data fetching needed.

export function QuizCtaSection() {
  return (
    <section
      aria-label="Find your perfect futon"
      data-slot="quiz-cta"
      className="border-t border-cf-divider bg-cf-cream"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-4 px-4 py-12 text-center sm:px-6 lg:px-8">
        <h2 className="font-heading text-2xl font-semibold tracking-tight text-cf-espresso sm:text-3xl">
          Not sure where to start?
        </h2>
        <p className="max-w-xl text-sm text-cf-muted sm:text-base">
          Answer five quick questions and we&apos;ll match you with the frame, mattress,
          and fabric that fits your room, your budget, and how you actually use your futon.
        </p>
        {/*
          cf-2ymq: the bg-cf-espresso token flips to a light cream (#f0e4d4)
          in dark mode — it's documented as "heading accent on dark", not a
          button bg. White text on cream = ~1:1 contrast, catastrophic AA
          fail. Lock the bg + hover bg + focus ring to the literal light-mode
          espresso hex so the CTA stays dark in both modes.
          WebAIM contrast: #FFFFFF on #3A2518 = 14.34:1 (passes AAA).
        */}
        <a
          href="/style-quiz"
          className="mt-2 inline-flex items-center rounded-md bg-[#3a2518] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#3a2518]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a2518] focus-visible:ring-offset-2"
        >
          Find your perfect futon
        </a>
      </div>
    </section>
  );
}
