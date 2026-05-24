// Client-side discount check for per-product price-strikethrough UI.
//
// cf-ogzg: /shop/sale and /shop/mattresses-sale PLPs now resolve via Wix
// collection membership (Brenda-managed) rather than this filter. This function
// remains as the PLP gate for any future derived on-sale category (FILTER_READERS
// in derived-products.ts still dispatches to listProductsOnSale which calls it)
// and for individual product cards that show a strikethrough when discounted.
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
