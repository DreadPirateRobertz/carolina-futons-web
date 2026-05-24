"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import {
  m,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionStyle,
} from "framer-motion";
import * as Sentry from "@sentry/nextjs";
import { GalleryZoomLightbox } from "./GalleryZoomLightbox";
import { PdpImageComparison } from "./PdpImageComparison";
import { ProductSpinViewer } from "./ProductSpinViewer";
import { logError, logWarn } from "@/lib/observability/log";
import { wixImageUrl } from "@/lib/wix/wix-image";

// cf-3qt.6.F.1 + cf-3qt.7.O.1: multi-image gallery for the PDP.
//
// - `activeUrl` lets the variant picker drive the main image (variant-with-
//   mainMedia wins over the user's thumb selection so swatch + main agree).
// - The main image gets a subtle scroll-driven zoom (1.00 → 1.05 over its
//   viewport pass). Honors prefers-reduced-motion (flat scale).
// - Thumbnail swap uses the View Transitions API (Chromium 111+, Firefox 126+,
//   Safari 18+) to morph from the clicked thumb into the main image. Browsers
//   without the API fall back to a framer opacity crossfade keyed on src.
//   prefers-reduced-motion = instant swap, no animation.
//   Firefox note: view-transition-name on dynamically-toggled inline styles
//   has an open spec question (https://github.com/w3c/csswg-drafts/issues/8319);
//   the fallback path handles any browser where startViewTransition is absent.

// Local shape — kept narrow (`finished` + `skipTransition` are the only
// members we touch). The lib.dom.d.ts ViewTransition type doesn't ship in
// every TS version we support, so this avoids the dependency.
type GalleryViewTransition = {
  readonly finished: Promise<unknown>;
  skipTransition: () => void;
};

type DocumentWithVT = Document & {
  startViewTransition?: (
    callback: () => void | Promise<void>,
  ) => GalleryViewTransition;
};

const VT_NAME = "pdp-gallery";

// 1×1 transparent PNG — safe fallback when a product image URL is broken.
// Prevents the "torn image" icon and keeps VT transitions completing cleanly.
const FALLBACK_PRODUCT_IMG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

// cf-qnn5 Track B: classify image load failures for Sentry.
// For /_next/image URLs (same-origin): HEAD-probe the optimizer to distinguish:
//   404  → image_404         (Wix returned 404 — asset deleted/renamed in catalog)
//   5xx  → image_optimizer.source_5xx (Vercel couldn't reach Wix or transcode failed)
// Distinguishing source_5xx from transcode_fail requires server-side analysis;
// both return 5xx from the optimizer. Once cf-h345 Track 2 ships (next/image
// swap), /_next/image becomes the live path and these tags become operational.
// For direct wixstatic URLs (current m.img path): tagged image_load_error.
function captureImageError(resolvedSrc: string, originalUrl: string): void {
  let pathname: string;
  try {
    pathname = new URL(resolvedSrc).pathname;
  } catch {
    pathname = resolvedSrc;
  }

  if (pathname.startsWith("/_next/image")) {
    void fetch(resolvedSrc, { method: "HEAD" })
      .then((res) => {
        const tag =
          res.status === 404
            ? "image_404"
            : "image_optimizer.source_5xx";
        Sentry.captureMessage(`[PdpGallery] image optimizer failure: ${tag}`, {
          level: "warning",
          tags: { "image.failure": tag },
          extra: { resolvedSrc, originalUrl },
        });
      })
      .catch(() => {
        Sentry.captureMessage(
          "[PdpGallery] image optimizer failure: network_error",
          {
            level: "warning",
            tags: { "image.failure": "image_optimizer.source_5xx" },
            extra: { resolvedSrc, originalUrl },
          }
        );
      });
  } else {
    Sentry.captureMessage("[PdpGallery] image load failure: image_load_error", {
      level: "warning",
      tags: { "image.failure": "image_load_error" },
      extra: { resolvedSrc, originalUrl },
    });
  }
}

export type GalleryImage = {
  url: string;
  alt?: string;
};

