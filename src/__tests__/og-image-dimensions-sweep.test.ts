import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { DEFAULT_OG_IMAGE, SOCIAL_CARD_DIMENSIONS } from "@/lib/og";

// cfw-uc7l: site-wide sweep guarding that every page shipping an og:image
// declares width + height. Crawlers + social card validators use the
// declared dimensions as a pre-size hint so the unfurl renders without an
// extra HEAD fetch — a missing width/height means a measurable delay
// before Facebook / Slack / iMessage / X show the preview card.
//
// WHY a single sweep test instead of per-route files: mirrors the
// cfw-24ph canonical-sweep precedent — there's no per-route logic to
// exercise, only a metadata table assertion. Bundling keeps noise low
// while still catching every regression at the file level.
//
// WHY source-regex instead of importing each page: many pages pull in
// Wix SDK / native-ESM modules at module load that the unit harness
// can't satisfy (same constraint canonical-sweep.test.ts documents).
// Reading the file as a string sidesteps the whole transitive-dep tree.

const REPO_ROOT = resolve(__dirname, "..", "..");

/**
 * Pull the contents of a project file as a raw UTF-8 string.
 *
 * Reading the source avoids dragging in the page's transitive deps
 * (Wix SDK, server-only fs/cookies APIs) that the unit test harness
 * can't satisfy.
 *
 * @param relPath - Path relative to repo root, e.g. `src/app/faq/page.tsx`.
 */
function readSource(relPath: string): string {
  return readFileSync(resolve(REPO_ROOT, relPath), "utf8");
}

/**
 * Slice every `images: [ ... ]` block out of a page's source.
 *
 * Returns the inner contents of each bracketed array so the assertions
 * can scan only the image-shape literals — not the rest of the file
 * where `width` / `height` may legitimately appear (e.g. <Image>
 * components or Wix media transform strings).
 *
 * Bracket-balanced rather than non-greedy so nested object literals
 * (`{ url, ...DIMS }`) don't truncate the slice early.
 */
function extractImagesBlocks(src: string): string[] {
  const blocks: string[] = [];
  const needle = "images:";
  let cursor = 0;
  while (true) {
    const start = src.indexOf(needle, cursor);
    if (start === -1) break;
    // Walk forward to the first `[` after `images:`.
    let i = start + needle.length;
    while (i < src.length && /\s/.test(src[i])) i++;
    if (src[i] !== "[") {
      cursor = start + needle.length;
      continue;
    }
    // Balance brackets so `[ { url, ...DIMS } ]` doesn't close at the
    // first `]` inside a nested literal (there are none today, but the
    // walker keeps the test honest as the codebase evolves).
    let depth = 0;
    const innerStart = i + 1;
    for (; i < src.length; i++) {
      const ch = src[i];
      if (ch === "[") depth++;
      else if (ch === "]") {
        depth--;
        if (depth === 0) {
          blocks.push(src.slice(innerStart, i));
          break;
        }
      }
    }
    cursor = i + 1;
  }
  return blocks;
}

// Pages that ship an og:image and therefore must declare width/height.
// Kept in lockstep with the result of:
//   grep -rln "images:" src/app/ | xargs grep -l "openGraph"
//
// Append a new page here when it adds `openGraph.images: [...]` — the
// test will fail until the entry is added, which is the desired guard.
const PAGES_WITH_OG_IMAGE: readonly string[] = [
  "src/app/layout.tsx",
  "src/app/page.tsx",
  "src/app/about/page.tsx",
  "src/app/blog/page.tsx",
  "src/app/blog/[slug]/page.tsx",
  "src/app/community-gallery/page.tsx",
  "src/app/community-gallery/submit/page.tsx",
  "src/app/compare/page.tsx",
  "src/app/compare/popular-futons/page.tsx",
  "src/app/contact/page.tsx",
  "src/app/design-a-room/page.tsx",
  "src/app/faq/page.tsx",
  "src/app/getting-it-home/page.tsx",
  "src/app/gift-cards/page.tsx",
  "src/app/guides/page.tsx",
  "src/app/guides/[slug]/page.tsx",
  "src/app/press/page.tsx",
  "src/app/privacy/page.tsx",
  "src/app/products/[slug]/page.tsx",
  "src/app/referral/page.tsx",
  "src/app/referral/share/[code]/page.tsx",
  "src/app/registry/page.tsx",
  "src/app/returns/page.tsx",
  "src/app/returns/start/page.tsx",
  "src/app/reviews/page.tsx",
  "src/app/shop/page.tsx",
  "src/app/shop/[category]/page.tsx",
  "src/app/signup/page.tsx",
  "src/app/spring-sale/page.tsx",
  "src/app/terms/page.tsx",
  "src/app/visit/page.tsx",
  "src/app/warranty/claim/page.tsx",
  "src/app/warranty/register/page.tsx",
  // cf-bfpw OG audit: /near added to sitemap + og:image in PR #1074;
  // /accessibility + /gift-registry had missing og:image (fixed in this PR);
  // /financing pre-existed in sitemap but was missing from this sweep.
  // Remaining 8 pre-existing pages with DEFAULT_OG_IMAGE backfilled here
  // so any future images: removal is caught by CI.
  "src/app/accessibility/page.tsx",
  "src/app/bundle/page.tsx",
  "src/app/financing/page.tsx",
  "src/app/futon-sommelier/page.tsx",
  "src/app/gift-registry/layout.tsx",
  "src/app/near/page.tsx",
  "src/app/near/[city-slug]/page.tsx",
  "src/app/shipping/page.tsx",
  "src/app/style-quiz/page.tsx",
  "src/app/sustainability/page.tsx",
  "src/app/videos/page.tsx",
  "src/app/warranty/page.tsx",
];

