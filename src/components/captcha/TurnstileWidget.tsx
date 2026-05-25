"use client";

import { useRef, useState, useCallback } from "react";
import Script from "next/script";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        params: Record<string, unknown>,
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

// Renders a Cloudflare Turnstile CAPTCHA widget using the imperative API so
// error-callback fires on domain-not-allowed (110200) and shows degraded UI
// instead of a silent empty widget.
//
// Turnstile injects a hidden `cf-turnstile-response` field into the enclosing
// form automatically — no JS wiring needed on submit.
export function TurnstileWidget() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  const handleScriptLoad = useCallback(() => {
    if (!containerRef.current || !window.turnstile || !SITE_KEY) return;
    window.turnstile.render(containerRef.current, {
      sitekey: SITE_KEY,
      "error-callback": () => setFailed(true),
    });
  }, []);

  if (!SITE_KEY) {
    if (process.env.NODE_ENV === "production") {
      return (
        <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">
          Security verification is temporarily unavailable. You may submit
          without completing a CAPTCHA — our team will review your request.
        </p>
      );
    }
    return null;
  }

  if (failed) {
    return (
      <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">
        Security verification is temporarily unavailable. You may submit
        without completing a CAPTCHA — our team will review your request.
      </p>
    );
  }

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js"
        strategy="lazyOnload"
        onLoad={handleScriptLoad}
      />
      <div ref={containerRef} />
    </>
  );
}
