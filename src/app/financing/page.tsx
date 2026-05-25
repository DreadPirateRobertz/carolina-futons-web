import type { Metadata } from "next";

import { BUSINESS } from "@/lib/business/contact-info";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildLocalBusinessSchema, resolveSiteUrl } from "@/lib/seo/json-ld";
import { DEFAULT_OG_IMAGE } from "@/lib/og";
import { twitterFromOpenGraph } from "@/lib/seo/twitter-from-og";

const DESCRIPTION =
  "0% APR financing options for futon frames, mattresses, and Murphy beds. Pay over 4, 8, or 12 weeks through Shop Pay Installments.";

const OG = {
  type: "website" as const,
  title: "Financing — Carolina Futons",
  description: DESCRIPTION,
  images: [DEFAULT_OG_IMAGE],
};

export const metadata: Metadata = {
  title: "Financing — Carolina Futons",
  description: DESCRIPTION,
  alternates: { canonical: "/financing" },
  openGraph: OG,
  twitter: twitterFromOpenGraph(OG),
};

const FINANCING_FAQS = [
  {
    q: "Who provides the financing?",
    a: "Financing is offered through Shop Pay Installments, powered by Affirm. You select Shop Pay at checkout and choose your payment plan. Approval is subject to a soft credit check; no hard inquiry is made during the estimate step.",
  },
  {
    q: "What's the minimum order for financing?",
    a: "Shop Pay Installments are available on orders of $200 or more. Most futon frames and mattresses qualify.",
  },
  {
    q: "Do I need a Shop Pay account?",
    a: "You'll create one at checkout if you don't already have one — it only takes a moment. Shop Pay is a standard Shopify checkout accelerator; your information is handled by Shopify and Affirm, not stored on our end.",
  },
  {
    q: "Are there any fees if I pay on time?",
    a: "No. Short-term plans (4 and 8 weeks) are always 0% APR with no fees. Longer-term plans (12 weeks and beyond) may carry interest; the exact rate and total cost are shown clearly before you confirm — you'll never be surprised.",
  },
  {
    q: "Can I pay off my balance early?",
    a: "Yes. Pay off your balance at any time with no prepayment penalty.",
  },
  {
    q: "What if my application is declined?",
    a: "Approval decisions are made by Affirm, not by us. If you're declined, you can still complete your order with any other payment method. Call us if you'd like help — in some cases, a smaller initial order or a different plan length will qualify.",
  },
];

export default function FinancingPage() {
  const siteUrl = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
  const schema = buildLocalBusinessSchema(siteUrl);

  return (
    <main className="mx-auto w-full px-4 py-12 sm:px-6 sm:py-16">
      <JsonLd id="jsonld-financing-localbusiness" schema={schema} />
      <article className="mx-auto max-w-[65ch] space-y-8 font-source-sans text-cf-ink">
        <header className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-cf-cta">
            Financing
          </p>
          <h1 className="font-playfair text-4xl font-semibold tracking-tight sm:text-5xl">
            0% APR Financing
          </h1>
          <p className="text-lg leading-relaxed text-cf-muted">
            Split your purchase into interest-free payments at checkout — no
            hidden fees, no surprises.
          </p>
        </header>

        <section aria-labelledby="financing-how-it-works" className="space-y-4">
          <h2
            id="financing-how-it-works"
            className="font-playfair text-2xl font-semibold tracking-tight"
          >
            How it works
          </h2>
          <p className="leading-relaxed">
            When you check out, select{" "}
            <strong>Shop Pay</strong> as your payment method. You&apos;ll see
            available installment plans — typically 4, 8, or 12 weekly payments —
            with the total cost shown before you confirm. Short-term plans are
            always 0% APR. Longer-term plans show any applicable rate upfront so
            you can choose what works for your budget.
          </p>
          <p className="leading-relaxed">
            Financing is available on orders of $200 or more. Most futon frames,
            mattresses, and Murphy beds qualify.
          </p>
        </section>

        <section aria-labelledby="financing-example" className="space-y-4">
          <h2
            id="financing-example"
            className="font-playfair text-2xl font-semibold tracking-tight"
          >
            Example
          </h2>
          <p className="leading-relaxed">
            A $600 Kingston futon frame on a 12-week plan works out to $50/week
            — same price as paying in full, zero interest. If you&apos;d rather
            spread it over longer, longer-term Affirm plans are also available
            at checkout with rates shown before you commit.
          </p>
        </section>

        <section aria-labelledby="financing-faq" className="space-y-6">
          <h2
            id="financing-faq"
            className="font-playfair text-2xl font-semibold tracking-tight"
          >
            Common financing questions
          </h2>
          <dl className="space-y-5">
            {FINANCING_FAQS.map(({ q, a }) => (
              <div key={q} className="space-y-1">
                <dt className="font-semibold leading-snug">{q}</dt>
                <dd className="leading-relaxed text-cf-muted">{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="financing-questions" className="space-y-4">
          <h2
            id="financing-questions"
            className="font-playfair text-2xl font-semibold tracking-tight"
          >
            Still have questions?
          </h2>
          <p className="leading-relaxed">
            Call us at{" "}
            <a
              href={BUSINESS.phoneHref}
              className="text-cf-cta underline decoration-cf-cta/40 underline-offset-4 hover:decoration-cf-cta"
            >
              {BUSINESS.phone}
            </a>{" "}
            or email{" "}
            <a
              href={BUSINESS.emailHref}
              className="text-cf-cta underline decoration-cf-cta/40 underline-offset-4 hover:decoration-cf-cta"
            >
              {BUSINESS.email}
            </a>
            . We&apos;re happy to walk you through checkout or check whether a
            specific product qualifies. Also see our{" "}
            <a
              href="/shipping"
              className="text-cf-cta underline decoration-cf-cta/40 underline-offset-4 hover:decoration-cf-cta"
            >
              shipping policy
            </a>{" "}
            and{" "}
            <a
              href="/returns"
              className="text-cf-cta underline decoration-cf-cta/40 underline-offset-4 hover:decoration-cf-cta"
            >
              returns policy
            </a>
            .
          </p>
        </section>
      </article>
    </main>
  );
}
