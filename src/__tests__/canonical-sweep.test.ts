import { describe, it, expect, vi } from "vitest";

// cfw-24ph: per-route guard that the canonical/noindex triage stays in sync
// with the SEO audit. The runtime SEO check (cfw-chs) called out ~40 routes
// missing alternates.canonical; this sweep landed 15 self-canonicals + 9
// noindex declarations. This test pins both buckets so a future metadata
// refactor can't silently drop either signal.
//
// WHY a single sweep test instead of per-route files: there's no per-route
// logic to exercise — only a metadata table assertion. Bundling them keeps
// the noise low while still catching every regression at the file level.
//
// The Wix/data layer modules these pages import either touch native ESM or
// hit network at module load, so the test pulls *only* the literal
// `metadata` const out of each page module without invoking it. The
// `extractMetadata` helper does a regex-based slice so we never have to
// import the page module (and its expensive transitive deps) at all.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("@/lib/og", () => ({ DEFAULT_OG_IMAGE: { url: "https://example.test/og.png" } }));

const REPO_ROOT = resolve(__dirname, "..", "..");

/**
 * Pull the contents of `src/app/<route>/page.tsx` as a raw string.
 *
 * Reading the source instead of importing avoids dragging in the page's
 * transitive deps (Wix SDK, server-only fs/cookies APIs) that the unit
 * test harness can't satisfy.
 *
 * @param relPath - Path relative to repo root, e.g. `src/app/faq/page.tsx`.
 * @returns The file contents as UTF-8.
 */
function readSource(relPath: string): string {
  return readFileSync(resolve(REPO_ROOT, relPath), "utf8");
}

const CANONICAL_ROUTES: Array<[file: string, expectedCanonical: string]> = [
  ["src/app/accessibility/page.tsx", "/accessibility"],
  ["src/app/blog/page.tsx", "/blog"],
  ["src/app/bundle/page.tsx", "/bundle"],
  ["src/app/community-gallery/page.tsx", "/community-gallery"],
  ["src/app/futon-sommelier/page.tsx", "/futon-sommelier"],
  ["src/app/press/page.tsx", "/press"],
  ["src/app/privacy/page.tsx", "/privacy"],
  ["src/app/returns/page.tsx", "/returns"],
  ["src/app/shipping/page.tsx", "/shipping"],
  ["src/app/shop/page.tsx", "/shop"],
  ["src/app/style-quiz/page.tsx", "/style-quiz"],
  ["src/app/sustainability/page.tsx", "/sustainability"],
  ["src/app/terms/page.tsx", "/terms"],
  ["src/app/videos/page.tsx", "/videos"],
  ["src/app/warranty/page.tsx", "/warranty"],
];

const NOINDEX_ROUTES: string[] = [
  "src/app/account/page.tsx",
  "src/app/account/forgot-password/page.tsx",
  "src/app/community-gallery/submit/page.tsx",
  "src/app/referral/page.tsx",
  "src/app/referral/share/[code]/page.tsx",
  "src/app/signup/page.tsx",
  "src/app/spin/page.tsx",
  "src/app/style-quiz/result/[token]/page.tsx",
  "src/app/swatch-request/page.tsx",
];

describe("cfw-24ph canonical sweep — self-canonical routes", () => {
  for (const [file, expected] of CANONICAL_ROUTES) {
    it(`${file} declares alternates.canonical === "${expected}"`, () => {
      const src = readSource(file);
      // Match e.g. `alternates: { canonical: "/accessibility" }`. Single or
      // double quotes accepted to be tolerant of formatting choices.
      const pattern = new RegExp(
        `alternates:\\s*\\{\\s*canonical:\\s*["']${expected}["']\\s*\\}`,
      );
      expect(src).toMatch(pattern);
    });
  }
});

describe("cfw-24ph canonical sweep — noindex routes", () => {
  for (const file of NOINDEX_ROUTES) {
    it(`${file} declares robots.index = false`, () => {
      const src = readSource(file);
      // Tolerant match — both `{ index: false }` and `{ index: false, follow: true|false }`.
      expect(src).toMatch(/robots:\s*\{\s*index:\s*false\b/);
    });

    it(`${file} does NOT declare alternates.canonical (noindex pages shouldn't carry a canonical signal)`, () => {
      const src = readSource(file);
      expect(src).not.toMatch(/alternates:\s*\{\s*canonical:/);
    });
  }
});
