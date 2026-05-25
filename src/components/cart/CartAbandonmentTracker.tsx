"use client";

import { useEffect, useRef } from "react";
import { useCart } from "@/components/cart/CartProvider";

// Fires a cart-recovery email trigger when the user leaves with a non-empty
// cart. Uses fetch+keepalive so the request survives navigation. Dedup is
// keyed by a hash of the current cart contents and persisted in
// sessionStorage so the trigger fires at most once per (cart-contents,
// browser-session) pair. Pre-fix dedup was an in-memory ref that reset on
// every hard navigation, allowing duplicate trigger fires when the user
// navigates between pages with the same cart.
const SESSION_KEY = "cfw-cart-recovery-sent";

function hashLines(
  lines: ReadonlyArray<{ productId: string; quantity: number }>,
): string {
  // Stable order-independent hash. Sort by productId so [A, B] and [B, A]
  // produce the same key. Quantity changes count as a new cart state so
  // refilling after a send fires a fresh recovery.
  return lines
    .map((l) => `${l.productId}:${l.quantity}`)
    .sort()
    .join("|");
}

function readSentHash(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(SESSION_KEY);
  } catch {
    // SecurityError (some embedded contexts), QuotaExceededError, etc.
    return null;
  }
}

function writeSentHash(hash: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_KEY, hash);
  } catch {
    // Silently degrade — dedup is best-effort; never block the trigger.
  }
}

export function CartAbandonmentTracker() {
  const { state } = useCart();
  const linesRef = useRef(state.lines);

  useEffect(() => {
    linesRef.current = state.lines;
  }, [state.lines]);

  useEffect(() => {
    function fireRecovery() {
      const lines = linesRef.current;
      if (lines.length === 0) return;
      const currentHash = hashLines(lines);
      if (currentHash === readSentHash()) return;
      writeSentHash(currentHash);
      fetch("/api/email/trigger", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "cart-recovery",
          items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        }),
        keepalive: true,
      }).catch(() => undefined);
    }

    function onVisibilityChange() {
      if (document.visibilityState === "hidden") fireRecovery();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", fireRecovery);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", fireRecovery);
    };
  }, []);

  return null;
}
