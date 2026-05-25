"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

// cf-k2zm — defensive image-fallback for broken Wix CDN responses.
//
// Wix's openresty CDN returns 403 on a chunk of `e04e89_*`-prefixed product
// image URLs (26/44 broken on /shop/futon-frames as of 2026-05-24). Rather
// than maintaining a brittle URL prefix allow/deny list — which would drift
// the moment Wix re-issues a different prefix range — we catch the onError
// event at render time and swap in a branded placeholder. The user sees a
// sensible card instead of the chrome's broken-image icon, and the affected
// URL set adjusts itself transparently as Wix's CDN state shifts.
//
// `/design/animals/bears.jpg` is part of the existing brand asset set —
// neutral, on-brand, and already in the public/ tree so no new asset has
// to ship. Surfaces that want a different placeholder pass `fallbackSrc`.
const DEFAULT_FALLBACK_SRC = "/design/animals/bears.jpg";

export type ProductCardImageProps = Omit<ImageProps, "onError"> & {
  /**
   * Override the default brand-placeholder asset. Useful for variant surfaces
   * (e.g. a category that wants a different animal photo) and for tests that
   * want to exercise the swap with a deterministic URL.
   */
  fallbackSrc?: string;
};

/**
 * Drop-in replacement for `next/image` that swaps to a branded placeholder
 * when the upstream image errors.
 *
 * Returns a `next/image` element rendering `src` on first paint; if the
 * browser fires an `error` event on that load (404, 403, network failure,
 * decode error, …), the component re-renders with `fallbackSrc` instead.
 * The swap marks the element with `data-image-fallback="true"` so QA and
 * analytics can spot fallback rates without parsing URLs. All other
 * `ImageProps` (`fill`, `sizes`, `priority`, `className`, `loading`, …)
 * pass through unchanged; only `onError` is reserved by the wrapper.
 *
 * @param src - Upstream image URL (typically a Wix CDN URL on this site).
 * @param fallbackSrc - Placeholder shown after `src` errors. Defaults to
 *   `/design/animals/bears.jpg` — an existing brand asset, so no new bytes
 *   ship per use.
 * @param alt - Forwarded to `next/image`; required for a11y on both the
 *   primary and fallback states.
 * @returns A `next/image` element wired with the error-swap behavior.
 *
 * WHY: Wix's openresty CDN returns 403 on a moving subset of `e04e89_*`-
 * prefixed product image URLs (26/44 broken on /shop/futon-frames as of
 * cf-k2zm filing, 2026-05-24). A static URL allow/deny list would drift
 * the moment Wix re-issues a different prefix range; catching `onError`
 * at render time lets the affected URL set adjust itself transparently.
 *
 * WHY (no-flip-flop guard): once we've swapped to the fallback we STAY
 * there. A second `onError` (the fallback itself failing) is gated by an
 * `if (!failed)` check inside the handler, otherwise the component would
 * ping-pong between the broken source and the placeholder forever.
 */
export function ProductCardImage({
  src,
  fallbackSrc = DEFAULT_FALLBACK_SRC,
  alt,
  ...rest
}: ProductCardImageProps) {
  const [failed, setFailed] = useState(false);
  const finalSrc = failed ? fallbackSrc : src;

  return (
    <Image
      {...rest}
      src={finalSrc}
      alt={alt}
      data-image-fallback={failed ? "true" : undefined}
      onError={() => {
        if (!failed) setFailed(true);
      }}
    />
  );
}