export type PdpGalleryProps = {
  images: ReadonlyArray<GalleryImage>;
  productName: string;
  activeUrl?: string;
  /**
   * cf-pdp-g2.fu2 (blaidd parity-audit note): the alt text to apply when
   * `activeUrl` drives a synthetic main image that isn't in `images[]`.
   * Screen readers need the variant-specific description (e.g. "Kingston
   * Futon — Color: Bryan Charcoal") instead of the product-level default.
   * Caller passes the variant label composed from the current selection;
   * if omitted, the gallery falls back to `productName` so the image is
   * never alt-less.
   */
  activeAlt?: string;
  // cfw-x3w: when 12+ spin frames are detected (extractSpinFrames upstream),
  // render a "View 360°" toggle that swaps the main image for ProductSpinViewer.
  // When undefined or empty, the gallery falls back to its static behavior.
  spinImages?: ReadonlyArray<string>;
};

// Detects document.startViewTransition synchronously on both server and client.
// Kept as a named hook rather than inlined because the three snapshot constants
// (subscribeNoop, getVTClientSnapshot, getVTServerSnapshot) must be module-stable
// — inlining would require either duplicating them or defining them outside the
// component anyway, with no net reduction in lines.
const subscribeNoop = () => () => {};
const getVTClientSnapshot = () =>
  typeof (document as DocumentWithVT).startViewTransition === "function";
const getVTServerSnapshot = () => false;

function useSupportsViewTransition() {
  // useSyncExternalStore's getServerSnapshot arg makes the SSR/client
  // divergence safe: server always returns false, client corrects on hydration
  // without the mismatch warning useState+useEffect would produce.
  return useSyncExternalStore(
    subscribeNoop,
    getVTClientSnapshot,
    getVTServerSnapshot,
  );
}

