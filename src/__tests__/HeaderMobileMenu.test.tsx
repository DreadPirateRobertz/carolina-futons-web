import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HeaderMobileMenu } from "@/components/site/HeaderMobileMenu";

function renderMenu() {
  return render(<HeaderMobileMenu />);
}

describe("HeaderMobileMenu", () => {
  afterEach(() => {
    // Ensure body overflow is reset between tests
    document.body.style.overflow = "";
  });

  // ── Hamburger trigger ──────────────────────────────────────────────────────

  it("renders the hamburger trigger button with accessible label", () => {
    renderMenu();
    expect(
      screen.getByRole("button", { name: /open navigation menu/i }),
    ).toBeInTheDocument();
  });

  it("hamburger button has aria-expanded=false when closed", () => {
    renderMenu();
    expect(
      screen.getByRole("button", { name: /open navigation menu/i }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  // ── Drawer closed state ────────────────────────────────────────────────────

  it("drawer is not visible when closed (translate-x-full)", () => {
    renderMenu();
    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).toHaveAttribute("data-state", "closed");
    expect(drawer?.className).toContain("-translate-x-full");
  });

  it("nav links are in the DOM even when closed (aria-hidden from AT)", () => {
    renderMenu();
    // Drawer is aria-hidden when closed so links are present in DOM but not
    // in the AT — { hidden: true } bypasses the aria-hidden filter.
    expect(screen.getByRole("link", { name: "Futons", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mattresses", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Guides", hidden: true })).toBeInTheDocument();
  });

  // ── Click to open ──────────────────────────────────────────────────────────

  it("clicking the hamburger opens the drawer", async () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: /open navigation menu/i });
    await userEvent.click(trigger);
    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).toHaveAttribute("data-state", "open");
    expect(drawer?.className).toContain("translate-x-0");
  });

  it("trigger aria-expanded becomes true when open", async () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: /open navigation menu/i });
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("trigger label changes to 'Close navigation menu' when open", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    expect(
      screen.getAllByRole("button", { name: /close navigation menu/i })[0],
    ).toBeInTheDocument();
  });

  it("backdrop is rendered when open", async () => {
    const { container } = renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    // Backdrop is the fixed inset-0 div with aria-hidden="true". Visual
    // focus comes from a 70% charcoal tint plus a subtle blur so content
    // beneath is clearly de-emphasized rather than bleeding through.
    const backdrop = document.body.querySelector(
      'div[aria-hidden="true"].fixed.inset-0',
    );
    expect(backdrop).not.toBeNull();
    expect(backdrop?.className).toContain("bg-cf-charcoal/70");
    expect(backdrop?.className).toContain("backdrop-blur-sm");
    expect(container).toBeDefined();
  });

  it("drawer is comfortably wide on small phones (w-80) and tightens at sm:", () => {
    renderMenu();
    const drawer = document.getElementById("mobile-nav-drawer");
    // 320px on <640px viewports keeps content from peeking past the right
    // edge on iPhone-13/14-class screens; sm: trims back to 288px so the
    // tablet column doesn't feel chunky.
    expect(drawer?.className).toContain("w-80");
    expect(drawer?.className).toContain("sm:w-72");
  });

  it("locks body scroll when open", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    expect(document.body.style.overflow).toBe("hidden");
  });

  // ── ESC to close ───────────────────────────────────────────────────────────

  it("pressing Escape closes the drawer", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    fireEvent.keyDown(document, { key: "Escape" });
    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).toHaveAttribute("data-state", "closed");
  });

  it("unlocks body scroll after ESC close", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.body.style.overflow).toBe("");
  });

  // ── Outside-click to close ─────────────────────────────────────────────────

  it("clicking outside the drawer closes it", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    // Fire pointerdown on document body (outside the drawer)
    fireEvent.pointerDown(document.body);
    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).toHaveAttribute("data-state", "closed");
  });

  // ── In-drawer close button ─────────────────────────────────────────────────

  it("clicking the in-drawer close button closes the drawer", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    const closeButtons = screen.getAllByRole("button", {
      name: /close navigation menu/i,
    });
    // Drawer's own close button is the last in DOM order (trigger comes first)
    await userEvent.click(closeButtons[closeButtons.length - 1]);
    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).toHaveAttribute("data-state", "closed");
  });

  // ── Nav link content ───────────────────────────────────────────────────────

  it("renders all primary nav links with correct hrefs", () => {
    renderMenu();
    const expected = [
      ["Futons", "/shop/futon-frames"],
      ["Murphy Beds", "/shop/murphy-cabinet-beds"],
      ["Platform Beds", "/shop/platform-beds"],
      ["Mattresses", "/shop/mattresses"],
      ["Sale", "/shop/sale"],
    ] as const;
    expected.forEach(([label, href]) => {
      expect(screen.getByRole("link", { name: label, hidden: true })).toHaveAttribute(
        "href",
        href,
      );
    });
  });

  it("renders all sub-nav links with correct hrefs", () => {
    renderMenu();
    const expected = [
      ["Design a Room", "/design-a-room"],
      ["Style Quiz", "/style-quiz"],
      ["Getting It Home", "/getting-it-home"],
      ["Guides", "/guides"],
      ["Reviews", "/reviews"],
      ["Blog", "/blog"],
      ["Product Videos", "/videos"],
      ["Free Swatches", "/swatch-request"],
      ["Gift Cards", "/gift-cards"],
      ["About", "/about"],
      ["Visit Us", "/visit"],
      ["Contact", "/contact"],
    ] as const;
    expected.forEach(([label, href]) => {
      expect(screen.getByRole("link", { name: label, hidden: true })).toHaveAttribute(
        "href",
        href,
      );
    });
  });

  it("surfaces Style Quiz and Getting It Home in the drawer (cf-r3yg)", () => {
    renderMenu();
    expect(screen.getByRole("link", { name: "Style Quiz", hidden: true })).toHaveAttribute(
      "href",
      "/style-quiz",
    );
    expect(screen.getByRole("link", { name: "Getting It Home", hidden: true })).toHaveAttribute(
      "href",
      "/getting-it-home",
    );
  });

  it("surfaces Phase-2 content routes (/about, /blog, /contact) in the drawer", () => {
    renderMenu();
    // Compliance net: the mobile drawer must expose the three Phase-2
    // content pages so mobile traffic can reach them without relying on
    // the footer (which is below the fold on long pages).
    expect(screen.getByRole("link", { name: "About", hidden: true })).toHaveAttribute(
      "href",
      "/about",
    );
    expect(screen.getByRole("link", { name: "Blog", hidden: true })).toHaveAttribute(
      "href",
      "/blog",
    );
    expect(screen.getByRole("link", { name: "Contact", hidden: true })).toHaveAttribute(
      "href",
      "/contact",
    );
  });

  // ── Accessibility ──────────────────────────────────────────────────────────

  it("drawer has role=dialog and aria-modal=true", () => {
    renderMenu();
    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).toHaveAttribute("role", "dialog");
    expect(drawer).toHaveAttribute("aria-modal", "true");
  });

  it("drawer has accessible name via aria-label", async () => {
    renderMenu();
    await userEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(
      screen.getByRole("dialog", { name: /navigation menu/i }),
    ).toBeInTheDocument();
  });

  it("drawer is aria-hidden when closed and visible to AT when open", async () => {
    renderMenu();
    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).toHaveAttribute("aria-hidden", "true");
    await userEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(drawer).not.toHaveAttribute("aria-hidden", "true");
  });

  // ── Portal (cf-mobile-hamburger-portal — Stilgar P0) ───────────────────────

  it("portals the drawer to document.body so it escapes the Header stacking context", async () => {
    const { container } = renderMenu();
    await userEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const drawer = screen.getByRole("dialog", { name: /navigation menu/i });
    // The drawer must NOT live inside the same React subtree as the
    // trigger — that's the whole point of the portal. The container
    // here is the test root that holds <HeaderMobileMenu />; if the
    // drawer were still inline it would be nested under that root.
    expect(container.contains(drawer)).toBe(false);
    // Drawer should land directly under <body>.
    expect(drawer.parentElement).toBe(document.body);
  });

  it("does not throw when there is no document on first render (mounted gate)", () => {
    // We can't easily simulate SSR here, but we can pin the visible
    // contract: the trigger renders even before the drawer's portal
    // mounts. The hook flips `mounted` in useEffect so by the time
    // testing-library inspects the DOM the drawer is portaled — the
    // crash mode would be a thrown error during render, which would
    // surface as render() rejecting.
    expect(() => renderMenu()).not.toThrow();
    expect(
      screen.getByRole("button", { name: /open navigation menu/i }),
    ).toBeInTheDocument();
  });

  // ── Swipe-to-close (cf-gkb3) ──────────────────────────────────────────────

  it("swipe left ≥60px horizontally closes the drawer", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    const drawer = document.getElementById("mobile-nav-drawer")!;
    fireEvent.touchStart(drawer, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(drawer, { changedTouches: [{ clientX: 130, clientY: 105 }] });
    expect(drawer).toHaveAttribute("data-state", "closed");
  });

  it("swipe right does NOT close the drawer", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    const drawer = document.getElementById("mobile-nav-drawer")!;
    fireEvent.touchStart(drawer, { touches: [{ clientX: 130, clientY: 100 }] });
    fireEvent.touchEnd(drawer, { changedTouches: [{ clientX: 200, clientY: 105 }] });
    expect(drawer).toHaveAttribute("data-state", "open");
  });

  it("short left swipe (<60px) does NOT close the drawer", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    const drawer = document.getElementById("mobile-nav-drawer")!;
    fireEvent.touchStart(drawer, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(drawer, { changedTouches: [{ clientX: 160, clientY: 100 }] });
    expect(drawer).toHaveAttribute("data-state", "open");
  });

  it("predominantly-vertical swipe does NOT close the drawer", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    const drawer = document.getElementById("mobile-nav-drawer")!;
    fireEvent.touchStart(drawer, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(drawer, { changedTouches: [{ clientX: 130, clientY: 300 }] });
    expect(drawer).toHaveAttribute("data-state", "open");
  });

  // ── Focus management (cfw-7gc9) ────────────────────────────────────────────
  // Three a11y invariants the WAI-ARIA dialog pattern requires for any modal
  // drawer: (1) focus moves INTO the drawer on open, (2) Tab/Shift+Tab CYCLE
  // within the drawer, (3) ESC closes AND returns focus to the trigger so the
  // user is never stranded on a hidden element.

  it("moves focus into the drawer when it opens", async () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: /open navigation menu/i });
    await userEvent.click(trigger);
    const drawer = document.getElementById("mobile-nav-drawer")!;
    // First focusable inside the drawer is the brand-link "Carolina Futons —
    // home" — anything inside the drawer is acceptable, but it must not
    // remain on the trigger (which is outside the dialog).
    expect(drawer.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(trigger);
  });

  it("Tab at the last focusable wraps to the first (focus trap forward)", async () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: /open navigation menu/i });
    await userEvent.click(trigger);
    const drawer = document.getElementById("mobile-nav-drawer")!;
    const focusable = drawer.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    last.focus();
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(first);
  });

  it("Shift+Tab at the first focusable wraps to the last (focus trap backward)", async () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: /open navigation menu/i });
    await userEvent.click(trigger);
    const drawer = document.getElementById("mobile-nav-drawer")!;
    const focusable = drawer.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    first.focus();
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("ESC returns focus to the hamburger trigger after closing", async () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: /open navigation menu/i });
    await userEvent.click(trigger);
    // Sanity: focus is somewhere inside the drawer, not on the trigger.
    expect(document.activeElement).not.toBe(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    // After ESC the trigger must be focused so a keyboard-only user lands
    // back on a discoverable element rather than at the top of the page.
    expect(document.activeElement).toBe(trigger);
  });

  // ── cf-tdq9: ThemeToggle in drawer ────────────────────────────────────────

  it("drawer contains a theme toggle button (cf-tdq9)", () => {
    renderMenu();
    const drawer = document.getElementById("mobile-nav-drawer")!;
    const themeBtn = Array.from(drawer.querySelectorAll("button")).find((b) =>
      /switch to (dark|light) mode/i.test(b.getAttribute("aria-label") ?? ""),
    );
    expect(themeBtn).not.toBeUndefined();
  });

  it("theme toggle label reflects current dark-mode state", () => {
    renderMenu();
    const drawer = document.getElementById("mobile-nav-drawer")!;
    // In jsdom, <html> has no "dark" class, so the label is "Switch to dark mode"
    const themeBtn = Array.from(drawer.querySelectorAll("button")).find((b) =>
      /switch to (dark|light) mode/i.test(b.getAttribute("aria-label") ?? ""),
    )!;
    expect(themeBtn.getAttribute("aria-label")).toBe("Switch to dark mode");
  });

  it("ThemeToggle is the last focusable element in the drawer (focus-trap integrity)", async () => {
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    const drawer = document.getElementById("mobile-nav-drawer")!;
    const focusable = Array.from(
      drawer.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    const last = focusable[focusable.length - 1];
    expect(/switch to (dark|light) mode/i.test(last.getAttribute("aria-label") ?? "")).toBe(true);
  });

  it("in-drawer close button returns focus to the hamburger trigger", async () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: /open navigation menu/i });
    await userEvent.click(trigger);
    const closeButtons = screen.getAllByRole("button", {
      name: /close navigation menu/i,
    });
    await userEvent.click(closeButtons[closeButtons.length - 1]);
    expect(document.activeElement).toBe(trigger);
  });
});
