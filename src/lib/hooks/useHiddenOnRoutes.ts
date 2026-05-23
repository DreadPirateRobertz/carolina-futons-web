"use client";

// cf-lsv4: Path-aware overlay-suppression hook.
//
// Why this exists:
//   cf-369 added a one-line `pathname === "/compare" → return null` guard
//   inside CompareBar so the floating "Compare" CTA wouldn't cover the
//   comparison table the user was already looking at. The same problem still
//   applied to four other globally-mounted overlays — SaleLightbox,
//   ConsentBanner, PwaInstallBanner, EmailCapturePopup — none of which
//   inherited the guard. Stilgar's "quick-fix overlay on /compare" complaint
//   was the symptom; the shape mismatch (one guarded, the rest not) was the
//   cause.
//
//   This hook + companion constant move the route list into one place so
//   every overlay reads from the same source of truth. New excluded routes
//   are added to OVERLAY_EXCLUDED_ROUTES; new overlays consume the hook and
//   early-return null on `true`. Future audits only have to grep call sites
//   of useHiddenOnRoutes — no more hunting for ad-hoc usePathname checks.
//
// Match semantics:
//   Exact match. /compare excludes /compare but not /compare/popular-futons,
//   because the popular-futons preset is a different page that may legitimately
//   want overlays. Add a separate entry to the constant if a prefix tree needs
//   the same gate.

import { usePathname } from "next/navigation";

/**
 * Returns `true` when the current pathname matches one of `routes` exactly.
 * Consumers (typically global overlays) early-return null on `true`.
 *
 * Pathname is matched as-is — no leading-slash normalisation, no prefix tree.
 * Pass the full route string. Returns false during early routing transitions
 * where Next.js reports a null pathname.
 */
export function useHiddenOnRoutes(routes: ReadonlyArray<string>): boolean {
  const pathname = usePathname();
  if (pathname == null) return false;
  return routes.includes(pathname);
}

/**
 * Stilgar-pinned default route set for global overlay suppression.
 *
 * `/compare`        — the comparison table IS the page; any overlay covering it
 *                      blocks the thing the user navigated for (cf-369 origin).
 * `/checkout`       — modal interruption is a known conversion killer.
 * `/cart`           — overlays compete with cart-review UI (Stilgar 2026-05-22).
 * `/design-a-room`  — consultation/scene-builder flow needs the full surface; a
 *                      modal mid-room-planning forces context loss
 *                      (Stilgar 2026-05-22).
 *
 * Final pin on /cart + /design-a-room is gated on Stilgar's Vercel-preview
 * screenshot review for this PR (cf-lsv4). New overlays should accept the
 * constant rather than passing literals so future route additions land in
 * every overlay at once.
 */
export const OVERLAY_EXCLUDED_ROUTES: ReadonlyArray<string> = [
  "/compare",
  "/checkout",
  "/cart",
  "/design-a-room",
] as const;