export function PdpGallery({ images, productName, activeUrl, activeAlt, spinImages }: PdpGalleryProps) {
  // Initialize from activeUrl so the default variant's image is shown first.
  const [selectedIndex, setSelectedIndex] = useState(() => {
    if (!activeUrl) return 0;
    const i = images.findIndex((img) => img.url === activeUrl);
    return i >= 0 ? i : 0;
  });
  // Sync selectedIndex when the variant picker changes activeUrl (new variant
  // selected). Between variant changes, user thumb-clicks win freely.
  // "Adjust state during render" pattern — avoids a double-render via useEffect.
  const [prevActiveUrl, setPrevActiveUrl] = useState(activeUrl);
  if (activeUrl !== prevActiveUrl) {
    setPrevActiveUrl(activeUrl);
    const newIdx = activeUrl ? images.findIndex((img) => img.url === activeUrl) : -1;
    if (newIdx >= 0) setSelectedIndex(newIdx);
  }
  // When non-null, the thumb at this index temporarily carries the
  // view-transition-name as the BEFORE-snapshot source. Main yields its
  // name during this window so the snapshot has no duplicate-name conflict.
  const [vtSourceIndex, setVtSourceIndex] = useState<number | null>(null);
  const activeTransition = useRef<GalleryViewTransition | null>(null);
  // Tracks URLs that failed to load. State (not DOM mutation) so React renders
  // FALLBACK_PRODUCT_IMG via the src prop and reconciliation never reverts it.
  const [brokenSrcs, setBrokenSrcs] = useState<ReadonlySet<string>>(new Set());
  const [zoomOpen, setZoomOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  // cfw-x3w: spin viewer is opt-in — default OFF so initial paint matches the
  // static gallery (preserves the LCP candidate and avoids CLS from a different
  // intrinsic size). Only available when spinImages were extracted upstream.
  const [spinOpen, setSpinOpen] = useState(false);
  const hasSpinFrames = Array.isArray(spinImages) && spinImages.length > 0;

  const reduce = useReducedMotion();
  const supportsVT = useSupportsViewTransition();

  function markBroken(url: string, context: string) {
    if (brokenSrcs.has(url)) {
      // Already marked — means the fallback data URI itself also errored
      // (e.g. CSP policy blocking data: scheme). Surface it at error level.
      logError("PdpGallery", `fallback also failed for broken src (${context})`, url);
      return;
    }
    logWarn("PdpGallery", `broken image src (${context})`, url);
    setBrokenSrcs((prev) => new Set(prev).add(url));
  }

  function resolvedSrc(url: string): string {
    return brokenSrcs.has(url) ? FALLBACK_PRODUCT_IMG : url;
  }

  if (images.length === 0) {
    return (
      <div
        data-testid="pdp-gallery-empty"
        className="aspect-square w-full rounded-lg bg-cf-sand"
      />
    );
  }

  const index = Math.min(selectedIndex, images.length - 1);
  // cf-pdp-g2: if the variant-resolved activeUrl exists but isn't in the
  // gallery (e.g. Wix catalogs that attach swatch media at the variant
  // level, not the choice level, and buildGallery didn't fold it in),
  // render activeUrl directly as the main image. Without this, variant
  // selection appears to do nothing — the main image silently sticks on
  // images[0]. The thumb strip still reflects `images[]` as-is; only the
  // hero image and zoom target follow activeUrl.
  const activeUrlInImages =
    activeUrl !== undefined &&
    images.some((img) => img.url === activeUrl);
  const active =
    activeUrl && !activeUrlInImages
      ? { url: activeUrl, alt: activeAlt ?? productName }
      : images[index];

  const swap = (next: number) => {
    if (next === index) return;
    if (!supportsVT || reduce) {
      // Reduced-motion or unsupported browser: instant swap, no animation
      // beyond what the framer-crossfade path provides on key change.
      setSelectedIndex(next);
      return;
    }

    // Rapid-click cancellation: ViewTransition.skipTransition() jumps the
    // in-flight morph to its AFTER state instantly so the next transition
    // can start without queueing/lag.
    activeTransition.current?.skipTransition();

    // Phase 1 (synchronous): give the clicked thumb the view-transition-name
    // and pull it off main. Browser's BEFORE snapshot captures thumb-as-source.
    // NOTE: benchmark before removing this flushSync — the forced sync re-render
    // is necessary for the BEFORE snapshot to see the name on the thumb before
    // startViewTransition captures it. Removing it causes the name to be absent
    // in the BEFORE snapshot on slower devices, breaking the morph.
    flushSync(() => setVtSourceIndex(next));

    // Phase 2 (inside transition callback): swap selectedIndex and clear the
    // source. AFTER snapshot has main-as-target (with the new src) — browser
    // morphs from thumb position → main position.
    const t = (document as DocumentWithVT).startViewTransition!(() => {
      flushSync(() => {
        setSelectedIndex(next);
        setVtSourceIndex(null);
      });
    });
    activeTransition.current = t;
    // `.finished` rejects when the animation is cancelled (rapid click →
    // skipTransition) or when the browser aborts mid-morph. Swallowing the
    // rejection with a bare `.finally` would surface as an unhandled promise
    // rejection in devtools and Sentry. `.catch` logs a breadcrumb (console
    // only — the morph is UX polish, not a user-visible error), and the
    // chained `.finally` still runs so the ref cleanup is unconditional.
    void t.finished
      .catch((err: unknown) => {
        console.warn("[pdp-gallery] view-transition did not finish", err);
      })
      .finally(() => {
        if (activeTransition.current === t) activeTransition.current = null;
      });
  };

  const handleKey = (event: React.KeyboardEvent) => {
    if (images.length <= 1) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      swap((index + 1) % images.length);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      swap((index - 1 + images.length) % images.length);
    }
  };

  // Framer crossfade is the fallback for browsers without the View Transitions
  // API. When VT is supported, the browser handles the morph natively — running
  // an additional framer crossfade on top would double-animate.
  const useFramerCrossfade = !supportsVT && !reduce;

  return (
    <div data-slot="pdp-gallery" className="space-y-3">
      {spinOpen && hasSpinFrames ? (
        <ProductSpinViewer spinImages={[...spinImages!]} productName={productName} />
      ) : compareOpen && images.length >= 2 ? (
        <PdpImageComparison
          before={{ url: resolvedSrc(images[0]!.url), alt: images[0]!.alt }}
          after={{ url: resolvedSrc(images[1]!.url), alt: images[1]!.alt }}
          productName={productName}
          onClose={() => setCompareOpen(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setZoomOpen(true)}
          aria-label={`View ${productName} full size`}
          data-testid="pdp-main-image-zoom-trigger"
          className="block w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-espresso focus-visible:ring-offset-2"
        >
          <ZoomMainImage
            src={resolvedSrc(active.url)}
            alt={active.alt ?? productName}
            crossfadeKey={index}
            carryVTName={vtSourceIndex === null}
            useFramerCrossfade={useFramerCrossfade}
            onImgError={() => markBroken(active.url, "main")}
          />
        </button>
      )}
      <GalleryZoomLightbox
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        // cf-pdp-g3: when the variant-resolved activeUrl isn't in `images`,
        // the main image renders that URL directly (cf-pdp-g2). The zoom
        // lightbox MUST receive the same synthetic image at the front of
        // its list with initialIndex=0 — otherwise opening zoom on a
        // variant-only product silently zoomed into images[0] (the wrong
        // product photo) while the gallery showed the correct one.
        images={(activeUrl && !activeUrlInImages
          ? [{ url: activeUrl, alt: activeAlt ?? productName }, ...images]
          : images
        ).map((img) => ({
          url: resolvedSrc(img.url),
          alt: img.alt,
        }))}
        initialIndex={activeUrl && !activeUrlInImages ? 0 : index}
        productName={productName}
      />
      {images.length > 1 ? (
        <>
          {/* cf-07e3: tablist scrolls horizontally on mobile. Compare/360° buttons
              live OUTSIDE the scroll container so they're always in-viewport. */}
          <div
            role="tablist"
            aria-label={`${productName} image gallery`}
            onKeyDown={handleKey}
            className="flex items-center gap-2 overflow-x-auto"
            tabIndex={0}
          >
            {images.map((img, i) => {
              const selected = i === index;
              const isVTSource = vtSourceIndex === i;
              return (
                <button
                  key={`${img.url}-${i}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Image ${i + 1} of ${images.length}${img.alt ? `: ${img.alt}` : ""}`}
                  onClick={() => swap(i)}
                  style={isVTSource ? { viewTransitionName: VT_NAME } : undefined}
                  className={
                    "h-16 w-16 shrink-0 overflow-hidden rounded border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-espresso focus-visible:ring-offset-2 " +
                    (selected
                      ? "border-cf-espresso ring-1 ring-cf-espresso"
                      : "border-cf-sand hover:border-cf-espresso/40")
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={wixImageUrl(resolvedSrc(img.url), 64, 64)}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover"
                    onError={() => markBroken(img.url, `thumb ${i}`)}
                  />
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              aria-pressed={compareOpen}
              aria-label="Compare two angles"
              data-testid="pdp-compare-toggle"
              onClick={() => setCompareOpen((v) => !v)}
              className={
                "shrink-0 rounded border px-2 py-1 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-espresso focus-visible:ring-offset-2 " +
                (compareOpen
                  ? "border-cf-espresso bg-cf-espresso text-white"
                  : "border-cf-sand text-cf-muted hover:border-cf-espresso/40")
              }
            >
              Compare
            </button>
            {hasSpinFrames ? (
              <button
                type="button"
                aria-pressed={spinOpen}
                aria-label={spinOpen ? "Show photo gallery" : "View 360° spin"}
                data-testid="pdp-spin-toggle"
                onClick={() => {
                  setSpinOpen((v) => !v);
                  // Mutually exclusive with compare; opening one closes the other.
                  if (!spinOpen) setCompareOpen(false);
                }}
                className={
                  "shrink-0 rounded border px-2 py-1 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-espresso focus-visible:ring-offset-2 " +
                  (spinOpen
                    ? "border-cf-espresso bg-cf-espresso text-white"
                    : "border-cf-sand text-cf-muted hover:border-cf-espresso/40")
                }
              >
                {spinOpen ? "Photos" : "360°"}
              </button>
            ) : null}
          </div>
        </>
      ) : hasSpinFrames ? (
        // Single-image gallery still gets the spin toggle when frames exist.
        <div className="flex">
          <button
            type="button"
            aria-pressed={spinOpen}
            aria-label={spinOpen ? "Show photo gallery" : "View 360° spin"}
            data-testid="pdp-spin-toggle"
            onClick={() => setSpinOpen((v) => !v)}
            className={
              "ml-auto shrink-0 rounded border px-2 py-1 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-espresso focus-visible:ring-offset-2 " +
              (spinOpen
                ? "border-cf-espresso bg-cf-espresso text-white"
                : "border-cf-sand text-cf-muted hover:border-cf-espresso/40")
            }
          >
            {spinOpen ? "Photos" : "360°"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

// Subcomponent so the useScroll hook is only created when the gallery has at
// least one image — the empty-state early return above would otherwise hand
// useScroll an unhydrated ref and trigger a hydration error in tests.
function ZoomMainImage({
  src,
  alt,
  crossfadeKey,
  carryVTName,
  useFramerCrossfade,
  onImgError,
}: {
  src: string;
  alt: string;
  crossfadeKey: number;
  carryVTName: boolean;
  useFramerCrossfade: boolean;
  onImgError: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"],
  });
  // Map scroll progress through the gallery to a tiny scale curve.
  // Range [start end → end start] = element entering bottom of viewport
  // through leaving the top. The 1.05 ceiling is deliberate — anything
  // larger compounds with Lenis's smoothed scroll velocity into perceptible
  // parallax, which is the vestibular trigger WCAG 2.3.3 (Animation from
  // Interactions, AAA) is designed to avoid.
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [1, 1.05, 1]);

  // WCAG 2.3.3: when prefers-reduced-motion is set, omit the scale style
  // entirely (no MotionValue subscription, no transform) — not just scale=1
  // — so the image is byte-for-byte static.
  const baseStyle: MotionStyle = {
    ...(reduce ? {} : { scale }),
    ...(carryVTName ? { viewTransitionName: VT_NAME } : {}),
  };

  // Only attach motion props in the crossfade path. In the VT path the
  // browser handles the morph via view-transition-name, so we don't want
  // framer also animating opacity (would double up). Spreading conditionally
  // also keeps the DOM clean — no stray initial/animate attrs in the static
  // render path.
  const crossfadeProps = useFramerCrossfade
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        transition: { duration: 0.18 },
      }
    : {};

  return (
    <div ref={containerRef} className="overflow-hidden rounded-lg">
      <m.div
        // cf-h345.t3: framer animation surface — wraps the image element.
        // Keying on the logical index (not resolved src) forces a fresh
        // mount on thumb selection for the opacity fade, while keeping the
        // element stable on error-fallback swaps so the DOM ref stays
        // valid. In the VT path the browser handles the morph via
        // view-transition-name on this wrapper (rectangle morph; same
        // visual result as morphing the img directly since the image
        // fills the wrapper).
        key={useFramerCrossfade ? crossfadeKey : "static"}
        style={baseStyle}
        {...crossfadeProps}
        className="aspect-square w-full max-h-[80vw] sm:max-h-none"
      >
        <Image
          // cf-h345.t3: next/image — Vercel image optimizer handles
          // AVIF/WebP transcoding + responsive srcset variants. Pass the
          // raw Wix URL (NOT wixImageUrl pre-resized) so Vercel can fetch
          // the original and emit device-appropriate variants. `priority`
          // sets fetchPriority=high + loading=eager + decoding=async — the
          // LCP-candidate hint triple in one prop.
          src={src}
          alt={alt}
          data-testid="pdp-main-image"
          width={1200}
          height={1200}
          priority
          sizes="(max-width: 768px) 100vw, 600px"
          onError={(e) => {
            const failedSrc = (e.currentTarget as HTMLImageElement).src;
            onImgError();
            captureImageError(failedSrc, src);
          }}
          // cfw-l0m: contain (not cover) so the whole product is visible
          // at the pre-lightbox view. Cover was cropping product photos
          // that aren't exactly square, which read as "zoomed in" before
          // the user clicked into the lightbox. Lightbox itself uses
          // object-contain too.
          className="aspect-square w-full object-contain"
        />
      </m.div>
    </div>
  );
}
