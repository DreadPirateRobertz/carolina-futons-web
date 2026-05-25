"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  cartItemCount,
  cartReducer,
  cartSubtotalCents,
  cartTotalCents,
  EMPTY_CART,
  type AppliedCoupon,
  type CartAction,
  type CartLineItem,
  type CartState,
} from "@/lib/cart/cart-state";
import {
  loadCartFromStorage,
  saveCartToStorage,
} from "@/lib/cart/cart-storage";
import { removeItemAction, updateQuantityAction } from "@/app/actions/cart";
import { logError } from "@/lib/observability/log";

type CartContextValue = {
  state: CartState;
  itemCount: number;
  subtotalCents: number;
  totalCents: number;
  appliedCoupon: AppliedCoupon | undefined;
  isOpen: boolean;
  isCartPending: boolean;
  openCart: () => void;
  closeCart: () => void;
  setOpen: (open: boolean) => void;
  dispatch: (action: CartAction) => void;
  addLine: (line: CartLineItem) => void;
  removeLine: (id: string) => void;
  // cf-ei7c: optimistic remove with server persistence + rollback on
  // failure. Use this from user-facing surfaces (CartDrawer, /cart page).
  // The plain removeLine() above stays local-only for AddToCartButton's
  // failure-rollback path (the server never received that add so calling
  // removeItemAction would 404).
  removeLineAndPersist: (
    id: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  setQuantity: (id: string, quantity: number) => void;
  // cfw-447e: optimistic quantity-change with server persistence + rollback
  // on failure. Use this from user-facing surfaces (CartDrawer +/- stepper,
  // /cart page +/- stepper). The plain setQuantity() above stays local-only
  // for any caller that needs to mutate state without a server roundtrip.
  setQuantityAndPersist: (
    id: string,
    quantity: number,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  clear: () => void;
  setAppliedCoupon: (code: string, discountCents: number) => void;
  clearAppliedCoupon: () => void;
  beginCartWrite: () => void;
  endCartWrite: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, EMPTY_CART);
  const [isOpen, setIsOpen] = useState(false);
  const [pendingWrites, setPendingWrites] = useState(0);

  // cfw-7so: hydrate from localStorage on first client mount and persist on
  // every state change so the cart survives a hard navigation between PDP and
  // /cart. SSR always paints EMPTY_CART (no localStorage on the server) so the
  // first client paint matches and avoids hydration mismatch warnings.
  const storageInitialized = useRef(false);
  useEffect(() => {
    if (!storageInitialized.current) {
      storageInitialized.current = true;
      const stored = loadCartFromStorage();
      if (stored && stored.lines.length > 0) {
        dispatch({ type: "hydrate", lines: stored.lines });
      }
      return;
    }
    saveCartToStorage(state);
  }, [state]);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const addLine = useCallback(
    (line: CartLineItem) => dispatch({ type: "add", line }),
    [],
  );
  const removeLine = useCallback(
    (id: string) => dispatch({ type: "remove", id }),
    [],
  );
  // cf-ei7c: optimistic-update-with-rollback for line removal, mirroring
  // AddToCartButton's pattern (cf-3qt.2.3). Capture the line BEFORE the
  // local dispatch so we still have it for rollback after the optimistic
  // removal; reading state inside this callback would be stale due to
  // useReducer's snapshot semantics.
  const removeLineAndPersist = useCallback(
    async (
      id: string,
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const prevLine = state.lines.find((l) => l.id === id);
      if (!prevLine) {
        // Already gone (double-click, race). Treat as success — server
        // remove for an unknown id is a no-op or 404; either way the
        // local state matches the desired end state.
        return { ok: true };
      }
      dispatch({ type: "remove", id });
      setPendingWrites((n) => n + 1);
      try {
        const result = await removeItemAction(id);
        if (!result.ok) {
          dispatch({ type: "add", line: prevLine });
          logError("CartProvider", "removeItemAction failed", result.error);
          return { ok: false, error: result.error };
        }
        return { ok: true };
      } catch (err) {
        dispatch({ type: "add", line: prevLine });
        const message = err instanceof Error ? err.message : "Unknown cart error";
        logError("CartProvider", "removeItemAction transport error", err);
        return { ok: false, error: message };
      } finally {
        setPendingWrites((n) => Math.max(0, n - 1));
      }
    },
    [state.lines],
  );
  const setQuantity = useCallback(
    (id: string, quantity: number) =>
      dispatch({ type: "setQuantity", id, quantity }),
    [],
  );
  // cfw-447e: optimistic-update-with-rollback for line quantity, mirroring
  // cf-ei7c's removeLineAndPersist. Capture the previous quantity BEFORE
  // dispatching so the rollback path can restore exactly what the user
  // had — not just decrement by one (which would be wrong if the user
  // clicked + multiple times before the first roundtrip returned).
  const setQuantityAndPersist = useCallback(
    async (
      id: string,
      quantity: number,
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const prevLine = state.lines.find((l) => l.id === id);
      if (!prevLine) {
        // Line isn't in state (double-click race, or a stale UI handle).
        // Treat as success — there's nothing to roll back to and the
        // server-side updateQuantity on an unknown id would 404 anyway.
        return { ok: true };
      }
      const prevQuantity = prevLine.quantity;
      if (prevQuantity === quantity) {
        // No-op — user clicked rapidly and the qty matches what was
        // already set. Skip the server roundtrip entirely.
        return { ok: true };
      }
      dispatch({ type: "setQuantity", id, quantity });
      setPendingWrites((n) => n + 1);
      try {
        const result = await updateQuantityAction(id, quantity);
        if (!result.ok) {
          dispatch({ type: "setQuantity", id, quantity: prevQuantity });
          logError("CartProvider", "updateQuantityAction failed", result.error);
          return { ok: false, error: result.error };
        }
        return { ok: true };
      } catch (err) {
        dispatch({ type: "setQuantity", id, quantity: prevQuantity });
        const message = err instanceof Error ? err.message : "Unknown cart error";
        logError(
          "CartProvider",
          "updateQuantityAction transport error",
          err,
        );
        return { ok: false, error: message };
      } finally {
        setPendingWrites((n) => Math.max(0, n - 1));
      }
    },
    [state.lines],
  );
  const clear = useCallback(() => dispatch({ type: "clear" }), []);
  const setAppliedCoupon = useCallback(
    (code: string, discountCents: number) =>
      dispatch({ type: "setCoupon", code, discountCents }),
    [],
  );
  const clearAppliedCoupon = useCallback(
    () => dispatch({ type: "clearCoupon" }),
    [],
  );
  const beginCartWrite = useCallback(
    () => setPendingWrites((n) => n + 1),
    [],
  );
  const endCartWrite = useCallback(
    () => setPendingWrites((n) => Math.max(0, n - 1)),
    [],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      state,
      itemCount: cartItemCount(state),
      subtotalCents: cartSubtotalCents(state),
      totalCents: cartTotalCents(state),
      appliedCoupon: state.appliedCoupon,
      isOpen,
      isCartPending: pendingWrites > 0,
      openCart,
      closeCart,
      setOpen: setIsOpen,
      dispatch,
      addLine,
      removeLine,
      removeLineAndPersist,
      setQuantity,
      setQuantityAndPersist,
      clear,
      setAppliedCoupon,
      clearAppliedCoupon,
      beginCartWrite,
      endCartWrite,
    }),
    [state, isOpen, pendingWrites, openCart, closeCart, addLine, removeLine, removeLineAndPersist, setQuantity, setQuantityAndPersist, clear, setAppliedCoupon, clearAppliedCoupon, beginCartWrite, endCartWrite],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used inside a <CartProvider>");
  }
  return ctx;
}
