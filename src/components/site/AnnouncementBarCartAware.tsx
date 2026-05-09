"use client";

import { useEffect, useState } from "react";

import { useCart } from "@/components/cart/CartProvider";
import { AnnouncementBar } from "@/components/site/AnnouncementBar";
import { formatCents } from "@/lib/cart/cart-state";

export const FREE_DELIVERY_THRESHOLD_CENTS = 150_000;

const STATIC_PROMPT = `Free white-glove delivery on orders over ${formatCents(
  FREE_DELIVERY_THRESHOLD_CENTS,
)}`;
const QUALIFIED = "You qualify for free white-glove delivery! 🎉";

// Schema for one rotation slot — message text + optional CTA pair.
// Mirrors the SiteContent rows announcement.message.{1..5} (cfw-66o.7).
export type AnnouncementSlot = {
  message: string;
  ctaLabel?: string;
  ctaHref?: string;
};

// Default rotation used when SiteContent rows are missing/empty/unreachable.
// These ARE the fallbacks the cfw-66o.7 acceptance asks for — keep them in
// sync with the seed values in the SiteContent collection (cfw-66o.1).
export const DEFAULT_ROTATION_SLOTS: ReadonlyArray<AnnouncementSlot> = [
  { message: STATIC_PROMPT },
  { message: "10-year warranty on all hardwood futon frames" },
  { message: "Family-owned since 1991 · Hendersonville, NC" },
  {
    message: "Free fabric swatches — find your perfect match",
    ctaLabel: "Order free swatches",
    ctaHref: "/swatch-request",
  },
  { message: "Assembly included with every delivery" },
];

// Back-compat exports used by AnnouncementBarCartAware.test.tsx and any
// callers that still want just the message strings.
export const ROTATION_MESSAGES = DEFAULT_ROTATION_SLOTS.map(
  (s) => s.message,
) as ReadonlyArray<string>;

export const ROTATION_INTERVAL_MS = 5_000;

export function announcementMessage(subtotalCents: number): string {
  if (subtotalCents <= 0) return STATIC_PROMPT;
  if (subtotalCents >= FREE_DELIVERY_THRESHOLD_CENTS) return QUALIFIED;
  const remaining = FREE_DELIVERY_THRESHOLD_CENTS - subtotalCents;
  return `You're ${formatCents(remaining)} away from free white-glove delivery`;
}

type AnnouncementBarCartAwareProps = {
  // Server-fetched rotation slots from SiteContent (cfw-66o.7). When omitted
  // — or empty — we fall through to DEFAULT_ROTATION_SLOTS so unit tests and
  // any non-CMS render paths keep working unchanged.
  slots?: ReadonlyArray<AnnouncementSlot>;
};

export function AnnouncementBarCartAware({
  slots,
}: AnnouncementBarCartAwareProps = {}) {
  const { subtotalCents } = useCart();
  const [index, setIndex] = useState(0);

  const activeSlots =
    slots && slots.length > 0 ? slots : DEFAULT_ROTATION_SLOTS;

  // Rotate through activeSlots when the cart is empty.
  // Clears the interval immediately when the cart has items so the
  // cart-aware copy takes over without waiting for the next tick.
  // setIndex(0) on cart-fill is intentional — bounded by subtotalCents
  // 0→positive transition, not a cascading-render hazard.
  useEffect(() => {
    if (subtotalCents > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- bounded reset on cart fill
      setIndex(0);
      return;
    }
    const id = setInterval(
      () => setIndex((i) => (i + 1) % activeSlots.length),
      ROTATION_INTERVAL_MS,
    );
    return () => clearInterval(id);
  }, [subtotalCents, activeSlots.length]);

  const isRotating = subtotalCents <= 0;
  // Guard against index drift if `slots` shrinks between renders.
  const safeIndex = Math.min(index, activeSlots.length - 1);
  const slot = activeSlots[safeIndex];
  const message = isRotating ? slot.message : announcementMessage(subtotalCents);
  const cta =
    isRotating && slot.ctaLabel && slot.ctaHref
      ? { ctaLabel: slot.ctaLabel, ctaHref: slot.ctaHref }
      : undefined;

  return <AnnouncementBar message={message} {...cta} />;
}
