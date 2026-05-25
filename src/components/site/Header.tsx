"use client";

// Site-wide header (cf-3qt.1 Phase 1 + cf-nav-scroll-shrink).
// Chrome spec from docs/migration/cf-3qt-phase1-prep.md:
//   Announcement bar 44px + main row 93px + sub-nav 60px = 197px total
//   (cfw-3t9: trimmed announcement 60→44 per cfw-y2i §7 to reclaim home fold)
// CMS wiring + mega-nav content land in Phase 3 (rennala).
//
// Scroll-shrink (cf-nav-scroll-shrink): two-band hysteresis — enters shrunk
// state at SCROLL_ENTER_PX (80), exits only after SCROLL_EXIT_PX (60). The
// 20px gap prevents threshold thrashing on Lenis fractional scroll ticks.
// Under prefers-reduced-motion the height stays static; only the shadow
// fades in (box-shadow is not a vestibular trigger).
import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { Search, User } from "lucide-react";
import { AnnouncementBarCartAware } from "@/components/site/AnnouncementBarCartAware";
import { CartTrigger } from "@/components/cart/CartTrigger";
import { HeaderMobileMenu } from "@/components/site/HeaderMobileMenu";
import { HeaderWishlistLink } from "@/components/site/HeaderWishlistLink";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { MegaMenuItem } from "@/components/site/MegaMenu";

const PRIMARY_NAV = [
  { label: "Futon Frames", href: "/shop/futon-frames" },
  { label: "Murphy Cabinet Beds", href: "/shop/murphy-cabinet-beds" },
  { label: "Platform Beds", href: "/shop/platform-beds" },
  { label: "Mattresses", href: "/shop/mattresses" },
  { label: "Sale", href: "/shop/sale" },
] as const;

const SUB_NAV = [
  { label: "Design a Room", href: "/design-a-room" },
  { label: "Guides", href: "/guides" },
  { label: "Reviews", href: "/reviews" },
  { label: "About", href: "/about" },
  { label: "Visit Us", href: "/visit" },
] as const;

// cf-r9r3: hysteresis to prevent threshold thrashing. A single
// `scrollY >= 80` check flutters across the boundary on trackpad smooth-
// scroll + Lenis fractional ticks — each flip triggers setScrolled and
// re-renders the whole header tree. Two-band hysteresis: enter shrunk
// at >=80, exit shrunk only after scrolling back above 60. 20px gap is
// enough to dampen the flutter without making the exit feel sticky.
const SCROLL_ENTER_PX = 80;
const SCROLL_EXIT_PX = 60;
// cf-r9r3: forest-dark hex used as the header's pre-decode background
// color so the FIRST paint is bear-tone, not white. Matches the dominant
// tone of bears.jpg + the top-strip gradient overlay (also #2A1810).
// When Next/Image finishes decoding the bears photo on top, the
// transition is dark → bears (smooth) instead of white → bears (jarring).
const HEADER_BG_FALLBACK = "#2A1810";

// cfw-61b: optional announcementBar slot. layout.tsx (server) fetches the
// owner-editable rotation copy via getSiteContent and passes a configured
// <AnnouncementBarCartAware rotationMessages={…} rotationCtas={…} /> in.
// Existing call sites that render <Header /> without a prop fall through
// to the default mount, which is the byte-identical pre-refactor render.
type HeaderProps = {
  announcementBar?: ReactNode;
};

