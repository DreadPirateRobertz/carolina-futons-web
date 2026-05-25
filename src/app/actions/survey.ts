"use server";

import { getMemberSession } from "@/lib/auth/member";
import { logError } from "@/lib/observability/log";
import type { SurveyActionState } from "@/app/survey/survey-state";

const FETCH_TIMEOUT_MS = 8_000;
const GENERIC_ERROR = "Couldn't save your response — please try again shortly.";
// cf-y2wg: distinct from GENERIC_ERROR because anonymous-no-session is
// a recoverable user-action ("sign in"), not a "try again shortly"
// transient backend failure. Different copy avoids retry-loop UX.
const NO_SESSION_ERROR =
  "Please sign in to share your feedback — your response is tied to your order.";

export async function submitSurvey(
  _prev: SurveyActionState,
  formData: FormData,
): Promise<SurveyActionState> {
  const score = parseInt(formData.get("score") as string, 10);
  const comments = ((formData.get("comments") as string) ?? "").trim();
  const orderId = ((formData.get("orderId") as string) ?? "").trim();

  if (!Number.isInteger(score) || score < 0 || score > 10) {
    return { status: "error", error: "Please choose a score from 0 to 10." };
  }

  const base = process.env.WIX_VELO_SITE_URL;
  if (!base) {
    logError("survey", "WIX_VELO_SITE_URL not set");
    return { status: "error", error: GENERIC_ERROR };
  }

  // cf-y2wg: Velo's post_submitSurvey requires SiteMember context
  // (currentMember.getMember() must resolve to an _id). Short-circuit
  // here on missing session so the user gets actionable copy instead
  // of the generic "try again shortly" toast they used to see while
  // the backend silently 401'd every submission.
  const session = await getMemberSession();
  if (!session) {
    return { status: "error", error: NO_SESSION_ERROR };
  }

  try {
    const res = await fetch(
      `${base.replace(/\/$/, "")}/_functions/submitSurvey`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ score, comments, orderId }),
        cache: "no-store",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) {
      logError("survey", "Velo responded with non-2xx", res.status);
      return { status: "error", error: GENERIC_ERROR };
    }
    return { status: "success" };
  } catch (err) {
    logError("survey", "fetch failed", err);
    return { status: "error", error: GENERIC_ERROR };
  }
}
