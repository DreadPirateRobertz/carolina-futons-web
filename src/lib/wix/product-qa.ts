import "server-only";

import { unstable_cache } from "next/cache";

import { logError } from "@/lib/observability/log";
import { QA_INSERT_FAILED, QA_LIST_FAILED } from "@/lib/observability/errorIds";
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

// cfw-d5gg (mirrors cf-118u): write-path Velo endpoint. cf-yf2r migrated
// the read path (above) but explicitly deferred the write — leaving
// insertProductQuestion calling client.items.save("ProductQandA", …)
// which silently fails because that CMS collection doesn't exist. Every
// submission round-tripped to the form's generic transport-error toast.
// Sibling Velo write endpoint contract documented in
// docs/qa/email-triggers-e2e-2026-05-05.md:78
// (Server Action → productQA.web.js → POST /_functions/submitProductQuestion).
const VELO_QA_SUBMIT_PATH = "/_functions/submitProductQuestion";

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

// cfw-d5gg (cf-118u mirror): writes through the Velo
// /_functions/submitProductQuestion endpoint. Payload field names
// mirror the GET-side response keys so a future Velo schema change
// surfaces uniformly across read + write:
//   - productSlug  →  productId   (same convention cf-yf2r used on GET)
//   - askedBy      →  memberName  (already maskName-formatted by caller)
//   - question     →  question
// askedAt is dropped — Velo backend stamps createdDate itself; helpfulVotes
// + status are write-time defaults the Velo endpoint owns. Passing them
// from cfw would invite drift if the backend changes those defaults.
export async function insertProductQuestion(args: {
  productSlug: string;
  question: string;
  askedBy: string;
  askedAt: string;
}): Promise<void> {
  try {
    const url = `${veloBase()}${VELO_QA_SUBMIT_PATH}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        productId: args.productSlug,
        question: args.question,
        memberName: args.askedBy,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `submitProductQuestion: HTTP ${res.status}: ${body}`,
      );
    }
    // cfw-b65n pattern — Velo write endpoints return HTTP 200 with
    // `{ success: true | false }` in the body. A 200 alone is not
    // confirmation the write landed; the body MUST be inspected.
    // Without this check the form would render "Thanks — your question
    // has been submitted." even when the Velo backend rejected the
    // payload (validation, IDOR pre-check, collection-name mismatch).
    const body = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      error?: string;
    };
    if (!body.success) {
      throw new Error(
        `submitProductQuestion: Velo reported failure: ${
          body.error ?? "unknown"
        }`,
      );
    }
  } catch (err) {
    logError("product-qa", QA_INSERT_FAILED, err);
    throw err;
  }
}
