import "server-only";

import { unstable_cache } from "next/cache";

import { logError } from "@/lib/observability/log";
import { QA_INSERT_FAILED, QA_LIST_FAILED } from "@/lib/observability/errorIds";
import { getWixClient } from "@/lib/wix-client";
import type { QaItem } from "@/lib/qa/qa-schema";
import { optionalEnv } from "@/lib/env";

export const PRODUCT_QA_CACHE_TAG = "product-qa";

// Returns the full revalidateTag set for a product's Q&A cache:
//   [slug-specific tag, global product-qa tag]
// Centralised here so qa-actions.ts + api/product-qa/route.ts stay in sync.
export function getQaCacheTags(productSlug: string): [string, string] {
  return [`product-qa:${productSlug}`, PRODUCT_QA_CACHE_TAG];
}

// cf-yf2r: ProductQandA collection does not exist in Wix CMS.
// Route reads through the Velo /_functions/productQA HTTP endpoint which
// reads from ProductQuestions (the live collection). productSlug is passed
// as productId — the Velo collection stores whatever the caller passes, so
// slug-keyed queries work as long as submissions also use slug as the key.
const VELO_QA_PATH = "/_functions/productQA";

type VeloQuestion = {
  _id?: string;
  question?: string;
  answer?: string;
  memberName?: string;
  answeredBy?: string;
  answeredAt?: string;
  helpfulVotes?: number;
  status?: string;
  createdDate?: string;
};

type VeloQaResponse = {
  questions?: VeloQuestion[];
};

function veloBase(): string {
  return optionalEnv("WIX_VELO_SITE_URL").replace(/\/$/, "");
}

export async function listProductQa(productSlug: string): Promise<QaItem[]> {
  const cached = unstable_cache(
    async () => {
      try {
        const url = `${veloBase()}${VELO_QA_PATH}?productId=${encodeURIComponent(productSlug)}&pageSize=50`;
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) {
          const body = await res.text().catch(() => "");
          throw new Error(`productQA: HTTP ${res.status}: ${body}`);
        }
        const data = (await res.json()) as VeloQaResponse;
        // Velo endpoint sorts by helpfulVotes descending; sort here defensively
        // in case the endpoint contract changes.
        return (data.questions ?? [])
          .map((q): QaItem => ({
            _id: q._id ?? "",
            productSlug,
            question: q.question ?? "",
            askedBy: q.memberName ?? "Anonymous",
            askedAt: q.createdDate ?? "",
            answer: q.answer,
            answeredBy: q.answeredBy,
            answeredAt: q.answeredAt,
            helpfulCount: q.helpfulVotes ?? 0,
            // Velo filters answeredOnly:true; default to "pending" for safety.
            status: (q.status as QaItem["status"]) ?? "pending",
          }))
          .sort((a, b) => b.helpfulCount - a.helpfulCount);
      } catch (err) {
        logError("product-qa", QA_LIST_FAILED, err);
        throw err;
      }
    },
    [`product-qa:${productSlug}-v2`], // -v2: rewired from ProductQandA → Velo endpoint
    { revalidate: 300, tags: getQaCacheTags(productSlug) },
  );
  return cached();
}

// cf-yf2r: insertProductQuestion still targets the legacy ProductQandA path.
// This is a separate tracked defect — the write path does not cause visible
// PDP errors (failures are caught in qa-actions.ts and shown as a form
// transport error). Fix tracked in the cf-yf2r follow-up or a dedicated bead.
export async function insertProductQuestion(args: {
  productSlug: string;
  question: string;
  askedBy: string;
  askedAt: string;
}): Promise<void> {
  const client = getWixClient();
  try {
    await client.items.save("ProductQandA", {
      productSlug: args.productSlug,
      question: args.question,
      askedBy: args.askedBy,
      askedAt: args.askedAt,
      helpfulCount: 0,
      status: "pending",
    } as Parameters<typeof client.items.save>[1]);
  } catch (err) {
    logError("product-qa", QA_INSERT_FAILED, err);
    throw err;
  }
}
