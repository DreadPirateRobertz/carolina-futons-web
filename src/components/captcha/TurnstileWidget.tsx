"use client";

import { useRef, useState, useEffect } from "react";
import Script from "next/script";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        params: TurnstileRenderParams,
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

interface TurnstileRenderParams {
  sitekey: string;
  "error-callback"?: () => void;
  "expired-callback"?: () => void;
}

function DegradedUI() {
  return (
    <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">
      Security verification is temporarily unavailable. You may submit
      without completing a CAPTCHA — our team will review your request.
    </p>
  );
}

// Renders a Cloudflare Turnstile CAPTCHA widget using the imperative API so
// error-callback fires on domain-not-allowed (110200) and shows degraded UI
// instead of a silent empty widget.
//
// Turnstile injects a hidden `cf-turnstile-response` field into the enclosing
// form automatically — no JS wiring needed on submit.
export function TurnstileWidget() {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    return () => {
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, []);

  if (!SITE_KEY) {
    if (process.env.NODE_ENV === "production") {
      return <DegradedUI />;
    }
    return null;
  }

  if (failed) {
    return <DegradedUI />;
  }

  function handleScriptLoad() {
    if (!containerRef.current) return;
    if (!window.turnstile) {
      setFailed(true);
      return;
    }
    // Guard against StrictMode / double-invoke re-renders.
    if (widgetIdRef.current) return;
    try {
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY!,
        "error-callback": () => setFailed(true),
      });
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js"
        strategy="lazyOnload"
        onLoad={handleScriptLoad}
        onError={() => setFailed(true)}
      />
      <div ref={containerRef} />
    </>
  );
}
