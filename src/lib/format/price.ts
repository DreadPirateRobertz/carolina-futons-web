// Strips trailing ".00" from Wix-formatted price strings so display is
// consistent with formatVariantCurrency / formatCurrency which already omit
// the cents suffix for whole-dollar amounts. Non-whole prices are unchanged.
export function normalizeWixPrice(formatted: string): string {
  return formatted.replace(/\.00$/, "");
}
