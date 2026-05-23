import { BUSINESS } from "@/lib/business/contact-info";

// cf-qyaf: in-store-only PDP CTA. Renders in place of the
// VariantPicker / QuantityStepper / AddToCartButton / PriceLockGuarantee
// stack when a product is sold in-store-only (Mesa 1000/3000/5000 per
// Stilgar standing order — price=$0 + no variants). Surfaces the
// showroom address + tel link instead of a disabled cart action.
//
// Why a server component: zero client state. The phone link is a plain
// <a href="tel:..."> the browser handles natively. Keeping this static
// keeps it out of the PDP client bundle.

export function PdpInStoreOnlyCta() {
  return (
    <div
      data-slot="pdp-in-store-only"
      data-testid="pdp-in-store-only"
      className="space-y-4 rounded-lg border border-cf-divider bg-cf-cream/40 p-5"
    >
      <p className="font-heading text-lg font-semibold text-cf-espresso">
        Available in-store only
      </p>
      <p className="text-sm leading-relaxed text-cf-charcoal">
        This product is sold from our Hendersonville showroom. Visit us or
        call for current pricing and availability.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <a
          href={BUSINESS.phoneHref}
          data-testid="pdp-in-store-only-tel"
          className="inline-flex h-11 items-center justify-center rounded-md bg-cf-cta px-5 text-sm font-medium text-white transition-colors hover:bg-cf-cta/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cf-cta focus-visible:ring-offset-2"
        >
          Call {BUSINESS.phone}
        </a>
        <p className="text-xs text-cf-charcoal/70">
          {BUSINESS.street}, {BUSINESS.city}, {BUSINESS.state} {BUSINESS.zip}
        </p>
      </div>
    </div>
  );
}
