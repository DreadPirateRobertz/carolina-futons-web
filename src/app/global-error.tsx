"use client";

import { useEffect } from "react";

import { logError } from "@/lib/observability/log";

// global-error.tsx catches errors thrown during root-layout rendering — the
// level above error.tsx. Must be "use client" (error boundaries require it).
// Does not have access to Tailwind-configured fonts or layout chrome since
// the root layout itself may have failed; uses system-safe styles only.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logError("global-error-boundary", "root layout render error", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          background: "#FAF6F0",
          color: "#2C2416",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100dvh",
          textAlign: "center",
          padding: "2rem",
        }}
      >
        <div style={{ maxWidth: "32rem" }}>
          <h1 style={{ fontSize: "1.875rem", fontWeight: 600, margin: 0 }}>
            Something went sideways
          </h1>
          <p
            style={{ marginTop: "1rem", opacity: 0.8, lineHeight: "1.6" }}
          >
            We hit an error loading that page. Try again in a moment, or head
            back to the shop.
          </p>
          {error.digest ? (
            <p
              style={{
                marginTop: "0.5rem",
                fontFamily: "monospace",
                fontSize: "0.75rem",
                opacity: 0.5,
              }}
            >
              Ref: {error.digest}
            </p>
          ) : null}
          <div
            style={{
              marginTop: "2rem",
              display: "flex",
              gap: "0.75rem",
              justifyContent: "center",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={reset}
              style={{
                height: "2.75rem",
                padding: "0 1.25rem",
                borderRadius: "0.375rem",
                background: "#E8845C",
                color: "#fff",
                fontWeight: 500,
                fontSize: "0.875rem",
                border: "none",
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            {/* cfw-iumu: `<a>` not `<Link>` is intentional here.
                global-error.tsx is the LAST-RESORT boundary that catches
                errors thrown during root-layout rendering. Per the file
                header, it cannot rely on app chunks because the root
                layout itself may have failed. `next/link` pulls in the
                Next router runtime — exactly the kind of dependency we
                cannot count on at this point. A bare anchor is a full
                navigation (no client routing) which is correct fallback
                semantics here. The lint rule's standard fix is wrong
                for this file. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{
                height: "2.75rem",
                padding: "0 1.25rem",
                borderRadius: "0.375rem",
                border: "1px solid #2C2416",
                color: "#2C2416",
                fontWeight: 500,
                fontSize: "0.875rem",
                display: "inline-flex",
                alignItems: "center",
                textDecoration: "none",
              }}
            >
              Back to home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
