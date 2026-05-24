// cfw-7so: verify CartProvider state persists across an unmount/remount of
// the provider tree. Mirrors the production failure mode where a hard nav
// from PDP to /cart remounts the React tree (and therefore the provider) and
// the in-memory cart is lost. The localStorage snapshot in CartProvider
// rehydrates the line on remount.
//
// cf-ei7c: the bottom describe block covers removeLineAndPersist — the
// new persisting variant CartDrawer + /cart page call so a Remove click
// survives a reload (the local-only removeLine() would otherwise let
// CartHydrator pull the un-removed line back in from Wix).
import { act } from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { useEffect } from "react";

// cf-ei7c: mock the server action so removeLineAndPersist tests are
// deterministic. Default to ok:true so cfw-7so tests (which don't trigger
// removal) stay unaffected. Per-test overrides drive the failure paths.
//
// cfw-447e: same mock pattern for updateQuantityAction — covers the
// setQuantityAndPersist orchestration tests at the bottom of the file.
const removeItemAction = vi
  .fn<(id: string) => Promise<{ ok: true; cart: null } | { ok: false; error: string }>>()
  .mockResolvedValue({ ok: true, cart: null });
const updateQuantityAction = vi
  .fn<
    (
      id: string,
      quantity: number,
    ) => Promise<{ ok: true; cart: null } | { ok: false; error: string }>
  >()
  .mockResolvedValue({ ok: true, cart: null });
vi.mock("@/app/actions/cart", () => ({
  removeItemAction: (...args: unknown[]) =>
    removeItemAction(...(args as Parameters<typeof removeItemAction>)),
  updateQuantityAction: (...args: unknown[]) =>
    updateQuantityAction(...(args as Parameters<typeof updateQuantityAction>)),
}));

// Quiet logError so the intentional failure-path tests don't flood the
// console with the rollback breadcrumbs they're already asserting.
const logError = vi.fn();
vi.mock("@/lib/observability/log", () => ({
  logError: (...args: unknown[]) => logError(...args),
}));

import { CartProvider, useCart } from "@/components/cart/CartProvider";
import { CART_STORAGE_KEY } from "@/lib/cart/cart-storage";
import type { CartLineItem } from "@/lib/cart/cart-state";

const LINE: CartLineItem = {
  id: "p-full",
  productId: "p-full",
  productName: "Carolina Classic Futon",
  variantId: "v-full",
  variantLabel: "Size: Full",
  imageUrl: "https://img/full.jpg",
  quantity: 1,
  unitPriceCents: 79900,
  formattedUnitPrice: "$799.00",
  productUrl: "/products/carolina-classic",
};

function Seed({ line }: { line: CartLineItem }) {
  const { addLine } = useCart();
  useEffect(() => {
    addLine(line);
  }, [addLine, line]);
  return null;
}

function Reader() {
  const { state } = useCart();
  return (
    <ul data-testid="lines">
      {state.lines.map((l) => (
        <li key={l.id} data-testid="line" data-id={l.id}>
          {l.productName} × {l.quantity}
        </li>
      ))}
    </ul>
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("CartProvider persistence (cfw-7so)", () => {
  it("hydrates state from localStorage on mount", async () => {
    window.localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify({ lines: [LINE] }),
    );
    render(
      <CartProvider>
        <Reader />
      </CartProvider>,
    );
    // useEffect-based hydration runs after the initial render. flushSync via
    // act lets the dispatch settle before the assertion.
    await act(async () => {});
    expect(screen.getByTestId("line")).toHaveTextContent("Carolina Classic Futon × 1");
  });

  it("persists state to localStorage on every change", async () => {
    render(
      <CartProvider>
        <Seed line={LINE} />
        <Reader />
      </CartProvider>,
    );
    await act(async () => {});
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.lines[0].id).toBe(LINE.id);
  });

  it("survives an unmount and remount of the provider tree (PDP → /cart hard nav)", async () => {
    const first = render(
      <CartProvider>
        <Seed line={LINE} />
        <Reader />
      </CartProvider>,
    );
    await act(async () => {});
    expect(screen.getByTestId("line")).toHaveTextContent("Carolina Classic Futon × 1");
    first.unmount();

    // Fresh render with no Seed — the only way the line returns is if the
    // provider rehydrates from localStorage.
    render(
      <CartProvider>
        <Reader />
      </CartProvider>,
    );
    await act(async () => {});
    expect(screen.getByTestId("line")).toHaveTextContent("Carolina Classic Futon × 1");
  });

  it("starts empty when localStorage is empty", async () => {
    render(
      <CartProvider>
        <Reader />
      </CartProvider>,
    );
    await act(async () => {});
    expect(screen.queryByTestId("line")).toBeNull();
  });
});

