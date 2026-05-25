"use client";

// cf-lmix: client-side consent state hook.
//
// Pixel components (GA4Tag / MetaPixel / PinterestTag / TikTokPixel) call
// this to gate script injection on the user's stored consent choice. The
// hook is the single read path so any future change to the cookie format
// (e.g. granular JSON from cf-yt6r) is handled here only.
//
// subscribe() listens for the CONSENT_CHANGED_EVENT custom event which
// ConsentBanner dispatches after the user makes a choice on the current
// page load. This triggers a synchronous re-render so pixels bootstrap
// on the same page without requiring a full reload.
//
// For returning users whose stored cookie is "granted", getClientSnapshot()
// returns "granted" on hydration — React detects the mismatch with the
// server snapshot ("unknown") and schedules a re-render, injecting the pixel
// scripts without a full page reload.

import { useSyncExternalStore } from "react";

import {
  CONSENT_COOKIE_NAME,
  isConsentChoice,
  isConsentGrantMap,
  type ConsentChoice,
} from "@/lib/consent/consent-state";

export const CONSENT_CHANGED_EVENT = "cf:consent-changed";

function readChoiceFromCookie(): ConsentChoice {
  if (typeof document === "undefined") return "unknown";
  for (const entry of document.cookie.split(";")) {
    const [name, ...rest] = entry.trim().split("=");
    if (name?.trim() !== CONSENT_COOKIE_NAME) continue;
    let raw: string;
    try {
      raw = decodeURIComponent(rest.join("="));
    } catch {
      raw = rest.join("=");
    }
    if (isConsentChoice(raw)) return raw;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (isConsentGrantMap(parsed)) return "granted";
    } catch {
      // fall through
    }
    return "unknown";
  }
  return "unknown";
}

function subscribe(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CONSENT_CHANGED_EVENT, onStoreChange);
  return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onStoreChange);
}

export function useConsentState(): ConsentChoice {
  return useSyncExternalStore(
    subscribe,
    readChoiceFromCookie,
    () => "unknown" as const,
  );
}
