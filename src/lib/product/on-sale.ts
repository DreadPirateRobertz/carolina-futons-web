// Client-side discount check for per-product price-strikethrough UI.
//
// cf-ogzg: /shop/sale and /shop/mattresses-sale PLPs now use Wix collection
// membership as the source of truth (Brenda-managed), so this function is no
// longer the PLP gate. It remains for individual product cards that show a
// strikethrough when a discount is active.
//
// Limitation: variant-priced products (manageVariants: true) have
// priceData.price === 0 at the product level — their real per-variant prices
// live on variant.priceData, not the product envelope. isProductOnSale()
// correctly returns false for them; callers that need per-variant sale status
// must walk variants directly.

export type OnSaleCheckable = {
  priceData?: {
    price?: number | null;
    discountedPrice?: number | null;
  } | null;
};

export function isProductOnSale(product: OnSaleCheckable): boolean {
  const price = product.priceData?.price;
  const discounted = product.priceData?.discountedPrice;
  if (typeof price !== "number" || price <= 0) return false;
  if (typeof discounted !== "number" || discounted <= 0) return false;
  return discounted < price;
}
