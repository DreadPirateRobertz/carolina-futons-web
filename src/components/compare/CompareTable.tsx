import Link from "next/link";

import {
  buildCompareRows,
  buildRemoveSlugUrl,
  COMPARE_MAX,
  type CompareProduct,
} from "@/lib/product/compare";

export type CompareTableProps = {
  products: ReadonlyArray<CompareProduct>;
  slugs: ReadonlyArray<string>;
};

// cf-o6r5: side-by-side comparison table. Each column is one product,
// each row is one attribute. Rows where the values differ get
// data-has-diff so styling (and any future "show only differences"
// toggle) can find them.
export function CompareTable({ products, slugs }: CompareTableProps) {
  const rows = buildCompareRows(products);
  const colCount = products.length;

  return (
    // cf-o0wt (Stilgar / godfrey 2026-05-22): horizontal-scroll affordance.
    // The table's min-w-[640px] forces overflow on narrow viewports and on
    // /compare with ≥3 products on tablets — without a cue the user
    // doesn't realize more columns exist past the right edge. The middle
    // relative container anchors an aria-hidden gradient mask flush to the
    // right edge; the inner overflow-x-auto element is the scroll region
    // (role/aria-label/tabIndex) so AT and keyboard-only users get the
    // same affordance as sighted mouse users. The "Add up to N products"
    // hint stays a sibling of the gradient anchor so the mask doesn't
    // bleed into the supplementary copy.
    <div data-slot="compare-table" data-product-count={colCount}>
      <div className="relative">
        <div
          data-slot="compare-table-scroll"
          role="region"
          aria-label="Compare table — scroll horizontally"
          tabIndex={0}
          className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
      <table
        className="w-full min-w-[640px] border-collapse text-sm"
        aria-label="Product comparison"
      >
        <caption className="sr-only">
          Side-by-side comparison of {colCount} products. Rows highlighted
          where values differ.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="w-32 p-3 text-left font-medium text-cf-muted">
              Product
            </th>
            {products.map((p, i) => {
              const slug = p.slug ?? "";
              const productHref = slug ? `/products/${slug}` : "#";
              return (
                <th
                  key={`col-${slug || i}`}
                  scope="col"
                  data-slot="compare-column-head"
                  className="min-w-[12rem] p-3 text-left align-top"
                >
                  {p.media?.mainMedia?.image?.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.media.mainMedia.image.url}
                      alt=""
                      className="mb-2 h-32 w-full rounded object-cover"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="mb-2 h-32 w-full rounded bg-cf-cream"
                    />
                  )}
                  <Link
                    href={productHref}
                    className="block font-medium text-cf-ink hover:underline"
                  >
                    {p.name ?? "Product"}
                  </Link>
                  {slug ? (
                    <Link
                      href={buildRemoveSlugUrl(slugs, slug)}
                      data-slot="compare-remove"
                      aria-label={`Remove ${p.name ?? "product"} from comparison`}
                      className="mt-2 inline-block text-xs text-cf-muted underline-offset-2 hover:text-cf-ink hover:underline"
                    >
                      Remove
                    </Link>
                  ) : null}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              data-slot="compare-row"
              data-attr={row.key}
              data-has-diff={row.hasDiff ? "true" : "false"}
              className="border-t border-cf-divider data-[has-diff=true]:bg-cf-cream/30"
            >
              <th
                scope="row"
                className="p-3 text-left align-top font-medium text-cf-muted"
              >
                {row.label}
              </th>
              {row.values.map((value, i) => (
                <td
                  key={`${row.key}-${i}`}
                  className="p-3 align-top text-cf-ink"
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
        </div>
        {/* cf-o0wt: right-edge fade hints at hidden columns. Aria-hidden so
            AT users get the scroll-region label instead (no decorative
            duplication). pointer-events-none so the mask never blocks a
            click on the rightmost column. Constrained to the relative
            anchor's height so it doesn't bleed into the hint paragraph
            below. */}
        <div
          aria-hidden="true"
          data-slot="compare-table-fade"
          className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-white to-transparent"
        />
      </div>
      {colCount < COMPARE_MAX ? (
        <p className="mt-4 text-xs text-cf-muted">
          Add up to {COMPARE_MAX} products by appending more slugs to the
          URL: <code>?slugs=a,b,c,d</code>.
        </p>
      ) : null}
    </div>
  );
}
