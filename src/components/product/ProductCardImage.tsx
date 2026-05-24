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

export function ProductCardImage({
  src,
  fallbackSrc = DEFAULT_FALLBACK_SRC,
  alt,
  ...rest
}: ProductCardImageProps) {
  // Once we've swapped to the fallback we stay there: a second onError
  // (the fallback itself failing) must NOT flip us back to the original
  // broken URL, otherwise we'd ping-pong forever. The guard inside
  // onError makes the swap idempotent.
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