// cf-ei7c: removeLineAndPersist orchestrates the optimistic local remove
// + server-action persist + rollback on failure. The four specs here cover
// the orchestration contract; CartDrawer.test.tsx + CartPage.test.tsx
// separately verify that those two surfaces call this method (not the
// local-only removeLine).
type Handle = {
  addLine: (line: CartLineItem) => void;
  removeLineAndPersist: (
    id: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  setQuantityAndPersist: (
    id: string,
    quantity: number,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  getLineCount: () => number;
  getQuantity: (id: string) => number | undefined;
};

function makeHarness(): Handle {
  // Mutable handle rebound every render so the test body calls into the
  // latest cart closure. Pattern mirrors CartDrawer.test.tsx's `fns`
  // object (lines 345-369) which has the same "let outer scope capture
  // provider methods" need.
  const handle: Partial<Handle> = {};
  function Probe() {
    const cart = useCart();
    /* eslint-disable react-hooks/immutability */
    handle.addLine = (line) => cart.addLine(line);
    handle.removeLineAndPersist = (id) => cart.removeLineAndPersist(id);
    handle.setQuantityAndPersist = (id, quantity) =>
      cart.setQuantityAndPersist(id, quantity);
    handle.getLineCount = () => cart.state.lines.length;
    handle.getQuantity = (id) =>
      cart.state.lines.find((l) => l.id === id)?.quantity;
    /* eslint-enable react-hooks/immutability */
    return null;
  }
  render(
    <CartProvider>
      <Probe />
    </CartProvider>,
  );
  return handle as Handle;
}

describe("CartProvider.removeLineAndPersist (cf-ei7c)", () => {
  beforeEach(() => {
    removeItemAction.mockReset();
    removeItemAction.mockResolvedValue({ ok: true, cart: null });
    logError.mockReset();
  });

  it("persists the removal via removeItemAction and resolves ok:true on success", async () => {
    const h = makeHarness();
    act(() => h.addLine(LINE));
    expect(h.getLineCount()).toBe(1);

    let result: { ok: true } | { ok: false; error: string } | undefined;
    await act(async () => {
      result = await h.removeLineAndPersist(LINE.id);
    });

    expect(result).toEqual({ ok: true });
    expect(removeItemAction).toHaveBeenCalledWith(LINE.id);
    expect(h.getLineCount()).toBe(0);
  });

  it("rolls back the optimistic remove when removeItemAction returns ok:false", async () => {
    // Server rejected — Wix session expired, line not found on the
    // backend, etc. The user's optimistic-removed line must come back so
    // the UI reflects what actually exists in the Wix cart.
    removeItemAction.mockResolvedValueOnce({ ok: false, error: "Wix down" });
    const h = makeHarness();
    act(() => h.addLine(LINE));
    expect(h.getLineCount()).toBe(1);

    let result: { ok: true } | { ok: false; error: string } | undefined;
    await act(async () => {
      result = await h.removeLineAndPersist(LINE.id);
    });

    expect(result).toEqual({ ok: false, error: "Wix down" });
    expect(h.getLineCount()).toBe(1);
    expect(logError).toHaveBeenCalled();
  });

  it("rolls back when removeItemAction throws (transport error)", async () => {
    // Different failure mode — network error before Wix even responds.
    // Same recovery: re-add the line so the user can retry.
    removeItemAction.mockRejectedValueOnce(new Error("network gone"));
    const h = makeHarness();
    act(() => h.addLine(LINE));
    expect(h.getLineCount()).toBe(1);

    let result: { ok: true } | { ok: false; error: string } | undefined;
    await act(async () => {
      result = await h.removeLineAndPersist(LINE.id);
    });

    expect(result).toEqual({ ok: false, error: "network gone" });
    expect(h.getLineCount()).toBe(1);
    expect(logError).toHaveBeenCalled();
  });

  it("returns ok:true without calling the server when the line isn't in state (double-click safety)", async () => {
    // User double-clicks Remove (or two surfaces race — drawer + page
    // both open in two tabs). Second call comes in after the first has
    // already removed the line. No-op is the right behavior; calling
    // removeItemAction again would 404 on most backends.
    const h = makeHarness();
    expect(h.getLineCount()).toBe(0);

    let result: { ok: true } | { ok: false; error: string } | undefined;
    await act(async () => {
      result = await h.removeLineAndPersist("nonexistent-line");
    });

    expect(result).toEqual({ ok: true });
    expect(removeItemAction).not.toHaveBeenCalled();
  });
});

// cfw-447e: setQuantityAndPersist mirrors cf-ei7c's removeLineAndPersist
// shape exactly — optimistic local update + server persist + rollback on
// failure. The 5 specs below mirror cf-ei7c's coverage and add the
// no-op-when-unchanged path (qty-change-specific — remove can't have a
// "remove to same value" case).
describe("CartProvider.setQuantityAndPersist (cfw-447e)", () => {
  beforeEach(() => {
    updateQuantityAction.mockReset();
    updateQuantityAction.mockResolvedValue({ ok: true, cart: null });
    logError.mockReset();
  });

  it("persists the qty change via updateQuantityAction and resolves ok:true on success", async () => {
    const h = makeHarness();
    act(() => h.addLine(LINE)); // LINE.quantity === 1
    expect(h.getQuantity(LINE.id)).toBe(1);

    let result: { ok: true } | { ok: false; error: string } | undefined;
    await act(async () => {
      result = await h.setQuantityAndPersist(LINE.id, 3);
    });

    expect(result).toEqual({ ok: true });
    expect(updateQuantityAction).toHaveBeenCalledWith(LINE.id, 3);
    expect(h.getQuantity(LINE.id)).toBe(3);
  });

  it("rolls back to the previous qty when updateQuantityAction returns ok:false", async () => {
    // Wix rejected (stock conflict, out-of-stock, line not found, etc.).
    // The optimistic local qty must snap back to what was there before
    // so the UI reflects the actual Wix state.
    updateQuantityAction.mockResolvedValueOnce({ ok: false, error: "Out of stock" });
    const h = makeHarness();
    act(() => h.addLine({ ...LINE, quantity: 2 }));
    expect(h.getQuantity(LINE.id)).toBe(2);

    let result: { ok: true } | { ok: false; error: string } | undefined;
    await act(async () => {
      result = await h.setQuantityAndPersist(LINE.id, 5);
    });

    expect(result).toEqual({ ok: false, error: "Out of stock" });
    expect(h.getQuantity(LINE.id)).toBe(2); // rolled back
    expect(logError).toHaveBeenCalled();
  });

  it("rolls back when updateQuantityAction throws (transport error)", async () => {
    updateQuantityAction.mockRejectedValueOnce(new Error("network gone"));
    const h = makeHarness();
    act(() => h.addLine({ ...LINE, quantity: 4 }));
    expect(h.getQuantity(LINE.id)).toBe(4);

    let result: { ok: true } | { ok: false; error: string } | undefined;
    await act(async () => {
      result = await h.setQuantityAndPersist(LINE.id, 7);
    });

    expect(result).toEqual({ ok: false, error: "network gone" });
    expect(h.getQuantity(LINE.id)).toBe(4); // rolled back
    expect(logError).toHaveBeenCalled();
  });

  it("returns ok:true without calling the server when the line isn't in state (race safety)", async () => {
    // Mirror of the removeLineAndPersist no-op: user clicked + on a row
    // that was just removed in another tab / surface. No local qty to
    // bump, no server call needed.
    const h = makeHarness();
    expect(h.getLineCount()).toBe(0);

    let result: { ok: true } | { ok: false; error: string } | undefined;
    await act(async () => {
      result = await h.setQuantityAndPersist("nonexistent-line", 2);
    });

    expect(result).toEqual({ ok: true });
    expect(updateQuantityAction).not.toHaveBeenCalled();
  });

  it("returns ok:true without calling the server when the target qty equals the current qty (rapid-click safety)", async () => {
    // qty-change-specific: user clicks + then immediately - (or two
    // racing UI surfaces send the same target). Both calls would resolve
    // the same target; the second is a no-op. Avoid the redundant
    // server roundtrip + the spurious pending-spinner flash.
    const h = makeHarness();
    act(() => h.addLine({ ...LINE, quantity: 3 }));
    expect(h.getQuantity(LINE.id)).toBe(3);

    let result: { ok: true } | { ok: false; error: string } | undefined;
    await act(async () => {
      result = await h.setQuantityAndPersist(LINE.id, 3);
    });

    expect(result).toEqual({ ok: true });
    expect(updateQuantityAction).not.toHaveBeenCalled();
    expect(h.getQuantity(LINE.id)).toBe(3);
  });
});
