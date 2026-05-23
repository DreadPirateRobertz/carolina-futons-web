import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SessionGate } from "./SessionGate";

// (member)/layout is intentionally synchronous and lightweight. The
// async session check moved into SessionGate (cfw-pe7) — see that file
// for the rationale. Keeping the layout sync means its rendering does
// not trigger the parent (root) Suspense boundary, so /dashboard/* no
// longer flashes the home-loading skeleton before the SessionGate's
// own suspension shows the dashboard skeleton from
// (member)/loading.tsx.
export const dynamic = "force-dynamic";

// cfw-9yg: dashboard sub-routes are session-gated and uninteresting to
// crawlers — explicit noindex prevents wasted crawl budget on the redirect
// to /account that bots would hit. Each child page inherits unless it
// overrides metadata itself.
//
// cfw-bgb: title.template gives every /dashboard/* tab a tab-specific
// page title composed against the brand suffix. Child pages export their
// own short `title` (e.g. "Orders") and Next composes "Orders — Carolina
// Futons" — fixes the prior gap where every dashboard tab shared the
// generic homepage <title>.
export const metadata: Metadata = {
  title: {
    template: "%s — Carolina Futons",
    default: "Dashboard — Carolina Futons",
  },
  robots: { index: false, follow: false },
};

export default function MemberLayout({ children }: { children: ReactNode }) {
  return <SessionGate>{children}</SessionGate>;
}