export function Header({ announcementBar }: HeaderProps = {}) {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  // cf-1eb5 r2: v9 hero copy ("Sleep on it for fifteen years.") only on /,
  // not /shop/* /products/* /about /etc. Everywhere else the header stays a
  // slim chrome strip so product / category pages don't push content far
  // below the fold.
  const isHome = pathname === "/";

  useEffect(() => {
    // cf-r9r3: rAF-throttle the scroll handler. Lenis smooth-scroll
    // emits many scroll events per frame (one per rAF tick on a wheel
    // tween); without throttling, setScrolled gets called on each one,
    // and React's bailout doesn't prevent the function-call cost. One
    // rAF coalesces all events between paints into a single state read.
    let ticking = false;
    let frame: ReturnType<typeof requestAnimationFrame> | null = null;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      frame = requestAnimationFrame(() => {
        ticking = false;
        const y = window.scrollY;
        // Hysteresis: enter at >=ENTER, exit only after <=EXIT.
        setScrolled((prev) => {
          if (!prev && y >= SCROLL_ENTER_PX) return true;
          if (prev && y <= SCROLL_EXIT_PX) return false;
          return prev;
        });
      });
    };
    // Run once on mount to handle the case where the user lands mid-page
    // (browser-restored scroll position). Use the same handler so the
    // hysteresis logic is consistent with subsequent scroll events.
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, []);

  const shadowClass = scrolled ? "shadow-md" : "";
  // cf-h85f: once scrolled past the threshold the header collapses to a
  // slim chrome — bears + hero band fade out, wordmark + nav darken to read
  // on a solid white surface. Mobile is the priority case (Stilgar's bear
  // header was eating the fold); desktop gets the same shrink, but the
  // hero band sits at min-h-[80vh] so the desktop transition feels gentler
  // because the user has more distance to scroll before crossing the
  // threshold. Motion-respect: under prefers-reduced-motion we drop the
  // `transition-*` classes so the change is instant — the collapse still
  // happens, it just doesn't animate (vestibular-friendly).
  const compressMainRow = scrolled && !prefersReducedMotion;
  // cf-r9r3: padding toggles py-4 → py-2 for slim-chrome feel. The
  // consolidated motionTransition above animates it at 300ms so it
  // lands in sync with the wordmark scale + shadow.
  const mainRowPaddingClass = compressMainRow ? "py-2" : "py-4";
  // cf-r9r3 + cf-1h68: consolidate transitions on compositor-only props.
  // Every transition class on the header tree uses 300ms ease-out so the
  // visual effects land in sync. cf-1h68: melania's Playwright trace
  // confirmed the pre-fix list animated three layout-affecting properties
  // (`font-size`, `padding`, `max-height`) at 300ms — every animation
  // frame forced reflow + repaint across the whole header tree, producing
  // the visible scroll-flash. The trimmed list below is compositor-only,
  // so the browser promotes the work to the GPU layer. The layout-changing
  // class toggles (text-2xl→text-lg on the wordmark, py-4→py-2 on the
  // main row, max-h-auto→max-h-0 on the hero band) still fire — those
  // properties now SNAP instantly between the two states instead of
  // tweening, which is dramatically less janky than the layout-tween was.
  const motionTransition = prefersReducedMotion
    ? ""
    : "transition-[transform,opacity,color,background-color,box-shadow] duration-300 ease-out";
  const mainRowTransitionClass = motionTransition;

  return (
    <header
      data-slot="site-header"
      data-scrolled={scrolled ? "true" : "false"}
      // cf-r9r3: forest-dark inline background paints on FIRST frame so
      // the unscrolled-state header shows a bear-tone surface even before
      // Next/Image finishes decoding bears.jpg. Without this, the first
      // ~50-200ms of page load showed a white flash through the
      // transparent header — Stilgar's "shrunken header shows white not
      // bears" complaint. When scrolled=true we set backgroundColor to
      // undefined, which removes the inline style attribute entirely so
      // the bear backdrop shows through. (Inline styles beat Tailwind
      // classes; clearing it is the only correct mechanism here.)
      style={{
        backgroundColor: scrolled ? undefined : HEADER_BG_FALLBACK,
      }}
      className={[
        // cf-1eb5 + cf-h85f + cf-jo07 r2 + cf-r9r3: full-header bear
        // treatment that STAYS through scroll. cf-jo07 r2 (PR #540)
        // reversed the cf-h85f bear-fade — shrunken state still reads as
        // the bear chrome, not a plain white bar. So no scrolled-state
        // surface swap to white. cf-r9r3 layers in the consolidated
        // motionTransition (300ms ease-out, explicit property list) so
        // shadow + the remaining scroll-driven transitions (wordmark
        // size, hero-band collapse, padding) land in sync. The forest-
        // dark inline backgroundColor (above style=) handles the pre-
        // bears-decode first-paint flash for both states.
        "sticky top-0 z-40 w-full border-b border-white/10 text-white",
        motionTransition,
        shadowClass,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Hero bear backdrop — fills the entire header behind every chrome
          element. Object-position center-top keeps the bear faces in frame
          across announce + nav + (home-only) hero band + sub-nav stack.
          Marked priority so the LCP candidate ships with first paint.
          cf-jo07 r2: backdrop no longer fades on scroll (Stilgar wants
          bears in shrunken state). Removed the conditional opacity + the
          motion transition that was driving the cross-fade flicker. */}
      <div
        aria-hidden="true"
        data-slot="header-bear-backdrop"
        className="pointer-events-none absolute inset-0 overflow-hidden opacity-100"
      >
        {/* object-[center_40%] — 40% vertical keeps all three bear faces
            in frame across the full range of header heights (hero-expanded
            through slim-chrome). center-top would crop the bottom bears. */}
        <Image
          src="/design/animals/bears.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[center_40%]"
        />
        {/* cf-1eb5 r5: copy moves to BOTTOM of hero (flex-col justify-end),
            so the top 65% is unobstructed bears. Drop the horizontal
            left→right wash from r4 (it was covering bear #2 in the center)
            and replace with a single bottom-up gradient: dark in the
            bottom ~200px under the text, fully transparent above so all
            three bears render at full saturation.
            Top strip kept thin so the announce/nav chrome reads. */}
        <div className="absolute inset-x-0 bottom-0 h-[280px] bg-gradient-to-t from-[#2A1810]/90 via-[#2A1810]/55 to-transparent" />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#2A1810]/85 to-transparent" />
      </div>

      <div className="relative z-30">
        {announcementBar ?? <AnnouncementBarCartAware />}

        <div
          data-slot="site-header-main"
          className={[
            "flex items-center border-b border-white/10",
            mainRowPaddingClass,
            mainRowTransitionClass,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <div className="mx-auto flex w-full max-w-7xl items-center gap-8 px-4 sm:px-6 lg:px-8">
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
              aria-label="Carolina Futons — home"
            >
              {/* cf-jo07 r2: CF logo + wordmark stay white-on-bear in BOTH
                  states (Stilgar wants the bear chrome to read continuously).
                  Size compresses on scroll for visual balance with the
                  smaller utility row; drop-shadow stays on the photo for
                  legibility regardless of scroll state. */}
              <Image
                src="/brand/cf-logo-square.png"
                alt=""
                width={40}
                height={40}
                priority
                className={[
                  "rounded-sm drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]",
                  prefersReducedMotion
                    ? ""
                    : "hover:scale-[1.06] hover:drop-shadow-[0_4px_12px_rgba(0,0,0,0.7)] transition-[transform,filter,width,height] duration-200 ease-out",
                  scrolled ? "size-7" : "size-10",
                ].join(" ")}
              />
              <span
                className={[
                  "font-heading font-semibold tracking-tight text-cf-blue drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]",
                  motionTransition,
                  scrolled ? "text-lg" : "text-2xl",
                ].join(" ")}
              >
                Carolina Futons
              </span>
            </Link>

            <nav
              aria-label="Primary"
              className="hidden flex-1 items-center justify-center gap-6 lg:flex"
            >
              {PRIMARY_NAV.map((item) => (
                <MegaMenuItem key={item.href} label={item.label} href={item.href} />
              ))}
            </nav>

            <div className="ml-auto flex items-center gap-1">
              <HeaderMobileMenu />
              {/* cf-tdq9: ThemeToggle directly in mobile header bar — visible
                  without opening the hamburger drawer. Hidden at md+ where the
                  icon cluster below takes over. */}
              <ThemeToggle className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-md text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" />
              {/* cfw-pqt7: the icon cluster used to pack 6 × 44px buttons
                  unconditionally, forcing body.scrollWidth=432 at every mobile
                  viewport (overflow on 320/375/390/414). Theme, search,
                  account, and wishlist are all reachable on mobile — primary
                  nav lives in the hamburger drawer, account/search/wishlist
                  routes are direct URLs — so they collapse below md and the
                  on-screen cluster is just hamburger + cart, which fits any
                  mobile viewport. */}
              <div className="hidden items-center gap-1 md:flex">
                <ThemeToggle />
                <Link
                  href="/search"
                  aria-label="Search"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Search className="size-5" aria-hidden="true" />
                </Link>
                <Link
                  href="/account"
                  aria-label="Account"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <User className="size-5" aria-hidden="true" />
                </Link>
                <HeaderWishlistLink />
              </div>
              <CartTrigger />
              <Link
                href="/shop"
                className={[
                  // cfw-tablet: lg:inline-flex (not md:) — Browse pill overflows
                  // header on 768-1023px tablets; only show on desktop+.
                  "ml-2 hidden items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-widest transition-colors lg:inline-flex",
                  scrolled
                    ? "border-cf-cta bg-cf-cta text-white hover:bg-cf-cta-hover hover:border-cf-cta-hover"
                    : "border-white bg-white/10 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] hover:bg-cf-cta hover:border-cf-cta",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                Browse <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </div>

        {/* cf-1eb5 r5: home-only hero band per Stilgar feedback.
            - TALLER: lg:min-h-[80vh] so the band is genuinely hero-scale
              and the bears get vertical room (Stilgar: "expand the
              section").
            - TEXT AT BOTTOM: flex-col + justify-end places copy in the
              bottom-left quadrant. Top 65% is open sky for the bears so
              all three faces are visible.
            - ORANGE COPY: headline V3_PAL.coral #E8845C, subline #F0A882
              (sunGlow). v9 sunset palette per Stilgar.
            - V9 STYLE: Playfair Display 700, 56px @ lg, exact mockup
              copy from DESIGN-VISION.html `.hero-mockup`.
            Gated to / so product / category pages keep a slim chrome. */}
        {isHome ? (
          <div
            data-slot="site-header-hero"
            data-testid="site-header-hero"
            aria-hidden={scrolled ? "true" : undefined}
            className={[
              // cf-h85f: hero band collapses on scroll. We use max-h + opacity
              // so the transition is smooth, and the post-collapse layout
              // doesn't reserve any vertical space (max-h-0 + overflow-hidden
              // + padding zeroed). aria-hidden flips when collapsed so SR
              // users don't keep getting the headline read out from a hidden
              // surface.
              "mx-auto flex w-full max-w-7xl flex-col justify-end overflow-hidden",
              motionTransition,
              scrolled
                ? "max-h-0 px-4 py-0 opacity-0 sm:px-6 lg:px-8"
                // cfw-pqt7: hero band used to floor at min-h-[440px] with
                // pt-32 pb-12 on every viewport, which made the header eat
                // 65–110% of mobile folds (110% at 320×568). Mobile gets
                // tight padding, no min-h, and shrunk h1/CTA so the band
                // clears the ≤60% fold-consumption target at all four tour
                // viewports while keeping brand voice + CTA intact. From
                // sm+ we restore the full hero scale (560px floor + 80vh
                // at lg) where viewport height is generous enough.
                : "px-4 py-4 sm:min-h-[560px] sm:px-6 sm:pt-40 sm:pb-14 lg:px-8 lg:min-h-[80vh] lg:pt-48 lg:pb-16",
            ].join(" ")}
          >
            <div className="max-w-xl text-left">
              {/* cf-kxij: this used to be <h1>, but the page-content <h1>
                  on / is FilterFirst's theme-d-heading. Two competing
                  <h1>s violate the single-h1 rule (SEO + a11y outline).
                  Demoted to <h2> so the tagline keeps its heading shape
                  without stealing the canonical page heading. */}
              <h2 className="font-heading text-2xl font-bold leading-[1.05] tracking-tight text-[#E8845C] drop-shadow-[0_3px_14px_rgba(0,0,0,0.65)] sm:text-5xl lg:text-[56px]">
                Handcrafted Comfort,
                <br />
                Mountain Inspired.
              </h2>
              <p className="mt-3 hidden max-w-lg text-base text-[#F0A882] drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)] sm:mt-6 sm:block sm:text-lg lg:text-xl">
                Premium futons and furniture from the Blue Ridge Mountains of
                North Carolina.
              </p>
              <Link
                href="/shop/futon-frames"
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#E8845C] px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-white transition-colors hover:bg-[#B8523A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent sm:mt-8 sm:px-10 sm:py-4 sm:text-sm"
              >
                Shop Collection <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        ) : null}

        <nav
          aria-label="Secondary"
          data-slot="site-header-sub"
          className="hidden h-cf-header-sub items-center lg:flex"
        >
          <div className="mx-auto flex w-full max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
            {SUB_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                // cf-t19r: pair `focus:outline-none` with the existing
                // `focus-visible:outline-none`. globals.css `* { outline-ring/50 }`
                // sets the outline color to cf-blue for every element — when a
                // sub-nav link gets mouse-click focus, focus-visible doesn't
                // match (so the existing outline-none rule misses), the browser
                // shows the default focus outline, and the universal cf-blue
                // color reads as a "persistent blue selection highlight" once
                // the user scrolls into the compressed header. The catch-all
                // focus:outline-none suppresses the outline regardless of
                // focus-visible state; keyboard users still get the
                // focus-visible:text-[#F5C97A] color change as the focus cue.
                // cf-1cmb: group/subnavitem drives the underline sweep span.
                className="group/subnavitem text-xs font-medium uppercase tracking-wider text-cf-blue drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] transition-colors hover:text-[#F5C97A] focus:outline-none focus-visible:outline-none focus-visible:text-[#F5C97A]"
              >
                {/* cf-1cmb: underline sweep on sub-nav labels */}
                <span className="relative">
                  {item.label}
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-current transition-transform duration-200 ease-out group-hover/subnavitem:scale-x-100 group-focus-visible/subnavitem:scale-x-100 motion-reduce:scale-x-100 motion-reduce:transition-none"
                  />
                </span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </header>
  );
}
