#!/usr/bin/env node
// cfw-259: spot-checks per-variant pricing across the live Vercel site.
// No Wix credentials needed — scrapes public HTML.
//
// Usage:
//   node scripts/catalog-audit.mjs
//
// Expected output:
//   - "OK": product shows multiple distinct prices (per-variant pricing working)
//   - "SAME PRICE": product shows only one price (variant pricing not set)
//   - "ZERO PRICE": product is live with $0 (critical — should be hidden)

import { execFileSync } from "node:child_process";

const BASE = "https://carolina-futons-web.vercel.app/products";

// All products requiring variants (Groups A, B, C from cfw-259)
const PRODUCTS = {
  // Group A: Size + Color, already fixed for most
  A: [
    "albany-futon-frame","autumn-futon-frame","bali-futon-frame","basic-platform-bed",
    "black-pepper-futon-frame","clove-5-drawer-chest","clover-murphy-bed-cabinet",
    "daisy-murphy-bed-cabinet","denali-log-futon","dillon-futon-frame","durango-futon-frame",
    "eureka-futon-frame","fuji-futon-frame","galena-futon-frame","key-west-futon-frame",
    "kingston-futon-frame","lambton-futon-frame","leg-length-options-nomad","monterey-futon-frame",
    "murphy-cabinet-express","murphy-cube-cabinet-bed","northern-exposure-log-futon",
    "nutmeg-platform-bed","pagoda-futon-frame","paprika-futon-frame","poppy-murphy-bed-cabinet",
    "raleigh-futon-frame","ranchero-murphy-cabinet-bed","rockwell-futon-frame","rosemary-futon-frame",
    "ruskin-futon-frame","sagebrush-murphy-cabinet-bed","san-sebastian-sealy-cabinet-bed",
    "solstice-futon-frame","sunrise-futon-frame","tamarind-futon-frame","tarragon-futon-frame",
    "thyme-futon-frame","tiro-futon-frame","tozi-futon-frame","trelli-futon-frame","trinity-futon-frame",
    "venice-futon-frame","wilderness-log-futon","winchester-futon-frame","winter-futon-frame",
  ],
  // Group B: Size only (Color not yet added to some)
  B: [
    "center-legs","kd-lounger","mattress-protector","orion-murphy-cabinet-bed",
    "sedona-futon-frame","studio-futon-frame","twin-trundle-bed","yuma-futon-frame",
  ],
  // Group C: Color only, all same price
  C: [
    "clove-6-drawer-dresser","clove-nightstand","hook-on-nightstand",
    "leg-length-options-charleston","leg-length-options-lexington","lingerie-chest",
    "secrets-5-drawer-chest","secrets-7-drawer-dresser","secrets-nightstand",
    "storage-drawers","trundle-bed",
  ],
};

const BQ = String.fromCharCode(92) + String.fromCharCode(34);

function check(slug) {
  try {
    const html = execFileSync("curl", ["-sL", "--max-time", "10", `${BASE}/${slug}`], {
      timeout: 12000,
      encoding: "utf8",
    });
    const src = html.replace(new RegExp(BQ.replace(/\\/g, "\\\\"), "g"), '"');
    const prices = [...new Set(src.match(/"price":(\d+)/g)?.map(m => m.replace('"price":', '')) ?? [])];
    const nums = prices.map(Number).sort((a,b)=>a-b);
    if (nums.length === 0) return { status: "ERROR", prices: [] };
    if (nums.length === 1 && nums[0] === 0) return { status: "ZERO PRICE", prices: nums };
    if (nums.length === 1) return { status: "SAME PRICE", prices: nums };
    return { status: "OK", prices: nums };
  } catch {
    return { status: "CURL FAIL", prices: [] };
  }
}

const results = { OK: [], SAME_PRICE: [], ZERO_PRICE: [], ERROR: [] };

for (const [group, slugs] of Object.entries(PRODUCTS)) {
  for (const slug of slugs) {
    const { status, prices } = check(slug);
    const label = status === "SAME PRICE" ? "SAME_PRICE" : status.replace(" ", "_");
    (results[label] ?? results.ERROR).push({ group, slug, prices });
    process.stdout.write(".");
  }
}
console.log("\n");

if (results.ZERO_PRICE?.length) {
  console.log("=== CRITICAL: ZERO PRICE (live with $0) ===");
  for (const { group, slug } of results.ZERO_PRICE) console.log(`  [${group}] ${slug}`);
}
if (results.SAME_PRICE?.length) {
  console.log("\n=== SAME PRICE (variant pricing not set) ===");
  for (const { group, slug, prices } of results.SAME_PRICE)
    console.log(`  [${group}] ${slug} => $${prices[0]}`);
}
if (results.ERROR?.length) {
  console.log("\n=== ERRORS ===");
  for (const { group, slug } of results.ERROR) console.log(`  [${group}] ${slug}`);
}
console.log("\n=== OK (per-variant pricing working) ===");
for (const { group, slug, prices } of results.OK)
  console.log(`  [${group}] ${slug} => [${prices.join(", ")}]`);

console.log(`\nSummary: ${results.OK?.length ?? 0} OK, ${results.SAME_PRICE?.length ?? 0} same-price, ${results.ZERO_PRICE?.length ?? 0} zero-price, ${results.ERROR?.length ?? 0} errors`);
