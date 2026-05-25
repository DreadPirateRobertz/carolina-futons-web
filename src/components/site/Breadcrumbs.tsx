import Link from "next/link";

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

export function Breadcrumbs({
  items,
  className,
}: {
  items: readonly BreadcrumbItem[];
  className?: string;
}) {
  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className={className ?? "text-sm text-cf-charcoal/60"}
    >
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((item, i) => {
          const isLast = i === items.length - 1;
          return (
            <li key={`${i}-${item.label}`} className="flex items-center">
              {i > 0 ? (
                <span aria-hidden="true" className="mx-2 text-cf-charcoal/40">
                  /
                </span>
              ) : null}
              {isLast || !item.href ? (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={isLast ? "text-cf-navy" : undefined}
                >
                  {item.label}
                </span>
              ) : (
                // cf-fuhd a11y: container is text-cf-charcoal/60 (≈4.4:1 on
                // cf-sand — fails WCAG AA 4.5:1 for interactive text). The
                // link opts into /80 (≈8.4:1) so interactive items satisfy
                // AA regardless of caller-supplied container className.
                <Link
                  href={item.href}
                  className="text-cf-charcoal/80 hover:underline"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