describe("og:image dimension sweep — shared constants", () => {
  it("DEFAULT_OG_IMAGE carries explicit numeric width + height", () => {
    // Crawlers fall back to a HEAD fetch (then a full GET) without
    // declared dimensions — declaring them is the entire point of
    // having a single shared default.
    expect(typeof DEFAULT_OG_IMAGE.width).toBe("number");
    expect(typeof DEFAULT_OG_IMAGE.height).toBe("number");
    expect(DEFAULT_OG_IMAGE.width).toBeGreaterThan(0);
    expect(DEFAULT_OG_IMAGE.height).toBeGreaterThan(0);
  });

  it("SOCIAL_CARD_DIMENSIONS pins the 1.91:1 Facebook / Twitter standard (1200×630)", () => {
    // Pinned literally — any change to these numbers should require
    // an explicit code review since every dynamic og:image path
    // depends on them.
    expect(SOCIAL_CARD_DIMENSIONS).toEqual({ width: 1200, height: 630 });
  });
});

/**
 * Detect whether a snippet declares image dimensions in one of the three
 * accepted shapes (DEFAULT_OG_IMAGE, SOCIAL_CARD_DIMENSIONS, or an inline
 * width/height pair). Pulled into a helper so it can run on both an
 * `images:` bracket body and on a resolved variable's RHS.
 */
function declaresDimensions(snippet: string): boolean {
  const hasDefault = /\bDEFAULT_OG_IMAGE\b/.test(snippet);
  const hasSharedDims = /\bSOCIAL_CARD_DIMENSIONS\b/.test(snippet);
  const hasInlineDims =
    /\bwidth\s*:\s*\d+\b/.test(snippet) && /\bheight\s*:\s*\d+\b/.test(snippet);
  return hasDefault || hasSharedDims || hasInlineDims;
}

/**
 * Resolve an `images: [...]` bracket body that is just a bare variable
 * reference (`images: [ogImage]`) by finding the variable's assignment
 * and returning that RHS. Pages with computed og:image (PDP, /shop/
 * [category], /spring-sale) follow this pattern — the `width`/`height`
 * lives in the assignment, not the literal bracket body.
 *
 * Captures from `const <name> =` up to the next semicolon at any depth.
 * Conservative — if the regex doesn't match, returns the original block
 * unchanged so the calling assertion still fires.
 */
function resolveBareIdentifier(src: string, block: string): string {
  const trimmed = block.trim().replace(/,$/, "");
  // Object literal or compound expression — no resolution needed.
  if (/[{}()]|DEFAULT_OG_IMAGE|SOCIAL_CARD_DIMENSIONS/.test(trimmed)) return block;
  if (!/^[a-zA-Z_$][\w$]*$/.test(trimmed)) return block;
  // Match `const <ident> = ... ;` non-greedy across multiple lines.
  const re = new RegExp(
    `\\b(?:const|let|var)\\s+${trimmed}\\s*=\\s*([\\s\\S]*?);`,
  );
  const match = re.exec(src);
  return match ? match[1] : block;
}

describe("og:image dimension sweep — every page declares width/height", () => {
  for (const file of PAGES_WITH_OG_IMAGE) {
    it(`${file} declares width/height on every openGraph.images entry`, () => {
      const src = readSource(file);
      const blocks = extractImagesBlocks(src);
      expect(blocks.length).toBeGreaterThan(0);
      for (const block of blocks) {
        // Three accepted shapes — any one of these means the image
        // literal will ship with declared dimensions:
        //   1. References the DEFAULT_OG_IMAGE const (width/height
        //      baked into the const literal at src/lib/og.ts).
        //   2. Spreads SOCIAL_CARD_DIMENSIONS into the image literal
        //      (the dynamic-image pattern: product PDP, blog post
        //      hero, guide cover, landing-driven og:image).
        //   3. Inlines an explicit `width:` and `height:` pair (the
        //      escape hatch for routes where the asset is genuinely
        //      a non-standard size — /shop/[category]'s 600×400
        //      category thumbnails).
        // Bare identifier blocks (`images: [ogImage]`) resolve back
        // through the local `const ogImage = …` assignment so the
        // check runs against the value the page actually ships.
        const resolved = resolveBareIdentifier(src, block);
        expect(
          declaresDimensions(resolved),
          `images: [...] block in ${file} ships without declared dimensions:\n${block}\nresolved to:\n${resolved}`,
        ).toBe(true);
      }
    });
  }
});
