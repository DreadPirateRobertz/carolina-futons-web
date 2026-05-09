import "server-only";

import { unstable_cache } from "next/cache";

import { listCollectionItems, type WixDataItem } from "@/lib/wix/data";
import { logWixFailure } from "@/lib/wix/errors";

// cfw-66o.7 (cfw-2ks): SiteContent CMS reader.
//
// Brenda edits string copy in the Wix CMS `SiteContent` collection (rows
// keyed by a stable string like `announcement.message.1`). Every reader
// call returns the live value if present, otherwise the developer-supplied
// fallback — so a missing row, an empty string, or a Wix outage all degrade
// gracefully to whatever the component shipped with.
//
// Caching: the full collection is read once and cached. The `revalidate`
// webhook (src/app/api/revalidate/route.ts) fires
// `revalidateTag('wix:collection:SiteContent')` on every CMS save, so the
// next request after Brenda's edit gets fresh values within ~60s. We also
// register the spec'd `site-content` tag for forward compatibility with
// callers that want to invalidate by domain.
//
// This is the minimal reader needed for the AnnouncementBar refactor; the
// full unioned `SiteContentKey` set lands with cfw-66o.2 (cfw-o7v) once the
// collection schema is provisioned in cfw-66o.1.

const SITE_CONTENT_COLLECTION_ID = "SiteContent";
const SITE_CONTENT_FETCH_LIMIT = 200;
const REVALIDATE_SECONDS = 300;

type SiteContentRow = WixDataItem & {
  key?: unknown;
  value?: unknown;
};

function isUsableValue(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

const loadSiteContent = unstable_cache(
  async (): Promise<ReadonlyMap<string, string>> => {
    try {
      const rows = await listCollectionItems<SiteContentRow>(
        SITE_CONTENT_COLLECTION_ID,
        SITE_CONTENT_FETCH_LIMIT,
      );
      const map = new Map<string, string>();
      for (const row of rows) {
        if (typeof row.key === "string" && isUsableValue(row.value)) {
          map.set(row.key, row.value);
        }
      }
      return map;
    } catch (err) {
      await logWixFailure("loadSiteContent", "listCollectionItems", err);
      return new Map();
    }
  },
  ["site-content"],
  {
    revalidate: REVALIDATE_SECONDS,
    tags: ["site-content", `wix:collection:${SITE_CONTENT_COLLECTION_ID}`],
  },
);

export async function getSiteContent(
  key: string,
  fallback: string,
): Promise<string> {
  const map = await loadSiteContent();
  const live = map.get(key);
  return isUsableValue(live) ? live : fallback;
}

// Convenience helper: fetch many keys in one cache hit. Order of returned
// values mirrors the input keys array so callers can destructure positionally.
export async function getSiteContentMany(
  entries: ReadonlyArray<{ key: string; fallback: string }>,
): Promise<string[]> {
  const map = await loadSiteContent();
  return entries.map(({ key, fallback }) => {
    const live = map.get(key);
    return isUsableValue(live) ? live : fallback;
  });
}
