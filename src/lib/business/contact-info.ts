// Real Carolina Futons business data — single source of truth for the static
// pages built in cf-3qt.8.B (/contact, /shipping, /returns, /warranty) and
// available to any future page (Footer, /visit) that wants to stop
// duplicating these facts.

export const BUSINESS = {
  name: "Carolina Futons",
  street: "824 Locust Street, Suite 200",
  city: "Hendersonville",
  state: "NC",
  zip: "28792",
  phone: "(828) 252-9449",
  phoneHref: "tel:+18282529449",
  // The business mailbox is a Gmail address, not a vanity domain.
  // Changing the domain here would silently black-hole contact-form
  // emails to a non-existent inbox.
  email: "carolinafutons@gmail.com",
  emailHref: "mailto:carolinafutons@gmail.com",
  foundedYear: 1991,
  warrantyYears: 15,
  // cfw-2bcs: GPS coordinates for the Hendersonville showroom — consumed
  // by the LocalBusiness JSON-LD `geo` field on /visit. Approximate
  // street-block precision (~50 m); sufficient for Google's Knowledge
  // Panel map pin without needing the Geocoding API in our build step.
  // If the showroom moves, update street/city/zip and these coords
  // together so the geo doesn't drift from the PostalAddress.
  coords: {
    latitude: 35.3193,
    longitude: -82.4604,
  },
  // cfw-2bcs: storefront image URL for LocalBusiness JSON-LD `image`.
  // Reuses the existing OG hero (no commissioned storefront photo yet) —
  // Google accepts any CF-branded image and a missing image suppresses
  // Knowledge Panel imagery entirely. Swap to a real exterior photo
  // when we have one; the LocalBusiness rich result will refresh on
  // the next crawl.
  storefrontImageUrl:
    "https://static.wixstatic.com/media/e04e89_72d82110638045c39e0f6274363c15f8~mv2.jpg/v1/fill/w_1920,h_1080,q_90/file.jpg",
} as const;

// cfw-2bcs: canonical machine-readable showroom hours. The human-readable
// strings in src/app/visit/page.tsx are SiteContent-overridable for
// seasonal closures, but schema.org OpeningHoursSpecification reflects
// the regular weekly default — Google indexes weekly hours, not one-off
// holiday closures. If the *regular* weekly schedule changes, update
// this constant alongside STORE_HOURS_FALLBACK in visit/page.tsx so the
// JSON-LD and rendered copy stay in lockstep.
export const SHOWROOM_HOURS_SPEC = [
  {
    dayOfWeek: ["Sunday", "Monday", "Tuesday"],
    opens: "10:00",
    closes: "17:00",
  },
] as const;

// Canonical CF social presences. Consumed by the Footer rebrand + the
// Organization JSON-LD `sameAs` array. Handles default to @carolinafutons
// on every platform; if one is ever renamed, update here and both
// surfaces (footer + structured data) flip in lockstep.
export const SOCIALS = [
  { name: "Facebook", href: "https://www.facebook.com/carolinafutons" },
  { name: "Instagram", href: "https://www.instagram.com/carolinafutons" },
  { name: "TikTok", href: "https://www.tiktok.com/@carolinafutons" },
  { name: "Pinterest", href: "https://www.pinterest.com/carolinafutons" },
] as const;
