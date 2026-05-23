import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getMemberSession } from "@/lib/auth/member";

// cfw-pe7: the (member) auth-await lives in this child Server Component
// rather than in (member)/layout.tsx itself. Reason: Next's Suspense
// boundaries are anchored at segment loading.tsx files, and a loading.tsx
// wraps the segment's *children* — not the segment's own layout. So if
// the layout is async and suspends, the fallback shown to the user is
// the PARENT segment's loading.tsx (here: src/app/loading.tsx, the
// home-loading skeleton). blaidd's QA tour caught the resulting
// `data-slot="home-loading"` flash on every /dashboard/* path.
//
// Extracting the await into a child component flips the suspension into
// the (member)/loading.tsx boundary, which renders the dashboard skeleton
// — the same shape (member)/dashboard/loading.tsx already showed for
// post-layout, intra-page suspensions.
//
// The redirect throw still propagates: redirect() throws NEXT_REDIRECT,
// Suspense doesn't catch that special signal, and Next.js handles it at
// the route boundary as a 307. So the visible behavior for anon users
// is a brief dashboard-shaped skeleton flash → 307 → /account?next=… —
// instead of home-loading → 307.

/**
 * Auth gate for the (member) route group. Resolves the member session and
 * either renders `children` (authenticated) or redirects to the cfw
 * sign-in surface with the original path preserved in `?next=`.
 *
 * @param props.children - Subtree to render when the visitor is authenticated.
 * @returns The children fragment for authenticated members. For unauthenticated
 *   visitors this never returns — `redirect()` throws NEXT_REDIRECT and
 *   Next.js turns it into a 307 at the route boundary.
 *
 * @throws NEXT_REDIRECT (via `next/navigation`'s `redirect`) for any
 *   unauthenticated visitor. Always to `/account?next=/dashboard`; the
 *   `?next=` value is hardcoded to `/dashboard` rather than the exact
 *   sub-path the visitor requested, matching the pre-refactor behavior
 *   that the cf-w5ks regression guard pins.
 */
export async function SessionGate({ children }: { children: ReactNode }) {
  const session = await getMemberSession();
  if (!session) redirect("/account?next=/dashboard");
  return <>{children}</>;
}
