# UI Primitives

## When to use which button primitive

| Use case | Component | Renders as |
|---|---|---|
| Action (submit, toggle, open dialog) | `Button` | `<button>` |
| Navigation CTA with `href` | `CtaButton` | `<Link>` or `<a>` |

### `Button` — action buttons

```tsx
import { Button } from "@/components/ui/button";

<Button variant="default" size="default" onClick={handleSubmit}>
  Save
</Button>
```

Variants: `default`, `outline`, `secondary`, `ghost`, `destructive`, `link`.
Sizes: `default`, `sm`, `lg`, `xs`, `icon`, `icon-sm`, `icon-xs`, `icon-lg`.
Backed by base-ui `ButtonPrimitive` — accessibility, `active:translate-y-px`, and `disabled` states included.

### `CtaButton` — navigation CTAs

```tsx
import { CtaButton } from "@/components/ui/cta-button";

<CtaButton href="/shop">Shop Now</CtaButton>
<CtaButton href="/contact" variant="outline">Contact Us</CtaButton>
```

Variants: `primary` (bg-cf-cta), `outline` (cf-navy border).
Sizes: `default` (h-12 px-6), `sm` (h-10 px-5).
Handles both relative (`<Link>`) and absolute/mailto/tel (`<a>`) hrefs automatically.

**Do not use `<button>` directly** in `src/components/**` and `src/app/**`. Use one of the two primitives above. If neither fits (e.g. you need a raw button with custom ARIA for a widget), add an inline comment explaining why.

## Design-system note (cf-isk0, 2026-05-24)

Option B ("kill CtaButton, adopt Button") was evaluated and rejected: `Button` renders a `<button>` element via base-ui and does not accept `href` — it cannot replace `CtaButton`'s navigation-link role without breaking semantics. The two primitives are deliberately complementary, not competing.

**ESLint enforcement (aspirational):** A `no-restricted-syntax` rule warning on raw `<button>` JSX in `src/components/**` and `src/app/**` is the intended next step, once the 95 existing raw-button callsites are audited. Until that audit lands, enforcement is by convention and code review.
