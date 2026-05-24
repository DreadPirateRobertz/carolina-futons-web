import { Skeleton } from "@/components/ui/skeleton";

// cfw-pe7: dashboard-shaped loading skeleton anchored at the (member)
// route group so it covers BOTH the SessionGate auth-await suspension
// AND any inner-page data-fetch suspensions. Before this file existed,
// the SessionGate suspension fell through to src/app/loading.tsx — the
// home-loading skeleton — flashing on every /dashboard/* path that
// blaidd's QA tour caught (the data-slot="home-loading" finding in
// crew/blaidd/qa-tour-account-2026-05-22.md §cfw-pe7).
//
// Layout mirrors DashboardShell: header (eyebrow + h1 'Welcome back…' +
// email line), 5-tab nav row (Overview / Orders / Wishlist / Profile /
// Preferences), and a 2x2 content body. (Member)/dashboard/loading.tsx
// previously held this same shape; consolidating at the route-group
// level lets one file serve every member-area page including the
// catch-all and any future tabs without per-segment duplication.
//
// The aria-busy + aria-live announce a polite loading state for
// screen-reader users; the dashboard-loading data-testid is the
// regression-test handle (cfw-pe7 acceptance: no home-loading on
// /dashboard/*).

const TAB_COUNT = 5;
const CONTENT_BLOCK_COUNT = 4;

export default function MemberLoading() {
  return (
    <main
      data-slot="dashboard-loading"
      data-testid="dashboard-loading"
      aria-busy="true"
      aria-live="polite"
      className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8"
    >
      <header className="mb-8 flex flex-col gap-2 border-b border-cf-divider pb-6">
        <Skeleton className="h-3 w-24 rounded" />
        <Skeleton className="h-8 w-72 rounded sm:h-9" />
        <Skeleton className="h-3 w-56 rounded" />
      </header>

      <nav
        data-slot="dashboard-loading-tabs"
        className="mb-8 flex flex-wrap gap-1 border-b border-cf-divider"
      >
        {Array.from({ length: TAB_COUNT }).map((_, i) => (
          <Skeleton key={i} className="mx-4 my-3 h-4 w-20 rounded" />
        ))}
      </nav>

      <section
        data-slot="dashboard-loading-body"
        className="grid gap-6 md:grid-cols-2"
      >
        {Array.from({ length: CONTENT_BLOCK_COUNT }).map((_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-lg border border-cf-divider p-6"
          >
            <Skeleton className="h-5 w-32 rounded" />
            <Skeleton className="h-3 w-full rounded" />
            <Skeleton className="h-3 w-3/4 rounded" />
            <Skeleton className="mt-3 h-9 w-32 rounded" />
          </div>
        ))}
      </section>
    </main>
  );
}
