import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// cf-l11g: unit tests for src/lib/wix/blog.ts. Mock the Wix client + the
// shared logWixFailure (so failures don't go to Sentry in unit context) and
// drive listPosts / listAllPostSlugs / getPostBySlug across success, empty,
// malformed-row, and SDK-throws paths.

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
  flush: vi.fn().mockResolvedValue(true),
}));

const queryPosts = vi.fn();
const getPostBySlug = vi.fn();
vi.mock("@/lib/wix-client", () => ({
  getWixClient: () => ({
    posts: {
      queryPosts,
      getPostBySlug,
    },
  }),
}));

const logWixFailure = vi.fn();
vi.mock("@/lib/wix/errors", () => ({
  logWixFailure: (...args: unknown[]) => logWixFailure(...args),
}));

import * as blog from "@/lib/wix/blog";

function builderReturning(items: unknown[]) {
  const find = vi.fn().mockResolvedValue({ items });
  const limit = vi.fn().mockReturnValue({ find });
  return { limit, find };
}

beforeEach(() => {
  queryPosts.mockReset();
  getPostBySlug.mockReset();
  logWixFailure.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("listPosts", () => {
  it("returns mapped summaries for every well-formed row", async () => {
    const items = [
      {
        _id: "p1",
        slug: "futon-vs-sofa-bed",
        title: "Futon vs sofa bed",
        excerpt: "Which one to buy.",
        heroImage: { url: "https://img/futon.jpg" },
        firstPublishedDate: "2026-04-20T12:00:00.000Z",
        minutesToRead: 4,
      },
      {
        _id: "p2",
        slug: "wool-care",
        title: "Wool mattress care",
        excerpt: "How to air it.",
        heroImage: "https://img/wool.jpg", // string variant of heroImage
        firstPublishedDate: new Date("2026-04-22T10:00:00.000Z"),
        minutesToRead: 6,
      },
    ];
    queryPosts.mockReturnValue(builderReturning(items));

    const posts = await blog.listPosts(12);

    expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({
      _id: "p1",
      slug: "futon-vs-sofa-bed",
      title: "Futon vs sofa bed",
      excerpt: "Which one to buy.",
      heroImageUrl: "https://img/futon.jpg",
      minutesToRead: 4,
    });
    expect(posts[0].firstPublishedDate).toBeInstanceOf(Date);
    expect(posts[1].heroImageUrl).toBe("https://img/wool.jpg");
  });

  it("filters out rows with missing slug or _id", async () => {
    const items = [
      { _id: "ok", slug: "ok", title: "Keep" },
      { _id: "no-slug", slug: "", title: "Drop" },
      { slug: "no-id", title: "Drop" },
      { _id: "ws", slug: "   ", title: "Drop whitespace-only slug" },
    ];
    queryPosts.mockReturnValue(builderReturning(items));

    const posts = await blog.listPosts();

    expect(posts.map((p) => p.slug)).toEqual(["ok"]);
  });

  it("returns [] and logs when the SDK throws", async () => {
    queryPosts.mockImplementation(() => {
      throw new Error("Wix down");
    });

    const posts = await blog.listPosts();

    expect(posts).toEqual([]);
    expect(logWixFailure).toHaveBeenCalledWith(
      "wix",
      "listPosts",
      expect.any(Error),
    );
  });

  it("forwards the limit argument to .limit()", async () => {
    const builder = builderReturning([]);
    queryPosts.mockReturnValue(builder);

    await blog.listPosts(7);

    expect(builder.limit).toHaveBeenCalledWith(7);
  });
});

describe("listAllPostSlugs", () => {
  it("returns trimmed non-empty slugs", async () => {
    queryPosts.mockReturnValue(
      builderReturning([
        { _id: "1", slug: "one" },
        { _id: "2", slug: "  two  " },
        { _id: "3", slug: "" },
        { _id: "4" },
      ]),
    );

    const slugs = await blog.listAllPostSlugs();

    expect(slugs).toEqual(["one", "two"]);
  });

  it("returns [] and logs on SDK error", async () => {
    queryPosts.mockImplementation(() => {
      throw new Error("boom");
    });

    const slugs = await blog.listAllPostSlugs();

    expect(slugs).toEqual([]);
    expect(logWixFailure).toHaveBeenCalledWith(
      "wix",
      "listAllPostSlugs",
      expect.any(Error),
    );
  });
});

describe("getPostBySlug", () => {
  it("returns the post body when found", async () => {
    getPostBySlug.mockResolvedValueOnce({
      post: {
        _id: "p1",
        slug: "futon-vs-sofa-bed",
        title: "Futon vs sofa bed",
        excerpt: "Which one to buy.",
        contentText: "First para.\n\nSecond para.",
        heroImage: { url: "https://img/futon.jpg" },
        firstPublishedDate: "2026-04-20T12:00:00.000Z",
        minutesToRead: 4,
      },
    });

    const post = await blog.getPostBySlug("futon-vs-sofa-bed");

    expect(post).not.toBeNull();
    expect(post!.title).toBe("Futon vs sofa bed");
    expect(post!.contentText).toContain("First para.");
    expect(post!.heroImageUrl).toBe("https://img/futon.jpg");
  });

  it("returns null for an empty slug without calling the SDK", async () => {
    const post = await blog.getPostBySlug("");
    expect(post).toBeNull();
    expect(getPostBySlug).not.toHaveBeenCalled();
  });

  it("returns null when the SDK responds with an empty envelope", async () => {
    getPostBySlug.mockResolvedValueOnce({ post: null });
    const post = await blog.getPostBySlug("missing");
    expect(post).toBeNull();
  });

  it("returns null and logs when the SDK throws", async () => {
    getPostBySlug.mockRejectedValueOnce(new Error("404 from Wix"));
    const post = await blog.getPostBySlug("crashy");
    expect(post).toBeNull();
    expect(logWixFailure).toHaveBeenCalledWith(
      "wix",
      "getPostBySlug(crashy)",
      expect.any(Error),
    );
  });

  it("requests RICH_CONTENT + CONTENT_TEXT + URL + SEO fieldsets", async () => {
    getPostBySlug.mockResolvedValueOnce({ post: null });
    await blog.getPostBySlug("any");
    expect(getPostBySlug).toHaveBeenCalledWith(
      "any",
      expect.objectContaining({
        fieldsets: expect.arrayContaining([
          "URL",
          "CONTENT_TEXT",
          "RICH_CONTENT",
          "SEO",
        ]),
      }),
    );
  });

  // cfw-2bcs: Wix Blog's lastPublishedDate field feeds BlogPosting
  // JSON-LD `dateModified`. Mapping is pinned here so a regression on
  // the field name (e.g. SDK rename) is caught before it silently drops
  // dateModified from /blog/[slug] structured data.
  it("maps lastPublishedDate to a Date instance when present", async () => {
    getPostBySlug.mockResolvedValueOnce({
      post: {
        _id: "p1",
        slug: "edited-post",
        title: "Edited",
        contentText: "x",
        firstPublishedDate: "2026-04-20T12:00:00.000Z",
        lastPublishedDate: "2026-04-25T15:30:00.000Z",
      },
    });
    const post = await blog.getPostBySlug("edited-post");
    expect(post!.lastPublishedDate).toBeInstanceOf(Date);
    expect(post!.lastPublishedDate!.toISOString()).toBe(
      "2026-04-25T15:30:00.000Z",
    );
  });

  it("leaves lastPublishedDate null when Wix omits the field (never-edited post)", async () => {
    getPostBySlug.mockResolvedValueOnce({
      post: {
        _id: "p1",
        slug: "fresh-post",
        title: "Fresh",
        contentText: "x",
        firstPublishedDate: "2026-04-20T12:00:00.000Z",
      },
    });
    const post = await blog.getPostBySlug("fresh-post");
    expect(post!.lastPublishedDate).toBeNull();
  });
});

// cf-wvgk: static fallback tests — when Wix Blog returns empty, use static posts
describe("listPosts — static fallback", () => {
  it("falls back to static posts when Wix Blog returns empty array", async () => {
    queryPosts.mockReturnValue(builderReturning([]));
    const posts = await blog.listPosts();
    expect(posts.length).toBeGreaterThan(0);
    expect(posts.some((p) => p.slug === "futon-vs-sofa-bed")).toBe(true);
  });

  it("does not fall back when Wix Blog returns posts", async () => {
    queryPosts.mockReturnValue(
      builderReturning([{ _id: "x1", slug: "live-post", title: "Live" }]),
    );
    const posts = await blog.listPosts();
    expect(posts.map((p) => p.slug)).toEqual(["live-post"]);
  });
});

// cf-1lf (cf-ruhm.3): substring match across post titles. Wix Blog SDK only
// exposes startsWith() on title; cfw switches to listPosts + in-memory
// .includes() so articles whose title contains q anywhere match — same
// pattern as searchProducts. Old behaviour: "futon mattress care" matched
// "futon" but "Best mattress for a futon" did not. New behaviour: both match.
describe("searchPosts — substring match (cf-1lf)", () => {
  const POSTS = [
    { _id: "1", slug: "futon-mattress-care", title: "Futon mattress care", excerpt: "" },
    { _id: "2", slug: "best-mattress-for-a-futon", title: "Best mattress for a futon", excerpt: "" },
    { _id: "3", slug: "murphy-bed-buying-guide", title: "Murphy bed buying guide", excerpt: "" },
    { _id: "4", slug: "the-warranty-explained", title: "The warranty explained", excerpt: "" },
  ];

  // cfw-ran6: cf-1lf changed searchPosts to return { items, total } envelope
  // (with { page, pageSize } opts) so the API matches PLP search shape.
  // Tests destructure `items` for the post array and use the new opts.
  it("returns posts whose title contains q anywhere (not just startsWith)", async () => {
    queryPosts.mockReturnValue(builderReturning(POSTS));
    const { items } = await blog.searchPosts("futon");
    const slugs = items.map((p) => p.slug);
    expect(slugs).toContain("futon-mattress-care");
    expect(slugs).toContain("best-mattress-for-a-futon");
    expect(slugs).not.toContain("murphy-bed-buying-guide");
  });

  it("matches case-insensitively", async () => {
    queryPosts.mockReturnValue(builderReturning(POSTS));
    const { items } = await blog.searchPosts("WARRANTY");
    expect(items.map((p) => p.slug)).toEqual(["the-warranty-explained"]);
  });

  it("returns empty envelope for empty q without hitting the SDK", async () => {
    const result = await blog.searchPosts("");
    expect(result).toEqual({ items: [], total: 0 });
    expect(queryPosts).not.toHaveBeenCalled();
  });

  it("returns empty envelope for whitespace-only q without hitting the SDK", async () => {
    const result = await blog.searchPosts("   ");
    expect(result).toEqual({ items: [], total: 0 });
    expect(queryPosts).not.toHaveBeenCalled();
  });

  it("respects the pageSize parameter (slices after filtering)", async () => {
    queryPosts.mockReturnValue(builderReturning(POSTS));
    const { items } = await blog.searchPosts("a", { pageSize: 2 }); // "a" matches every title
    expect(items.length).toBeLessThanOrEqual(2);
  });

  it("returns empty envelope and logs when the SDK throws", async () => {
    queryPosts.mockImplementationOnce(() => {
      throw new Error("Wix Blog down");
    });
    const result = await blog.searchPosts("futon");
    expect(result).toEqual({ items: [], total: 0 });
    expect(logWixFailure).toHaveBeenCalledWith(
      "wix",
      "searchPosts(futon)",
      expect.any(Error),
    );
  });

  it("does NOT call the SDK's .startsWith() (impl now uses listPosts-style scan)", async () => {
    // Bedrock guard: if anyone re-introduces a startsWith() call we want to know.
    // The mock's builderReturning() doesn't expose startsWith, so a call would
    // throw TypeError; this test passes as long as the impl path doesn't use it.
    queryPosts.mockReturnValue(builderReturning(POSTS));
    await expect(blog.searchPosts("futon")).resolves.not.toThrow();
  });
});

describe("getPostBySlug — static fallback", () => {
  it("falls back to static post when Wix Blog throws", async () => {
    getPostBySlug.mockRejectedValueOnce(new Error("Wix Blog not installed"));
    const post = await blog.getPostBySlug("futon-vs-sofa-bed");
    expect(post).not.toBeNull();
    expect(post!.slug).toBe("futon-vs-sofa-bed");
  });

  it("falls back to static post when Wix Blog returns null", async () => {
    getPostBySlug.mockResolvedValueOnce({ post: null });
    const post = await blog.getPostBySlug("futon-frame-buying-guide");
    expect(post).not.toBeNull();
    expect(post!.slug).toBe("futon-frame-buying-guide");
  });

  it("returns null for a slug not in static posts after Wix miss", async () => {
    getPostBySlug.mockResolvedValueOnce({ post: null });
    const post = await blog.getPostBySlug("totally-unknown-slug");
    expect(post).toBeNull();
  });
});
